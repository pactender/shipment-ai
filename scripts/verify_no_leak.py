"""Anti-contamination checker & eval-freeze manifest generator (Phase 3).

Checks:
1. Exact normalized prompt match between training identity JSONL and held-out custom eval JSONL.
2. 8-gram overlap between training identity JSONL (user + assistant) and custom eval prompts.
3. Optional SHA-256 freeze manifest written to configs/eval_freeze.json (or verified if --verify is set).
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IDENTITY_TRAIN = ROOT / "data" / "identity_shipment.jsonl"
CUSTOM_EVAL = ROOT / "data" / "eval_custom" / "shipment_eval.jsonl"
FREEZE_PATH = ROOT / "configs" / "eval_freeze.json"
FINEWEB_MANIFEST = ROOT / ".cache" / "nanochat" / "base_data" / "manifest_fineweb_edu.json"


def norm(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9\s]", " ", text.lower())).strip()


def ngrams(text: str, n: int = 8) -> set[tuple[str, ...]]:
    toks = norm(text).split()
    if len(toks) < n:
        return set()
    return {tuple(toks[i : i + n]) for i in range(len(toks) - n + 1)}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def load_jsonl(path: Path) -> list[dict]:
    return [json.loads(line) for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true", help="Verify against existing configs/eval_freeze.json")
    parser.add_argument("--ngram", type=int, default=8, help="Word n-gram overlap threshold")
    args = parser.parse_args()

    train_rows = load_jsonl(IDENTITY_TRAIN)
    eval_rows = load_jsonl(CUSTOM_EVAL)

    train_users_norm = {
        norm(m["content"])
        for row in train_rows
        for m in row["messages"]
        if m["role"] == "user"
    }
    train_ngrams: set[tuple[str, ...]] = set()
    for row in train_rows:
        for m in row["messages"]:
            train_ngrams |= ngrams(m["content"], args.ngram)

    exact_hits = []
    ngram_hits = []
    for row in eval_rows:
        p = row["prompt"]
        if norm(p) in train_users_norm:
            exact_hits.append(row["id"])
        overlap = ngrams(p, args.ngram) & train_ngrams
        if overlap:
            ngram_hits.append((row["id"], " ".join(next(iter(overlap)))))

    print(f"Train identity examples: {len(train_rows)}")
    print(f"Held-out custom eval prompts: {len(eval_rows)}")
    print(f"Exact prompt collisions: {len(exact_hits)} {exact_hits}")
    print(f"{args.ngram}-gram collisions: {len(ngram_hits)} {ngram_hits}")

    # Verify FineWeb-Edu val shard is distinct from train shards
    fineweb_info = {}
    if FINEWEB_MANIFEST.exists():
        fm = json.loads(FINEWEB_MANIFEST.read_text(encoding="utf-8"))
        val_shard = fm["val_shard"]
        shard_names = [s["shard"] for s in fm["shards"]]
        assert shard_names.count(val_shard) == 1, f"val_shard {val_shard} duplicated!"
        assert shard_names[-1] == val_shard, f"val_shard {val_shard} must be last shard!"
        val_entry = [s for s in fm["shards"] if s["shard"] == val_shard][0]
        fineweb_info = {
            "repo_id": fm["repo_id"],
            "license": fm["license"],
            "val_shard": val_shard,
            "val_sha256": val_entry["sha256"],
        }
        print(f"FineWeb-Edu val shard isolated: {val_shard} (sha256={val_entry['sha256'][:16]}...)")

    if exact_hits or ngram_hits:
        print("FAIL: contamination detected!", file=sys.stderr)
        return 1

    # Check or write freeze file
    current_hashes = {
        "data/eval_custom/shipment_eval.jsonl": sha256_file(CUSTOM_EVAL),
        "data/identity_shipment.jsonl": sha256_file(IDENTITY_TRAIN),
    }
    task_root = ROOT / ".cache" / "nanochat" / "task_data"
    for rel in [
        "cais--mmlu/all/test/00000.parquet",
        "openai--gsm8k/main/test/00000.parquet",
        "HuggingFaceTB--smol-smoltalk/default/test/00000.parquet",
    ]:
        p = task_root / rel
        if p.exists():
            current_hashes[f"task_data/{rel}"] = sha256_file(p)

    freeze_doc = {
        "ngram_check": args.ngram,
        "identity_train_count": len(train_rows),
        "custom_eval_count": len(eval_rows),
        "exact_collisions": 0,
        "ngram_collisions": 0,
        "fineweb_val": fineweb_info,
        "frozen_splits": {
            "pretrain_val": "karpathy/fineweb-edu-100b-shuffle/shard_01822.parquet",
            "mmlu_eval": "cais/mmlu all/test",
            "gsm8k_eval": "openai/gsm8k main/test",
            "arc_eval": "allenai/ai2_arc ARC-Easy/test, ARC-Challenge/test",
            "humaneval_eval": "openai/openai_humaneval test",
            "custom_eval": "data/eval_custom/shipment_eval.jsonl",
        },
        "sha256": current_hashes,
    }

    if args.verify:
        existing = json.loads(FREEZE_PATH.read_text(encoding="utf-8"))
        for k, v in existing["sha256"].items():
            if current_hashes.get(k) != v:
                print(f"FAIL: hash mismatch for {k}", file=sys.stderr)
                return 1
        print("PASS: eval_freeze.json hashes match 100%.")
        return 0

    FREEZE_PATH.parent.mkdir(parents=True, exist_ok=True)
    FREEZE_PATH.write_text(json.dumps(freeze_doc, indent=2), encoding="utf-8")
    print(f"PASS: wrote {FREEZE_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
