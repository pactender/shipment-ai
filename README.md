<p align="center">
  <img src="assets/shipment-ai-banner.svg" alt="Shipment AI — Glass-box language model and research assistant" width="100%" />
</p>

<h1 align="center">Shipment AI</h1>

<p align="center">
  <strong>A dual-mode AI engineering showcase you can open up — <em>NOT a logistics product.</em></strong>
</p>

<p align="center">
  Inspect exact token probabilities and branch replies on a small language model trained from scratch on
  <a href="https://github.com/karpathy/nanochat">karpathy/nanochat</a> (MIT),
  or switch to Research &amp; STEM Assistant Mode for HTTPS-only DuckDuckGo search, safe SymPy math &amp; chemistry verification,
  up to 100 MB BM25 file RAG, and bring-your-own-key APIs.
</p>

<p align="center">
  <a href="https://shipment-ai.glassbox-lab.workers.dev">Live Site</a> ·
  <a href="CLI.md">Terminal CLI</a> ·
  <a href="DEPLOYMENT.md">Deployment</a> ·
  <a href="reports/phase4_model_card.md">Model Card</a> ·
  <a href="SECURITY.md">Security</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/pactender/shipment-ai/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/pactender/shipment-ai/ci.yml?branch=main&style=flat-square&label=CI&color=3bb0c4" alt="CI status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-24235a?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-24235a?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/edge-Cloudflare%20Workers-3f7ee8?style=flat-square" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/lab%20mode-0%20third--party%20LLMs-8a3db8?style=flat-square" alt="Zero third-party LLMs in Lab Mode" />
</p>

---

## Two Strictly Separated Modes

| Mode | Route | What Runs | Honesty Rule |
| --- | --- | --- | --- |
| **Glass Box Lab** | `/chat` | Small GPT model trained from scratch on `karpathy/nanochat` (MIT), streaming top-5 probabilities, Shannon entropy, temperature scaling, and exact `prefix_token_ids` reply branching. | **Zero third-party LLMs** ever generate answers in Lab Mode. |
| **Research & STEM Assistant** | `/assistant` | Safe math/physics/chemistry verification, HTTPS-only DuckDuckGo search with domain safety ranking, streaming **up to 100 MB** BM25 RAG with citations, SSRF-hardened URL reading, and optional BYO-key providers (OpenRouter, Gemini, Groq, DeepSeek, Qwen, NVIDIA NIM). | Works transparently in **zero-key mode**; always badges any external provider plainly. |
| **Terminal CLI** | `/cli` | Pure-Python interactive REPL & one-shot client ([`shipment_cli/cli.py`](shipment_cli/cli.py)) with user-scope installers, SHA-256 checksum printing, and zero telemetry. | Session API keys stay in RAM only; no admin/sudo required. |

> **Public Edge Boundary:** On Cloudflare Workers, Assistant Mode runs live (HTTPS DuckDuckGo search, zero-`eval` scientific math & nested molar mass parser, and BYO-key proxy). PyTorch Lab Mode (`/v1/chat/stream`), 100 MB file RAG (`/v1/assistant/upload`), and full SymPy calculus run on the self-hosted Python backend and return an explicit `503` on the edge — never spoofed.

---

## Architecture

```mermaid
flowchart LR
  User["Browser / Terminal CLI"] --> Edge["Cloudflare Worker (worker/src/index.ts)"]
  Edge --> Static["Next.js Static Export (web/out/)"]
  Edge --> DDG["HTTPS-only DuckDuckGo Filter"]
  Edge --> SafeMath["Zero-eval Math & Molar Mass Parser"]
  Edge --> BYO["BYO-Key Proxy (OpenRouter / Gemini / Groq / DeepSeek / Qwen / NIM)"]
  User -.->|"Self-hosted (--server http://127.0.0.1:8000)"| FastAPI["FastAPI Backend (serve/app.py)"]
  FastAPI --> Lab["Local nanochat Checkpoint"]
  FastAPI --> SymPy["AST-Allowlisted SymPy Solver"]
  FastAPI --> RAG["Streaming 100 MB BM25 RAG + SSRF URL Reader"]
```

### Multi-Language Codebase

| Layer | Stack | Entrypoints |
| --- | --- | --- |
| Edge API & Routing | TypeScript · Cloudflare Workers | [`worker/src/index.ts`](worker/src/index.ts), [`worker/cloudflare.config.ts`](worker/cloudflare.config.ts), [`worker/test_worker.mjs`](worker/test_worker.mjs) |
| Web Interface | TypeScript · React · Next.js 15 | [`web/src/app/`](web/src/app/), [`web/src/components/ShipmentBrand.tsx`](web/src/components/ShipmentBrand.tsx) |
| Training & Inference | Python · PyTorch · FastAPI | [`scripts/shipment_sft.py`](scripts/shipment_sft.py), [`serve/app.py`](serve/app.py), [`serve/tools/`](serve/tools/) |
| Terminal Client | Python (`httpx`) | [`shipment_cli/cli.py`](shipment_cli/cli.py), [`CLI.md`](CLI.md) |
| Installers & Automation | PowerShell · Bash · Node.js | [`install/install.ps1`](install/install.ps1), [`install/install.sh`](install/install.sh), [`scripts/deploy_cloudflare.mjs`](scripts/deploy_cloudflare.mjs), [`scripts/run_phase4_cloud.sh`](scripts/run_phase4_cloud.sh) |

---

## Real Measured Results (`$0.00` Paid GPU Spend)

| Stage | Measured Result |
| --- | --- |
| Pinned upstream | `karpathy/nanochat` @ `92d63d4e8bb4df75c3b71618f31ddde2378b2bcd` (MIT) |
| Anti-contamination (`verify_no_leak.py`) | `0` exact / `0` 8-gram collisions (`configs/eval_freeze.json`) |
| Tiny pretrain (`tiny-d4`, 36.7M params, steps 0→220) | `val bpb: 3.2355 → 2.0321` (exact resume at step 30: `2.582509`), `1,502 MiB` VRAM |
| Fixed SFT (`shipment-tiny-d4`, 40 steps) | `0` NaNs, `lrm 1.000 → 0.050`, `val bpb: 2.8667 → 2.7112`, `1,535 MiB` VRAM |
| FastAPI load test (8 req, conc 3, 24 tok) | `8/8` OK, `0` errors, `7` queue events, **p50 TTFT `418.7 ms`**, **p95 TTFT `569.4 ms`**, **`41.5 tok/s`**, cancel release **`7.3 ms`** |
| Baseline custom eval (`shipment-tiny-d4`) | `identity 0/10`, `refusal 0/8`, `limits 0/8`, `xss escaping 4/4` ([`reports/eval_tiny_d4_custom.md`](reports/eval_tiny_d4_custom.md)) — tiny smoke checkpoint, **not** full `d24` |
| Cloudflare Edge bundle | `26.10 KiB` Worker (`9.29 KiB` gzip) + `47` static assets, strict CSP/HSTS/XFO/`Permissions-Policy`, `redactQueryString: true` |

### Upstream Bugs Found & Fixed
[`scripts/shipment_sft.py`](scripts/shipment_sft.py) fixes three real issues caught in `vendor/nanochat/scripts/chat_sft.py`:
1. `approx_progress` increments per **optimizer step** instead of per micro-batch (avoiding early exit and negative `lrm`).
2. Guards against all-masked (`targets=-1`) micro-batches (preventing `0/0 = NaN` loss).
3. Isolates `GSM8K(test)` and `MMLU(test)` completely during SFT validation monitoring.

---

## Quick Start

### One-Line Terminal CLI Install

**Windows (PowerShell):**
```powershell
irm "https://shipment-ai.glassbox-lab.workers.dev/install/install.ps1" | iex
```

**macOS / Linux:**
```bash
curl -fsSL "https://shipment-ai.glassbox-lab.workers.dev/install/install.sh" | bash
```

### Run the Full Stack Locally (Lab Mode + Full SymPy + 100 MB RAG)

```powershell
# 1. Python FastAPI backend (loads local shipment-tiny-d4 checkpoint)
$env:NANOCHAT_BASE_DIR = "$PWD\.cache\nanochat"
$env:SHIPMENT_ENABLE_LOCAL_MODEL = "1"
$env:SHIPMENT_HIDE_HOST_INFO = "1"
$env:SHIPMENT_MODEL_TAG = "shipment-tiny-d4"
$env:SHIPMENT_MODEL_STEP = "40"
.\vendor\nanochat\.venv\Scripts\python.exe -m uvicorn serve.app:app --host 127.0.0.1 --port 8000

# 2. Next.js frontend
npm --prefix web install
npm --prefix web run dev
```

### Verification Suite

```bash
# Edge Worker strict TypeScript check + unit tests
./web/node_modules/.bin/tsc -p worker/tsconfig.json --noEmit
./web/node_modules/.bin/tsc -p worker/tsconfig.json --noEmit false --outDir worker/dist
mv worker/dist/index.js worker/dist/index.mjs
node worker/test_worker.mjs

# Python FastAPI, STEM, SSRF, and privacy tests
python -m pytest serve/tests/test_serve.py -v

# Next.js static export & lint
NEXT_EXPORT=1 NEXT_PUBLIC_API_URL="" npm --prefix web run build
```

---

## Security & Credits

- **Defense in depth ([`SECURITY.md`](SECURITY.md)):** zero `eval()`/`Function()` math parser, AST-allowlisted SymPy, HTTPS-only DuckDuckGo filter, DNS + redirect-hop SSRF blocking, escaped plain-text model output, `SHIPMENT_HIDE_HOST_INFO=1`, strict CSP/HSTS/XFO/`Permissions-Policy`, and `redactQueryString: true` on edge traces.
- **License & attribution:** [MIT License](LICENSE) · Training pipeline based on **[`karpathy/nanochat`](https://github.com/karpathy/nanochat)** (MIT License, Copyright (c) 2025 Andrej Karpathy; preserved in [`vendor/nanochat/LICENSE`](vendor/nanochat/LICENSE)).
- **Datasets & notices:** [`data/DATA_MANIFEST.md`](data/DATA_MANIFEST.md) (FineWeb-Edu **ODC-By 1.0**, avoiding CC BY-NC 4.0) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
- **Cloud training guard:** Paid runs are gated behind [`scripts/run_with_guard.sh`](scripts/run_with_guard.sh) and [`scripts/run_phase4_cloud.sh`](scripts/run_phase4_cloud.sh) with hard cost caps, checkpoint syncing, and auto-shutdown.
