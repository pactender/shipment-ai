#!/usr/bin/env bash
# Cost-cap, checkpoint-sync, and auto-shutdown wrapper for paid cloud GPU runs.
# Usage:
#   MAX_MINUTES=150 COST_CAP_USD=5.00 HOURLY_RATE_USD=0.89 \
#   SYNC_CMD="rclone sync $NANOCHAT_BASE_DIR/base_checkpoints s3://..." \
#   SHUTDOWN_CMD="runpodctl remove pod $RUNPOD_POD_ID" \
#   bash scripts/run_with_guard.sh -- <command...>
#
# Never stores secrets; pass provider API keys via env vars only.

set -euo pipefail

MAX_MINUTES="${MAX_MINUTES:-}"
COST_CAP_USD="${COST_CAP_USD:-}"
HOURLY_RATE_USD="${HOURLY_RATE_USD:-}"
SYNC_CMD="${SYNC_CMD:-}"
SHUTDOWN_CMD="${SHUTDOWN_CMD:-}"

if [[ -z "$MAX_MINUTES" || -z "$COST_CAP_USD" || -z "$HOURLY_RATE_USD" ]]; then
  echo "[guard] ERROR: MAX_MINUTES, COST_CAP_USD, and HOURLY_RATE_USD must be set." >&2
  exit 2
fi

if [[ "${1:-}" == "--" ]]; then
  shift
fi
if [[ $# -eq 0 ]]; then
  echo "[guard] ERROR: missing command to run after --" >&2
  exit 2
fi

# Enforce wall-clock cap derived from the cost cap (5-minute safety margin)
CAP_SECONDS="$(python3 -c "
cap = float('$COST_CAP_USD')
rate = float('$HOURLY_RATE_USD')
max_m = float('$MAX_MINUTES')
by_cost = max(60, int((cap / rate) * 3600) - 300)
by_time = int(max_m * 60)
print(min(by_cost, by_time))
")"

echo "[guard] Start $(date -u +%Y-%m-%dT%H:%M:%SZ) | cap=\$${COST_CAP_USD} @ \$${HOURLY_RATE_USD}/hr | hard timeout=${CAP_SECONDS}s"

cleanup() {
  local rc=$?
  echo "[guard] Exiting (rc=$rc) at $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  if [[ -n "$SYNC_CMD" ]]; then
    echo "[guard] Running checkpoint sync..."
    bash -c "$SYNC_CMD" || echo "[guard] WARNING: checkpoint sync failed" >&2
  fi
  if [[ -n "$SHUTDOWN_CMD" ]]; then
    echo "[guard] Triggering auto-shutdown..."
    bash -c "$SHUTDOWN_CMD" || echo "[guard] CRITICAL: auto-shutdown failed — terminate manually!" >&2
  else
    echo "[guard] WARNING: SHUTDOWN_CMD not set — verify pod is TERMINATED manually." >&2
  fi
  exit "$rc"
}
trap cleanup EXIT INT TERM

timeout --signal=TERM --kill-after=60 "${CAP_SECONDS}" "$@"
