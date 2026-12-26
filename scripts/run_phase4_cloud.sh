#!/usr/bin/env bash
# Phase 4 full speedrun launcher for an APPROVED 8x H100 SXM pod (RunPod Secure).
# DO NOT RUN until you have explicitly approved the GPU budget ($120 cap) and set env vars.
#
# Required env vars:
#   NANOCHAT_BASE_DIR   Persistent volume path (e.g. /workspace/cache/nanochat)
#   SYNC_CMD            Command to upload checkpoints/logs off-pod on exit
#   SHUTDOWN_CMD        Command to terminate the pod on exit (e.g. runpodctl remove pod $RUNPOD_POD_ID)
# Optional:
#   HOURLY_RATE_USD     Live hourly rate (default: 27.92)
#   COST_CAP_USD        Hard dollar cap (default: 120.00)
#   MAX_MINUTES         Hard wall-clock cap (default: 240)

set -euo pipefail

export OMP_NUM_THREADS=1
export NANOCHAT_BASE_DIR="${NANOCHAT_BASE_DIR:-/workspace/cache/nanochat}"
export HOURLY_RATE_USD="${HOURLY_RATE_USD:-27.92}"
export COST_CAP_USD="${COST_CAP_USD:-120.00}"
export MAX_MINUTES="${MAX_MINUTES:-240}"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

python3 scripts/verify_no_leak.py --verify

bash scripts/run_with_guard.sh -- bash -c '
  set -euo pipefail
  mkdir -p "$NANOCHAT_BASE_DIR"
  python3 scripts/download_fineweb.py -n 170
  cd vendor/nanochat
  uv sync --extra gpu
  source .venv/bin/activate
  python -m scripts.tok_train --max-chars=2000000000 --vocab-size=32768
  python -m scripts.tok_eval
  torchrun --standalone --nproc_per_node=8 -m scripts.base_train -- \
    --depth=24 --target-param-data-ratio=8 --device-batch-size=16 \
    --fp8 --save-every=500 --model-tag=shipment-d24 --run="${WANDB_RUN:-dummy}"
  torchrun --standalone --nproc_per_node=8 -m scripts.base_eval -- \
    --model-tag=shipment-d24 --device-batch-size=16
  cd "'"$REPO_ROOT"'"
  torchrun --standalone --nproc_per_node=8 scripts/shipment_sft.py \
    --model-tag=shipment-d24 --out-tag=shipment-d24 \
    --max-seq-len=2048 --device-batch-size=16 --total-batch-size=524288 \
    --num-iterations=700 --eval-every=100 --mmlu-epochs=3 --gsm8k-epochs=4 \
    --identity-epochs=4 --compile
  cd vendor/nanochat
  torchrun --standalone --nproc_per_node=8 -m scripts.chat_eval -- -i sft -g shipment-d24
'
