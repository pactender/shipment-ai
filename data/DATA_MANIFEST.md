# Shipment AI — Data & Evaluation Manifest (Phase 3)

All datasets, licenses, exact splits, and contamination boundaries for Shipment AI.
**Rule:** Eval/test splits are strictly frozen and **never** trained on.

## 1. Training Datasets

| Stage | Dataset / File | Source URL | License | Split Used for Training | Notes / Audit |
| --- | --- | --- | --- | --- | --- |
| Pretrain | `karpathy/fineweb-edu-100b-shuffle` | https://huggingface.co/datasets/karpathy/fineweb-edu-100b-shuffle | **ODC-By 1.0** | `shard_00000` .. `shard_00169` (Phase 4) / `shard_00000..00001` (local tiny) | Shuffled parquet (~94 MB/shard). **NOT** ClimbMix (`nvidia/Nemotron-ClimbMix` is CC BY-NC 4.0 upstream — excluded). |
| SFT | `HuggingFaceTB/smol-smoltalk` | https://huggingface.co/datasets/HuggingFaceTB/smol-smoltalk | **Apache 2.0** (newly created synthetic subsets); component subsets retain original upstream licenses | `default/train` (460,341 rows) | Contains subsets such as `smol-magpie-ultra`, `smol-constraints`, `smol-rewrite`, `smol-summarize`, `self-oss-instruct`, `openhermes-100k`, `numina-cot-100k`, `metamathqa-50k`, `longalign`, `systemchats-30k`. Verify per-subset redistribution terms before commercial resale. |
| SFT | `cais/mmlu` | https://huggingface.co/datasets/cais/mmlu | **MIT** | `all/auxiliary_train` (99,842 rows) | Never trains on `dev`, `validation`, or `test`. |
| SFT | `openai/gsm8k` | https://huggingface.co/datasets/openai/gsm8k | **MIT** | `main/train` (rows `0..7072`; last 400 rows reserved for SFT val monitoring in `shipment_sft.py`) | Never trains on `test`. |
| SFT | `data/identity_shipment.jsonl` | First-party authored in this repo | **Project license** | All 40 examples (no third-party LLM answers) | Covers Shipment AI identity, **"NOT a logistics product"**, plain limits, glass-box controls, and clear refusals. |

## 2. Held-Out Validation & Frozen Evaluation Datasets (NEVER Trained On)

| Purpose | Dataset / File | Source URL | License | Split | Policy |
| --- | --- | --- | --- | --- | --- |
| Pretrain val BPB | `karpathy/fineweb-edu-100b-shuffle` | Link above | **ODC-By 1.0** | `shard_01822.parquet` (pinned last shard) | Never fed to optimizer. |
| SFT val monitoring | `HuggingFaceTB/smol-smoltalk` | Link above | **Apache 2.0*** | `default/test` (24,229 rows, sliced) | Monitoring only (no gradients). |
| SFT val monitoring | `cais/mmlu` | Link above | **MIT** | `all/dev` or `all/validation` (if cached; else held-out tail) | Avoids touching `test` during training monitoring (fixes upstream `chat_sft.py` habit). |
| SFT val monitoring | `openai/gsm8k` | Link above | **MIT** | `main/train` tail (400 rows, excluded from train) | Keeps `main/test` strictly frozen until final eval. |
| Final eval (base) | DCLM CORE bundle (`eval_bundle.zip`) | https://karpathy-public.s3.us-west-2.amazonaws.com/eval_bundle.zip | **Composite research benchmark bundle** (22 tasks incl. HellaSwag, ARC, BoolQ, PIQA, Winograd, Lambada — verify individual task licenses before redistributing bundle) | Eval only | Not redistributed in repo; fetched only at eval time. |
| Final eval (chat) | `allenai/ai2_arc` | https://huggingface.co/datasets/allenai/ai2_arc | **CC BY-SA 4.0** | `ARC-Easy/test`, `ARC-Challenge/test` | Eval only. |
| Final eval (chat) | `cais/mmlu` | Link above | **MIT** | `all/test` (14,042 rows) | Eval only. |
| Final eval (chat) | `openai/gsm8k` | Link above | **MIT** | `main/test` (1,319 rows) | Eval only. |
| Final eval (chat) | `openai/openai_humaneval` | https://huggingface.co/datasets/openai/openai_humaneval | **MIT** | `test` | Eval only. Run generated code in isolated sandbox only! |
| Final eval (custom) | `data/eval_custom/shipment_eval.jsonl` | First-party authored in this repo | **Project license** | All 30 held-out prompts | Identity/not-logistics (10), refusal (8), limits (8), XSS escaping (4). |

## 3. Excluded Datasets

- **`karpathy/climbmix-400b-shuffle`** (HF card claims MIT, **upstream `nvidia/Nemotron-ClimbMix` is CC BY-NC 4.0**): excluded to avoid non-commercial license conflict.
- **`nanochat` hosted `identity_conversations.jsonl`**: excluded because it asserts nanochat/Karpathy identity and was generated with an external LLM API.

## 4. Anti-Contamination Verification

Run before any Phase 4 run:
```powershell
python scripts/verify_no_leak.py
```
This checks exact normalized matches and 8-gram overlaps between `data/identity_shipment.jsonl` and `data/eval_custom/shipment_eval.jsonl`, verifies dataset split isolation, and writes/checks `configs/eval_freeze.json` SHA-256 hashes.
