# Phase 2 Tiny Run Summary (Local RTX 2050, $0.00)

- Commit: `karpathy/nanochat` @ `92d63d4e8bb4df75c3b71618f31ddde2378b2bcd` (MIT)
- Hardware: NVIDIA GeForce RTX 2050 (4 GB VRAM, SM 8.6 bf16), `torch==2.9.1+cu128`, `TORCH_COMPILE_DISABLE=1`
- Data: `karpathy/fineweb-edu-100b-shuffle` (`shard_00000`, `shard_00001`, val `shard_01822`, ODC-By 1.0)
- Pretrain (`tiny-d4`, 36.7M params): 0→30 val bpb `3.235527 → 2.582509` (18.4K–19.6K tok/s, 1,502 MiB VRAM)
- Resume (30→60): exact step-30 match `2.582509`, zero loss spike → step-60 val bpb `2.385803` (18.7K–19.7K tok/s)
- `base_eval`: `train bpb: 2.204040`, `val bpb: 2.385803`
- `chat_sft` (`seq=512`, `bs=4`, `total=8192`, `num_iterations=20`): caught upstream micro-batch `approx_progress` bug (`lrm=-0.10` at step 5) and `smol-smoltalk` >512-tok all-masked `NaN` train loss (0 NaN weights in saved checkpoint)
- `chat_sft` (`seq=2048`, `bs=1`, `total=2048`, `num_iterations=10`): 0 NaNs, `lrm 1.00→0.00`, val bpb `2.3421 → 2.1797`, 1,443 MiB VRAM
- `chat_cli` (step 9, `temp=0.0`): exit 0, 256-token decode ran cleanly (repetitive newlines expected at 491K pretrain tokens)
