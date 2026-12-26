"""Load test for the Shipment AI FastAPI SSE endpoint (Phase 5 Gate).

Measures:
- p50 / p95 / max Time To First Token (TTFT)
- completion tokens/sec
- concurrent queueing behavior (verifies `queued` events and zero 500s)
- mid-stream disconnect cancellation

Run against a running server:
  python serve/load_test.py --url http://127.0.0.1:8000 --requests 8 --concurrency 3 --max-new-tokens 24
"""

from __future__ import annotations

import argparse
import asyncio
import json
import math
import time
from pathlib import Path

import httpx


def percentile(values: list[float], p: float) -> float:
    if not values:
        return 0.0
    s = sorted(values)
    idx = min(len(s) - 1, max(0, math.ceil(p * len(s)) - 1))
    return s[idx]


async def run_one(client: httpx.AsyncClient, url: str, idx: int, max_new_tokens: int) -> dict:
    payload = {
        "messages": [{"role": "user", "content": f"Request {idx}: who are you?"}],
        "temperature": 0.7,
        "top_k": 40,
        "max_new_tokens": max_new_tokens,
        "seed": 42 + idx,
    }
    t0 = time.perf_counter()
    ttft = None
    tokens = 0
    saw_queued = False
    finish_reason = "unknown"
    status = 0
    cur_event = None
    async with client.stream("POST", f"{url}/v1/chat/stream", json=payload, timeout=60.0) as resp:
        status = resp.status_code
        if status != 200:
            body = await resp.aread()
            return {"status": status, "error": body.decode("utf-8", errors="replace"), "ttft_s": None, "tokens": 0}
        async for line in resp.aiter_lines():
            if line.startswith("event: "):
                cur_event = line[7:].strip()
            elif line.startswith("data: "):
                data = json.loads(line[6:])
                if cur_event == "queued":
                    saw_queued = True
                elif cur_event == "token":
                    if ttft is None:
                        ttft = time.perf_counter() - t0
                    tokens += 1
                    # Verify softmax invariant on every streamed token
                    top5_sum = sum(c["raw_prob"] for c in data["top5"])
                    assert top5_sum <= 1.0005, f"top5 raw_prob sum exceeded 1: {top5_sum}"
                elif cur_event == "done":
                    finish_reason = data.get("finish_reason", "unknown")
    elapsed = time.perf_counter() - t0
    return {
        "status": status,
        "ttft_s": ttft,
        "elapsed_s": elapsed,
        "tokens": tokens,
        "tok_per_s": tokens / max(elapsed, 1e-6),
        "saw_queued": saw_queued,
        "finish_reason": finish_reason,
    }


async def run_cancel_check(client: httpx.AsyncClient, url: str) -> dict:
    payload = {
        "messages": [{"role": "user", "content": "Tell me about token probabilities."}],
        "temperature": 0.7,
        "max_new_tokens": 96,
        "seed": 7,
    }
    t0 = time.perf_counter()
    got = 0
    async with client.stream("POST", f"{url}/v1/chat/stream", json=payload, timeout=30.0) as resp:
        async for line in resp.aiter_lines():
            if line.startswith("event: token"):
                got += 1
                if got >= 3:
                    break
    cancel_t = time.perf_counter()
    # Wait briefly then check /healthz clears `busy`
    for _ in range(25):
        h = (await client.get(f"{url}/healthz")).json()
        if not h.get("busy"):
            return {"tokens_before_abort": got, "release_ms": round((time.perf_counter() - cancel_t) * 1000, 1)}
        await asyncio.sleep(0.05)
    return {"tokens_before_abort": got, "release_ms": round((time.perf_counter() - cancel_t) * 1000, 1), "still_busy": True}


async def main_async(args) -> int:
    async with httpx.AsyncClient() as client:
        health = (await client.get(f"{args.url}/healthz")).json()
        print("Health:", json.dumps(health))

        # Sequential warm TTFT baseline
        warm = await run_one(client, args.url, 0, args.max_new_tokens)
        print(f"Warm single: status={warm['status']} ttft={warm['ttft_s']*1000:.1f}ms tok={warm['tokens']} tok/s={warm['tok_per_s']:.1f}")

        # Concurrent load sweep
        sem = asyncio.Semaphore(args.concurrency)
        async def bounded(i: int):
            async with sem:
                return await run_one(client, args.url, i + 1, args.max_new_tokens)

        results = await asyncio.gather(*(bounded(i) for i in range(args.requests)))
        cancel_res = await run_cancel_check(client, args.url)

    ok = [r for r in results if r["status"] == 200]
    errs = [r for r in results if r["status"] != 200]
    ttfts_ms = [r["ttft_s"] * 1000 for r in ok if r["ttft_s"] is not None]
    tps = [r["tok_per_s"] for r in ok]
    queued_count = sum(1 for r in ok if r.get("saw_queued"))

    summary = {
        "model_tag": health.get("model_tag"),
        "requests": args.requests,
        "concurrency": args.concurrency,
        "max_new_tokens": args.max_new_tokens,
        "ok": len(ok),
        "errors": len(errs),
        "queued_events_seen": queued_count,
        "warm_single_ttft_ms": round(warm["ttft_s"] * 1000, 1) if warm["ttft_s"] is not None else None,
        "p50_ttft_ms": round(percentile(ttfts_ms, 0.50), 1),
        "p95_ttft_ms": round(percentile(ttfts_ms, 0.95), 1),
        "max_ttft_ms": round(max(ttfts_ms), 1) if ttfts_ms else None,
        "mean_tok_per_s": round(sum(tps) / len(tps), 1) if tps else 0.0,
        "cancel_check": cancel_res,
    }
    print(json.dumps(summary, indent=2))
    if args.out:
        Path(args.out).parent.mkdir(parents=True, exist_ok=True)
        Path(args.out).write_text(json.dumps(summary, indent=2), encoding="utf-8")
    return 0 if len(errs) == 0 and not cancel_res.get("still_busy") else 1


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--url", default="http://127.0.0.1:8000")
    p.add_argument("--requests", type=int, default=8)
    p.add_argument("--concurrency", type=int, default=3)
    p.add_argument("--max-new-tokens", type=int, default=24)
    p.add_argument("--out", default="")
    args = p.parse_args()
    raise SystemExit(asyncio.run(main_async(args)))
