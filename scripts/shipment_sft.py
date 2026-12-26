"""Shipment AI Supervised Fine-Tuning (SFT) runner.

Reuses vendor/nanochat's GPT, MuonAdamW, TaskMixture, RustBPETokenizer, and checkpoint manager
while fixing three issues uncovered in Phase 2:
1. Optimizer-step progress accounting: approx_progress advances per optimizer step, never per
   micro-batch (prevents premature exit and negative lrm when grad_accum_steps > 1).
2. All-masked micro-batch guard: skips/replaces batches with zero supervised targets (prevents
   0/0 = NaN cross-entropy loss).
3. Held-out split hygiene: monitors validation on SmolTalk(test) + tail of GSM8K(train), keeping
   GSM8K(test) and MMLU(test) strictly untouched during SFT training.
4. Mixes in first-party data/identity_shipment.jsonl (Shipment AI identity, "NOT a logistics
   product", plain limits, refusals).

Run from repo root with vendor/nanochat/.venv/Scripts/python.exe:
  python scripts/shipment_sft.py --model-tag=tiny-d4 --max-seq-len=2048 --device-batch-size=1 --total-batch-size=4096 --num-iterations=40
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from pathlib import Path

os.environ.setdefault("PYTORCH_ALLOC_CONF", "expandable_segments:True")

ROOT = Path(__file__).resolve().parent.parent
NANOCHAT_DIR = ROOT / "vendor" / "nanochat"
if str(NANOCHAT_DIR) not in sys.path:
    sys.path.insert(0, str(NANOCHAT_DIR))

import torch
import torch.distributed as dist

from nanochat.checkpoint_manager import load_model, load_optimizer_state, save_checkpoint
from nanochat.common import (
    COMPUTE_DTYPE,
    COMPUTE_DTYPE_REASON,
    autodetect_device_type,
    compute_cleanup,
    compute_init,
    get_base_dir,
    print0,
)
from nanochat.loss_eval import evaluate_bpb
from nanochat.tokenizer import get_token_bytes
from tasks.common import Task, TaskMixture
from tasks.gsm8k import GSM8K
from tasks.mmlu import MMLU
from tasks.smoltalk import SmolTalk


class JsonlConversationTask(Task):
    """Loads first-party {"messages": [...]} examples from a local JSONL file."""

    def __init__(self, path: Path, **kwargs):
        super().__init__(**kwargs)
        self.rows = [
            json.loads(line)
            for line in path.read_text(encoding="utf-8").splitlines()
            if line.strip()
        ]
        for i, row in enumerate(self.rows):
            msgs = row.get("messages")
            assert isinstance(msgs, list) and len(msgs) >= 2, f"Bad row {i} in {path}"

    def num_examples(self) -> int:
        return len(self.rows)

    def get_example(self, index: int) -> dict:
        return {"messages": self.rows[index]["messages"]}


def build_sft_generator(
    dataset,
    tokenizer,
    device,
    device_type: str,
    device_batch_size: int,
    max_seq_len: int,
    ddp_rank: int,
    ddp_world_size: int,
    buffer_size: int = 128,
):
    """BOS-aligned best-fit packer that guarantees >= 1 supervised target token per batch."""
    dataset_size = len(dataset)
    row_capacity = max_seq_len + 1
    bos_token = tokenizer.get_bos_token_id()
    conv_buffer: list[tuple[list[int], list[int]]] = []
    cursor = ddp_rank
    epoch = 1

    def refill():
        nonlocal cursor, epoch
        while len(conv_buffer) < buffer_size:
            conv = dataset[cursor]
            ids, mask = tokenizer.render_conversation(conv)
            # Only buffer conversations that fit max_seq_len and contain >= 1 assistant token
            if len(ids) <= row_capacity and any(m == 1 for m in mask[1:]):
                conv_buffer.append((ids, mask))
            cursor += ddp_world_size
            if cursor >= dataset_size:
                cursor %= dataset_size
                epoch += 1

    while True:
        rows: list[list[int]] = []
        mask_rows: list[list[int]] = []
        row_lengths: list[int] = []
        for _ in range(device_batch_size):
            row: list[int] = []
            mask_row: list[int] = []
            padded = False
            content_len = 0
            while len(row) < row_capacity:
                if len(conv_buffer) < buffer_size:
                    refill()
                remaining = row_capacity - len(row)
                best_idx = -1
                best_len = 0
                for i, (conv, _) in enumerate(conv_buffer):
                    cl = len(conv)
                    if cl <= remaining and cl > best_len:
                        best_idx = i
                        best_len = cl
                if best_idx >= 0:
                    conv, conv_mask = conv_buffer.pop(best_idx)
                    row.extend(conv)
                    mask_row.extend(conv_mask)
                else:
                    content_len = len(row)
                    row.extend([bos_token] * remaining)
                    mask_row.extend([0] * remaining)
                    padded = True
                    break
            row_lengths.append(content_len if padded else row_capacity)
            rows.append(row[:row_capacity])
            mask_rows.append(mask_row[:row_capacity])

        use_cuda = device_type == "cuda"
        batch = torch.tensor(rows, dtype=torch.long, pin_memory=use_cuda)
        inputs = batch[:, :-1].to(device=device, dtype=torch.int32, non_blocking=use_cuda).contiguous()
        targets = batch[:, 1:].to(device=device, dtype=torch.int64, non_blocking=use_cuda).contiguous()
        mask_t = torch.tensor(mask_rows, dtype=torch.int8)[:, 1:].to(device=device)
        targets[mask_t == 0] = -1
        for i, cl in enumerate(row_lengths):
            if cl < row_capacity:
                targets[i, max(cl - 1, 0) :] = -1

        # Hard guard: never yield an all-masked batch (avoids 0/0 = NaN cross-entropy)
        if (targets != -1).sum().item() == 0:
            continue
        yield inputs, targets, epoch


def get_lr_multiplier(progress: float, warmup_ratio: float, warmdown_ratio: float, final_lr_frac: float) -> float:
    progress = min(max(progress, 0.0), 1.0)
    if warmup_ratio > 0 and progress < warmup_ratio:
        return (progress + 1e-8) / warmup_ratio
    if progress <= 1.0 - warmdown_ratio:
        return 1.0
    decay = (progress - (1.0 - warmdown_ratio)) / max(warmdown_ratio, 1e-8)
    return (1.0 - decay) * 1.0 + decay * final_lr_frac


def main() -> int:
    parser = argparse.ArgumentParser(description="Shipment AI SFT runner")
    parser.add_argument("--model-tag", type=str, required=True)
    parser.add_argument("--model-step", type=int, default=None)
    parser.add_argument("--device-type", type=str, default="")
    parser.add_argument("--max-seq-len", type=int, default=2048)
    parser.add_argument("--device-batch-size", type=int, default=1)
    parser.add_argument("--total-batch-size", type=int, default=4096)
    parser.add_argument("--num-iterations", type=int, default=40, help="Optimizer steps (not micro-batches!)")
    parser.add_argument("--eval-every", type=int, default=20)
    parser.add_argument("--eval-tokens", type=int, default=16384)
    parser.add_argument("--mmlu-epochs", type=int, default=1)
    parser.add_argument("--gsm8k-epochs", type=int, default=1)
    parser.add_argument("--identity-jsonl", type=str, default=str(ROOT / "data" / "identity_shipment.jsonl"))
    parser.add_argument("--identity-epochs", type=int, default=4)
    parser.add_argument("--init-lr-frac", type=float, default=0.5)
    parser.add_argument("--warmup-ratio", type=float, default=0.1)
    parser.add_argument("--warmdown-ratio", type=float, default=0.4)
    parser.add_argument("--final-lr-frac", type=float, default=0.05)
    parser.add_argument("--load-optimizer", type=int, default=0)
    parser.add_argument("--compile", action="store_true", help="Enable torch.compile (Linux/CUDA recommended)")
    parser.add_argument("--out-tag", type=str, default="", help="Override output checkpoint dir tag")
    args = parser.parse_args()

    device_type = autodetect_device_type() if not args.device_type else args.device_type
    ddp, ddp_rank, ddp_local_rank, ddp_world_size, device = compute_init(device_type)
    print0(f"COMPUTE_DTYPE: {COMPUTE_DTYPE} ({COMPUTE_DTYPE_REASON})")
    synchronize = torch.cuda.synchronize if device_type == "cuda" else (lambda: None)

    model, tokenizer, meta = load_model("base", device, phase="train", model_tag=args.model_tag, step=args.model_step)
    # Match model max sequence length when overriding upward
    model.config.sequence_len = max(model.config.sequence_len, args.max_seq_len)
    orig_model = model
    if args.compile:
        model = torch.compile(model, dynamic=False)

    world_tokens_per_micro = args.device_batch_size * args.max_seq_len * ddp_world_size
    assert args.total_batch_size % world_tokens_per_micro == 0, (
        f"total_batch_size {args.total_batch_size} must be divisible by {world_tokens_per_micro}"
    )
    grad_accum_steps = args.total_batch_size // world_tokens_per_micro
    print0(f"SFT optimizer steps: {args.num_iterations} | grad_accum: {grad_accum_steps} | total_bs: {args.total_batch_size}")

    token_bytes = get_token_bytes(device=device)
    pre_cfg = meta.get("user_config", {})
    optimizer = orig_model.setup_optimizer(
        unembedding_lr=pre_cfg.get("unembedding_lr", 0.008),
        embedding_lr=pre_cfg.get("embedding_lr", 0.3),
        matrix_lr=pre_cfg.get("matrix_lr", 0.02),
        weight_decay=0.0,
    )
    if args.load_optimizer:
        opt_state = load_optimizer_state("base", device, rank=ddp_rank, model_tag=args.model_tag, step=args.model_step)
        if opt_state is not None:
            saved_lrs = [g["lr"] for g in optimizer.param_groups]
            optimizer.load_state_dict(opt_state)
            del opt_state
            for g, lr in zip(optimizer.param_groups, saved_lrs):
                g["lr"] = lr
    for g in optimizer.param_groups:
        g["lr"] *= args.init_lr_frac
        g["initial_lr"] = g["lr"]

    # Held-out split hygiene: reserve last 400 rows of GSM8K train for val monitoring; NEVER touch GSM8K/MMLU test!
    gsm8k_full_train = GSM8K(subset="main", split="train")
    gsm8k_train_stop = max(len(gsm8k_full_train) - 400, 1)
    identity_path = Path(args.identity_jsonl)
    train_tasks = [
        SmolTalk(split="train"),
        *[MMLU(subset="all", split="auxiliary_train") for _ in range(args.mmlu_epochs)],
        *[GSM8K(subset="main", split="train", stop=gsm8k_train_stop) for _ in range(args.gsm8k_epochs)],
    ]
    if identity_path.exists() and args.identity_epochs > 0:
        for _ in range(args.identity_epochs):
            train_tasks.append(JsonlConversationTask(identity_path))
        print0(f"Added identity task: {identity_path} x{args.identity_epochs}")
    train_dataset = TaskMixture(train_tasks)
    val_dataset = TaskMixture([
        SmolTalk(split="test", stop=4000),
        GSM8K(subset="main", split="train", start=gsm8k_train_stop),
    ])
    print0(f"Train rows: {len(train_dataset):,} | Val monitoring rows (no test splits!): {len(val_dataset):,}")

    train_gen = build_sft_generator(
        train_dataset, tokenizer, device, device_type, args.device_batch_size, args.max_seq_len, ddp_rank, ddp_world_size
    )
    val_eval_steps = max(args.eval_tokens // (args.device_batch_size * args.max_seq_len * ddp_world_size), 1)
    min_val_bpb = float("inf")
    val_bpb = None
    t_start = time.time()

    for step in range(args.num_iterations + 1):
        do_eval = (step == 0) or (step == args.num_iterations) or (args.eval_every > 0 and step % args.eval_every == 0)
        if do_eval:
            model.eval()
            val_gen = build_sft_generator(
                val_dataset, tokenizer, device, device_type, args.device_batch_size, args.max_seq_len, ddp_rank, ddp_world_size
            )
            val_iter = ((inp, tgt) for inp, tgt, _ in val_gen)
            with torch.no_grad():
                val_bpb = evaluate_bpb(model, val_iter, val_eval_steps, token_bytes)
            min_val_bpb = min(min_val_bpb, val_bpb)
            print0(f"Step {step:04d}/{args.num_iterations:04d} | val_bpb: {val_bpb:.4f} (best: {min_val_bpb:.4f})")
            model.train()

        if step == args.num_iterations:
            break

        synchronize()
        t0 = time.time()
        loss_sum = 0.0
        for _ in range(grad_accum_steps):
            x, y, epoch = next(train_gen)
            loss = model(x, y)
            if not torch.isfinite(loss):
                raise RuntimeError(f"Non-finite loss at step {step}: {loss.item()}")
            loss_sum += loss.item()
            (loss / grad_accum_steps).backward()

        progress = (step + 1) / args.num_iterations
        lrm = get_lr_multiplier(progress, args.warmup_ratio, args.warmdown_ratio, args.final_lr_frac)
        for g in optimizer.param_groups:
            g["lr"] = g["initial_lr"] * lrm
        optimizer.step()
        model.zero_grad(set_to_none=True)
        synchronize()
        dt = time.time() - t0
        tok_s = int(args.total_batch_size / max(dt, 1e-6))
        print0(
            f"step {step + 1:04d}/{args.num_iterations:04d} | loss: {loss_sum / grad_accum_steps:.4f} | "
            f"lrm: {lrm:.3f} | dt: {dt * 1000:.0f}ms | tok/s: {tok_s:,} | epoch: {epoch}"
        )

    out_tag = args.out_tag or args.model_tag
    out_dir = os.path.join(get_base_dir(), "chatsft_checkpoints", out_tag)
    save_checkpoint(
        out_dir,
        args.num_iterations,
        orig_model.state_dict(),
        optimizer.state_dict(),
        {
            "step": args.num_iterations,
            "val_bpb": val_bpb,
            "min_val_bpb": min_val_bpb,
            "model_config": {
                "sequence_len": orig_model.config.sequence_len,
                "vocab_size": tokenizer.get_vocab_size(),
                "n_layer": orig_model.config.n_layer,
                "n_head": orig_model.config.n_head,
                "n_kv_head": orig_model.config.n_kv_head,
                "n_embd": orig_model.config.n_embd,
                "window_pattern": orig_model.config.window_pattern,
            },
            "user_config": vars(args),
            "elapsed_s": round(time.time() - t_start, 2),
            "shipment_ai": True,
        },
        rank=ddp_rank,
    )
    if device_type == "cuda":
        print0(f"Peak VRAM: {torch.cuda.max_memory_allocated() / (1024 * 1024):.2f} MiB")
    print0(f"Saved Shipment AI SFT checkpoint to {out_dir} (step {args.num_iterations})")
    compute_cleanup()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
