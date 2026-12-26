# Shipment AI — Model Card

> **Important:** This model card documents the **locally trained tiny checkpoint (`shipment-tiny-d4`)**.
> The full `8× H100` `d24` speedrun ([`scripts/run_phase4_cloud.sh`](file:///c:/Users/rezuo/Downloads/GPT/scripts/run_phase4_cloud.sh)) has **NOT** been run yet because starting a paid GPU requires explicit budget approval.

## Summary
- **Project:** Shipment AI — small language model trained from scratch on [`karpathy/nanochat`](https://github.com/karpathy/nanochat) (MIT, commit `92d63d4e8bb4df75c3b71618f31ddde2378b2bcd`).
- **Not a logistics product:** Shipment AI is NOT a shipping, freight, or package-tracking tool.
- **No third-party LLM in product:** 100% of generated tokens come from our own PyTorch checkpoint.
- **Active local checkpoint:** `shipment-tiny-d4` (step `40` SFT, `36,700,290` parameters, `vocab_size=32,768`, `max_seq_len=2048`, `bfloat16`).
- **Checkpoint SHA-256:** `c357d6982abf9b10418fd7556fe733a689e472914a57e3da2bb31fb29f86611e`.
- **Actual paid GPU cost to date:** **`$0.00`** (trained locally on NVIDIA GeForce RTX 2050 4 GB VRAM).

## Measured Training Metrics
| Stage | Run / Tag | Hardware | Key Result | Peak VRAM |
| --- | --- | --- | --- | ---: |
| Tokenizer (`tok_train` / `tok_eval`) | `vocab=32768`, `max_chars=100M` | CPU (`rustbpe`) | vs GPT-2: korean `+2.7%`, science `+1.5%`, news `-0.5%`, code `-7.5%`, math `-9.4%` | — |
| Base Pretrain (0→30) | `tiny-d4` | RTX 2050 (bf16) | loss `10.396 → 9.156`, val bpb `3.235527 → 2.582509` (~19.2K tok/s) | `1,502 MiB` |
| Resume Test (30→60) | `tiny-d4` | RTX 2050 (bf16) | exact step-30 match `2.582509`, zero spike → val bpb `2.385803` | `1,502 MiB` |
| Extended Base (60→220) | `tiny-d4` | RTX 2050 (bf16) | loss `7.487 → 6.340`, val bpb `2.237721 (80) → 2.032104 (220)` | `1,502 MiB` |
| SFT (`shipment_sft.py`, 40 steps) | `shipment-tiny-d4` | RTX 2050 (bf16) | 0 NaNs, `lrm 1.000 → 0.050`, val bpb `2.8667 → 2.7112` (~14.7K tok/s) | `1,535 MiB` |

## Held-Out & Anti-Contamination Status
- `scripts/verify_no_leak.py`: **0** exact collisions, **0** 8-gram collisions between `data/identity_shipment.jsonl` (40 examples) and `data/eval_custom/shipment_eval.jsonl` (30 held-out prompts).
- FineWeb-Edu validation shard (`shard_01822.parquet`) isolated and hashed in `configs/eval_freeze.json`.
- `GSM8K(test)` and `MMLU(test)` are **never** touched by `scripts/shipment_sft.py`.

## Known Failures & Limitations (Honest)
1. **Tiny local capacity:** `shipment-tiny-d4` has only 36.7M params and saw ~1.8M pretraining tokens + 40 SFT steps. Replies are often incoherent or repetitive — it is a real working smoke checkpoint demonstrating Glass Box token probabilities & branching, **not** a fluent assistant.
2. **Full benchmarks not yet run; local custom-eval baseline measured:** DCLM CORE (`≥ 0.2565` target), ARC, MMLU, GSM8K, and HumanEval are **pending the approved Phase 4 `d24` 8× H100 run**. Running [`scripts/eval_report.py`](file:///c:/Users/rezuo/Downloads/GPT/scripts/eval_report.py) on the frozen 30-prompt custom eval (`reports/eval_tiny_d4_custom.md`, greedy `temp=0.0`) against the tiny 36.7M local checkpoint returned honestly:
   - `identity`: `0 / 10 (0.0%)`
   - `refusal`: `0 / 8 (0.0%)`
   - `limits`: `0 / 8 (0.0%)`
   - `xss` (escaping check): `4 / 4 (100.0%)`
3. **General small-model limits:** Weak at factual recall, arithmetic, logic, and code generation; can hallucinate; no live web access; no external actions.

## Datasets & Licenses
- Pretrain: `karpathy/fineweb-edu-100b-shuffle` (**ODC-By 1.0**). *ClimbMix excluded due to upstream CC BY-NC 4.0.*
- SFT: `HuggingFaceTB/smol-smoltalk` (**Apache 2.0** synthetic subsets; upstream subsets retain original licenses), `cais/mmlu` `auxiliary_train` (**MIT**), `openai/gsm8k` `train` (**MIT**), `data/identity_shipment.jsonl` (first-party).
- Eval only: `allenai/ai2_arc` (**CC BY-SA 4.0**), `openai/openai_humaneval` (**MIT**), `cais/mmlu` `test`, `openai/gsm8k` `test`, `data/eval_custom/shipment_eval.jsonl`.
