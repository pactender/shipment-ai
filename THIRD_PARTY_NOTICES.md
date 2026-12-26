# Third-Party Notices

## karpathy/nanochat (MIT License)
- Repository: https://github.com/karpathy/nanochat
- Pinned commit: `92d63d4e8bb4df75c3b71618f31ddde2378b2bcd` (2026-07-03T22:54:57Z)
- Local copy: `vendor/nanochat/` (with full upstream `LICENSE` preserved)
- Copyright (c) 2025 Andrej Karpathy

## Datasets (Planned / Used)
- **Pretraining:** `karpathy/fineweb-edu-100b-shuffle` — https://huggingface.co/datasets/karpathy/fineweb-edu-100b-shuffle — License: **ODC-By 1.0** (inherited from FineWeb-Edu).
  - *Note:* `karpathy/climbmix-400b-shuffle` is intentionally **NOT** used due to upstream `nvidia/Nemotron-ClimbMix` carrying **CC BY-NC 4.0**.
- **SFT (general chat):** `HuggingFaceTB/smol-smoltalk` — https://huggingface.co/datasets/HuggingFaceTB/smol-smoltalk — License: **Apache 2.0** (newly created synthetic subsets; upstream subsets retain original licenses — audited in Phase 3).
- **SFT / Eval (math):** `openai/gsm8k` — https://huggingface.co/datasets/openai/gsm8k — License: **MIT** (`train` for SFT; `test` held out for eval).
- **SFT / Eval (knowledge):** `cais/mmlu` — https://huggingface.co/datasets/cais/mmlu — License: **MIT** (`auxiliary_train` for SFT; `test`/`dev`/`validation` held out for eval).
- **Eval only (science):** `allenai/ai2_arc` — https://huggingface.co/datasets/allenai/ai2_arc — License: **CC BY-SA 4.0**.
- **Eval only (code):** `openai/openai_humaneval` — https://huggingface.co/datasets/openai/openai_humaneval — License: **MIT**.
- **SFT / Eval (identity & refusals):** First-party authored files in `data/` (Phase 3). No third-party LLM output used in the product.

## Fonts (Planned, Phase 6)
- Space Grotesk
- JetBrains Mono
