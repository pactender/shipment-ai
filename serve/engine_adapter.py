"""Glass Box inference adapter over vendor/nanochat's GPT + KVCache + RustBPETokenizer.

Streams every generated token with:
- exact token_id and decoded text
- post-temperature / post-top_k probability (`prob`)
- raw pre-temperature softmax probability (`raw_prob`) and natural `logprob`
- Shannon entropy (bits) of the raw distribution
- top-5 candidate tokens (for tap-to-inspect & exact token-level branching)
- cooperative mid-stream cancellation via threading.Event

No third-party language model is ever called.
"""

from __future__ import annotations

import hashlib
import math
import os
import sys
import threading
import time
from pathlib import Path
from typing import Iterator

ROOT = Path(__file__).resolve().parent.parent
NANOCHAT_DIR = ROOT / "vendor" / "nanochat"
if str(NANOCHAT_DIR) not in sys.path:
    sys.path.insert(0, str(NANOCHAT_DIR))

import torch
import torch.nn.functional as F

from nanochat.checkpoint_manager import find_largest_model, find_last_step, load_model
from nanochat.common import COMPUTE_DTYPE, autodetect_device_type, get_base_dir
from nanochat.engine import KVCache


def _file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


class GlassBoxEngine:
    """Thread-safe single-slot inference wrapper exposing per-token top-5 probabilities."""

    def __init__(
        self,
        source: str = "sft",
        model_tag: str | None = None,
        step: int | None = None,
        device_type: str | None = None,
    ):
        self.source = source
        self.device_type = device_type or autodetect_device_type()
        self.device = torch.device(self.device_type)
        base_dir = Path(get_base_dir())
        ckpt_root = base_dir / ("chatsft_checkpoints" if source == "sft" else "base_checkpoints")
        resolved_tag = model_tag or find_largest_model(str(ckpt_root))
        resolved_step = step if step is not None else find_last_step(str(ckpt_root / resolved_tag))
        ckpt_file = ckpt_root / resolved_tag / f"model_{resolved_step:06d}.pt"

        self.model, self.tokenizer, self.meta = load_model(
            source, self.device, phase="eval", model_tag=resolved_tag, step=resolved_step
        )
        self.model.eval()
        self.model_tag = resolved_tag
        self.model_step = resolved_step
        self.checkpoint_sha256 = _file_sha256(ckpt_file) if ckpt_file.exists() else "unknown"
        self.param_count = sum(p.numel() for p in self.model.parameters())
        self.compute_dtype = str(COMPUTE_DTYPE)
        # Never expose personal hardware/GPU model name in public API responses by default
        hide_host = os.environ.get("SHIPMENT_HIDE_HOST_INFO", "1") != "0"
        if hide_host:
            self.gpu_name = "CUDA GPU" if self.device_type == "cuda" else "CPU"
        else:
            self.gpu_name = torch.cuda.get_device_name(0) if self.device_type == "cuda" else "CPU"
        self.lock = threading.Lock()

        self.bos_id = self.tokenizer.get_bos_token_id()
        self.user_start = self.tokenizer.encode_special("<|user_start|>")
        self.user_end = self.tokenizer.encode_special("<|user_end|>")
        self.assistant_start = self.tokenizer.encode_special("<|assistant_start|>")
        self.assistant_end = self.tokenizer.encode_special("<|assistant_end|>")
        self.max_seq_len = int(self.model.config.sequence_len)
        self.vocab_size = int(self.model.config.vocab_size)

    def encode_messages(self, messages: list[dict[str, str]]) -> list[int]:
        tokens = [self.bos_id]
        for msg in messages:
            if msg["role"] == "user":
                tokens.append(self.user_start)
                tokens.extend(self.tokenizer.encode(msg["content"]))
                tokens.append(self.user_end)
            else:
                tokens.append(self.assistant_start)
                tokens.extend(self.tokenizer.encode(msg["content"]))
                tokens.append(self.assistant_end)
        tokens.append(self.assistant_start)
        return tokens

    def decode_token_text(self, token_id: int) -> str:
        # Decode single token safely using replacement char for split multi-byte UTF-8 sequences
        raw = self.tokenizer.decode_single_token_bytes(token_id)
        return raw.decode("utf-8", errors="replace")

    @torch.inference_mode()
    def _compute_token_distribution(
        self, logits_1d: torch.Tensor, temperature: float, top_k: int, rng: torch.Generator
    ) -> tuple[int, float, float, float, float, list[dict]]:
        logits_f = logits_1d.float()
        raw_log_probs = F.log_softmax(logits_f, dim=-1)
        raw_probs = raw_log_probs.exp()
        # Shannon entropy in bits over full vocab
        entropy_nats = -(raw_probs * raw_log_probs.clamp(min=-40.0)).sum().item()
        entropy_bits = max(0.0, entropy_nats / math.log(2.0))

        # Scaled / filtered sampling distribution
        if temperature <= 0.0:
            chosen_id = int(torch.argmax(logits_f).item())
            scaled_probs = torch.zeros_like(raw_probs)
            scaled_probs[chosen_id] = 1.0
        else:
            scaled_logits = logits_f / temperature
            if top_k is not None and 0 < top_k < scaled_logits.numel():
                k_val = min(top_k, scaled_logits.numel())
                top_vals, top_idx = torch.topk(scaled_logits, k_val)
                filtered_probs = F.softmax(top_vals, dim=-1)
                pick = int(torch.multinomial(filtered_probs, num_samples=1, generator=rng).item())
                chosen_id = int(top_idx[pick].item())
                scaled_probs = torch.zeros_like(raw_probs)
                scaled_probs.scatter_(0, top_idx, filtered_probs)
            else:
                scaled_probs = F.softmax(scaled_logits, dim=-1)
                chosen_id = int(torch.multinomial(scaled_probs, num_samples=1, generator=rng).item())

        # Always show top-5 by raw probability, plus ensure chosen token is inspectable
        top5_vals, top5_idx = torch.topk(raw_probs, min(5, raw_probs.numel()))
        top5: list[dict] = []
        for rank in range(top5_idx.numel()):
            tid = int(top5_idx[rank].item())
            rp = float(raw_probs[tid].item())
            sp = float(scaled_probs[tid].item())
            lp = float(raw_log_probs[tid].item())
            top5.append(
                {
                    "token_id": tid,
                    "text": self.decode_token_text(tid),
                    "prob": round(min(max(sp, 0.0), 1.0), 6),
                    "raw_prob": round(min(max(rp, 0.0), 1.0), 6),
                    "logprob": round(max(lp, -40.0), 4),
                }
            )

        chosen_prob = round(min(max(float(scaled_probs[chosen_id].item()), 0.0), 1.0), 6)
        chosen_raw = round(min(max(float(raw_probs[chosen_id].item()), 0.0), 1.0), 6)
        chosen_lp = round(max(float(raw_log_probs[chosen_id].item()), -40.0), 4)
        return chosen_id, chosen_prob, chosen_raw, chosen_lp, round(entropy_bits, 4), top5

    @torch.inference_mode()
    def stream_generate(
        self,
        prompt_tokens: list[int],
        temperature: float = 0.7,
        top_k: int = 40,
        max_new_tokens: int = 96,
        seed: int | None = 42,
        cancel_event: threading.Event | None = None,
        timeout_s: float = 30.0,
    ) -> Iterator[dict]:
        """Yield token events and a final done event."""
        if not prompt_tokens:
            raise ValueError("prompt_tokens must be non-empty")
        # Truncate left-side prompt tokens if exceeding max_seq_len - max_new_tokens
        max_prompt = max(1, self.max_seq_len - max_new_tokens)
        if len(prompt_tokens) > max_prompt:
            prompt_tokens = [self.bos_id] + prompt_tokens[-(max_prompt - 1) :]

        t_start = time.perf_counter()
        rng = torch.Generator(device=self.device)
        if seed is not None:
            rng.manual_seed(int(seed))
        else:
            rng.seed()

        m = self.model.config
        kv_cache = KVCache(
            batch_size=1,
            num_heads=m.n_kv_head,
            seq_len=len(prompt_tokens) + max_new_tokens + 2,
            head_dim=m.n_embd // m.n_head,
            num_layers=m.n_layer,
            device=self.device,
            dtype=COMPUTE_DTYPE,
        )

        # Prefill
        ids_tensor = torch.tensor([prompt_tokens], dtype=torch.long, device=self.device)
        logits = self.model.forward(ids_tensor, kv_cache=kv_cache)
        last_logits = logits[0, -1, :]

        running_tokens = list(prompt_tokens)
        generated = 0
        finish_reason = "length"

        for idx in range(max_new_tokens):
            if cancel_event is not None and cancel_event.is_set():
                finish_reason = "cancelled"
                break
            if (time.perf_counter() - t_start) > timeout_s:
                finish_reason = "timeout"
                break

            tok_id, prob, raw_prob, logprob, entropy, top5 = self._compute_token_distribution(
                last_logits, temperature=temperature, top_k=top_k, rng=rng
            )
            if tok_id == self.assistant_end or tok_id == self.bos_id:
                finish_reason = "stop"
                break

            running_tokens.append(tok_id)
            generated += 1
            yield {
                "event": "token",
                "data": {
                    "index": idx,
                    "token_id": tok_id,
                    "text": self.decode_token_text(tok_id),
                    "prob": prob,
                    "raw_prob": raw_prob,
                    "logprob": logprob,
                    "entropy": entropy,
                    "top5": top5,
                    "prefix_token_ids": list(running_tokens),
                },
            }

            if idx + 1 >= max_new_tokens:
                break
            next_ids = torch.tensor([[tok_id]], dtype=torch.long, device=self.device)
            logits = self.model.forward(next_ids, kv_cache=kv_cache)
            last_logits = logits[0, -1, :]

        elapsed = time.perf_counter() - t_start
        yield {
            "event": "done",
            "data": {
                "finish_reason": finish_reason,
                "prompt_tokens": len(prompt_tokens),
                "completion_tokens": generated,
                "elapsed_s": round(elapsed, 4),
                "tok_per_s": round(generated / max(elapsed, 1e-6), 2),
                "model_tag": self.model_tag,
                "model_step": self.model_step,
            },
        }

    def metadata(self) -> dict:
        val_bpb = self.meta.get("val_bpb")
        return {
            "name": "Shipment AI",
            "is_logistics_product": False,
            "notice": "Shipment AI is NOT a logistics product. It is a small language model trained from scratch on karpathy/nanochat.",
            "third_party_model_used": False,
            "source_repo": "https://github.com/karpathy/nanochat",
            "source_commit": "92d63d4e8bb4df75c3b71618f31ddde2378b2bcd",
            "source_license": "MIT",
            "model_tag": self.model_tag,
            "model_step": self.model_step,
            "checkpoint_sha256": self.checkpoint_sha256,
            "param_count": self.param_count,
            "vocab_size": self.vocab_size,
            "max_seq_len": self.max_seq_len,
            "compute_dtype": self.compute_dtype,
            "device": self.gpu_name,
            "val_bpb": round(float(val_bpb), 4) if val_bpb is not None else None,
            "limits": [
                "Small language model trained from scratch — NOT a frontier model.",
                "Frequently makes mistakes on facts, arithmetic, logic, and coding.",
                "Can hallucinate plausible-sounding but incorrect statements.",
                "No live web access, no package tracking, and no real-world actions.",
                "Current local checkpoint is tiny-d4 (36.7M params); full d24 8xH100 speedrun awaits budget approval.",
            ],
            "datasets": [
                {"name": "karpathy/fineweb-edu-100b-shuffle", "license": "ODC-By 1.0", "role": "pretrain"},
                {"name": "HuggingFaceTB/smol-smoltalk", "license": "Apache 2.0 (synthetic subsets)", "role": "sft"},
                {"name": "cais/mmlu (auxiliary_train)", "license": "MIT", "role": "sft"},
                {"name": "openai/gsm8k (train)", "license": "MIT", "role": "sft"},
                {"name": "data/identity_shipment.jsonl", "license": "First-party", "role": "sft"},
            ],
        }
