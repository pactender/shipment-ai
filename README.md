<div align="center">
  <img src="assets/shipment-ai-logo.svg" alt="Shipment AI" width="148" />
  <h1>Shipment AI</h1>
  <p><strong>Dual-mode AI engineering showcase</strong> — <em>NOT a logistics product.</em></p>
  <p>
    <a href="https://shipment-ai.glassbox-lab.workers.dev">Live Site</a> ·
    <a href="https://github.com/pactender/shipment-ai/actions/workflows/ci.yml">CI</a> ·
    <a href="DEPLOYMENT.md">Deployment</a> ·
    <a href="CLI.md">Terminal CLI</a> ·
    <a href="reports/phase4_model_card.md">Model Card</a> ·
    <a href="SECURITY.md">Security</a>
  </p>
</div>

---

## Overview

Shipment AI pairs two strictly separated modes behind one quiet, WCAG AA web interface and terminal client:

1. **Glass Box Lab (`/chat`)** — A small language model trained from scratch on [`karpathy/nanochat`](https://github.com/karpathy/nanochat) (MIT), exposing exact per-token top-5 probabilities, Shannon entropy, temperature scaling, and zero-drift `prefix_token_ids` reply branching. **Zero third-party LLMs may generate answers in Lab Mode.**
2. **Research & STEM Assistant (`/assistant`)** — Safe math/physics/chemistry verification, HTTPS-only DuckDuckGo search with source safety ranking, streaming **up to 100 MB** file RAG (BM25 + citations on the Python backend), SSRF-hardened URL reading, and a clearly badged BYO-key adapter (**OpenRouter** free/paid incl. NVIDIA Nemotron/Qwen/DeepSeek, **Gemini**, **Groq**, **DeepSeek**, **Qwen**, **NVIDIA NIM**). Works transparently in **zero-key mode**.
3. **Terminal CLI (`/cli`)** — Pure-Python interactive REPL & one-shot client ([`shipment_cli/cli.py`](shipment_cli/cli.py)) with user-scope Windows, macOS, and Linux installers.

> **Honest boundary:** The public Cloudflare Workers edge deployment runs Assistant Mode (HTTPS DuckDuckGo search, zero-`eval` scientific math/chemistry solver, and BYO-key proxy) and serves the static UI + CLI installers. PyTorch Glass Box Lab weights (`/v1/chat/stream`), 100 MB file RAG (`/v1/assistant/upload`), and full SymPy calculus run on the self-hosted Python backend and return an explicit `503` on the edge — zero spoofing.

---

## Architecture

```mermaid
flowchart LR
  User["Browser / Terminal CLI"] --> Edge["Cloudflare Worker (worker/src/index.ts)"]
  Edge --> Static["Static Next.js Export (web/out/)"]
  Edge --> DDG["HTTPS-only DuckDuckGo Filter"]
  Edge --> SafeMath["Zero-eval Math & Molar Mass Parser"]
  Edge --> BYO["BYO-Key Proxy (OpenRouter / Gemini / Groq / DeepSeek / Qwen / NIM)"]
  User -.->|"Self-hosted (--server http://127.0.0.1:8000)"| FastAPI["FastAPI Backend (serve/app.py)"]
  FastAPI --> Lab["Local nanochat Checkpoint (zero 3rd-party AI)"]
  FastAPI --> SymPy["AST-Allowlisted SymPy Solver"]
  FastAPI --> RAG["Streaming 100 MB BM25 RAG + SSRF URL Reader"]
```

### Multi-Language Stack

| Layer | Language | Key Files |
| --- | --- | --- |
| Edge API & Static Assets | TypeScript | [`worker/src/index.ts`](worker/src/index.ts), [`worker/cloudflare.config.ts`](worker/cloudflare.config.ts), [`worker/test_worker.mjs`](worker/test_worker.mjs) |
| Web Frontend | TypeScript / React / Next.js | [`web/src/app/`](web/src/app/) (`/`, `/assistant`, `/chat`, `/cli`, `/model-card`) |
| Model Training & Serving | Python / PyTorch / FastAPI | [`scripts/shipment_sft.py`](scripts/shipment_sft.py), [`serve/app.py`](serve/app.py), [`serve/tools/`](serve/tools/) |
| Terminal Client | Python (`httpx`) | [`shipment_cli/cli.py`](shipment_cli/cli.py), [`CLI.md`](CLI.md) |
| Installers & Ops | PowerShell / Bash / Node.js | [`install/install.ps1`](install/install.ps1), [`install/install.sh`](install/install.sh), [`scripts/deploy_cloudflare.mjs`](scripts/deploy_cloudflare.mjs), [`scripts/run_phase4_cloud.sh`](scripts/run_phase4_cloud.sh) |

---

## Real Measured Results (`$0.00` Paid GPU Spend So Far)

| Stage | Result |
| --- | --- |
| Pinned upstream | `karpathy/nanochat` @ `92d63d4e8bb4df75c3b71618f31ddde2378b2bcd` (MIT) |
| Anti-contamination (`scripts/verify_no_leak.py`) | `0` exact / `0` 8-gram collisions (`configs/eval_freeze.json`) |
| Tiny pretrain (`tiny-d4`, 36.7M params, steps 0→220) | `val bpb: 3.2355 → 2.0321` (exact resume match at step 30: `2.582509`), `1,502 MiB` VRAM |
| Fixed SFT (`shipment-tiny-d4`, 40 steps) | `0` NaNs, `lrm 1.000 → 0.050`, `val bpb: 2.8667 → 2.7112`, `1,535 MiB` VRAM |
| FastAPI load test (8 req, conc 3, 24 tok) | `8/8` OK, `0` errors, `7` queue events, **p50 TTFT `418.7 ms`**, **p95 TTFT `569.4 ms`**, **`41.5 tok/s`**, cancel release **`7.3 ms`** |
| Custom eval (`shipment-tiny-d4` baseline) | `identity 0/10`, `refusal 0/8`, `limits 0/8`, `xss escaping 4/4` ([`reports/eval_tiny_d4_custom.md`](reports/eval_tiny_d4_custom.md)) — tiny smoke checkpoint, **not** full `d24` |
| Cloudflare Edge bundle | `26.10 KiB` Worker (`9.29 KiB` gzip) + `47` static assets, strict CSP/HSTS/XFO/`Permissions-Policy`, `redactQueryString: true` |

Full details and honest model limits: [`reports/phase4_model_card.md`](reports/phase4_model_card.md).

### Upstream Bugs Found & Fixed in `vendor/nanochat/scripts/chat_sft.py`
[`scripts/shipment_sft.py`](scripts/shipment_sft.py) fixes three real issues caught during Phase 2:
1. `approx_progress` increments per **optimizer step** instead of per micro-batch (avoiding premature exit and negative `lrm`).
2. Guards against all-masked (`targets=-1`) micro-batches (preventing `0/0 = NaN` loss).
3. Isolates `GSM8K(test)` and `MMLU(test)` completely during SFT validation monitoring.

---

## Quick Start

### One-Line Terminal CLI Install

- **Windows (PowerShell):**
  ```powershell
  irm "https://shipment-ai.glassbox-lab.workers.dev/install/install.ps1" | iex
  ```
- **macOS / Linux:**
  ```bash
  curl -fsSL "https://shipment-ai.glassbox-lab.workers.dev/install/install.sh" | bash
  ```

### Run Full Stack Locally (Lab Mode + Assistant Mode + 100 MB RAG)

```powershell
# 1. Backend (serves real local shipment-tiny-d4 checkpoint + full SymPy + 100 MB RAG)
$env:NANOCHAT_BASE_DIR = "$PWD\.cache\nanochat"
$env:SHIPMENT_ENABLE_LOCAL_MODEL = "1"
$env:SHIPMENT_HIDE_HOST_INFO = "1"
$env:SHIPMENT_MODEL_TAG = "shipment-tiny-d4"
$env:SHIPMENT_MODEL_STEP = "40"
.\vendor\nanochat\.venv\Scripts\python.exe -m uvicorn serve.app:app --host 127.0.0.1 --port 8000

# 2. Frontend
npm --prefix web install
npm --prefix web run dev
```

### Run Verification Checks

```bash
# Worker strict type-check & unit tests
./web/node_modules/.bin/tsc -p worker/tsconfig.json --noEmit
./web/node_modules/.bin/tsc -p worker/tsconfig.json --noEmit false --outDir worker/dist
mv worker/dist/index.js worker/dist/index.mjs
node worker/test_worker.mjs

# Python FastAPI / STEM / SSRF / privacy tests
python -m pytest serve/tests/test_serve.py -v

# Next.js static export & lint
NEXT_EXPORT=1 NEXT_PUBLIC_API_URL="" npm --prefix web run build
```

---

## Security & Privacy

See [`SECURITY.md`](SECURITY.md) for full details:
- Zero `eval()` / `Function()` in Edge math solver; AST-allowlisted SymPy solver in Python.
- HTTPS-only DuckDuckGo results (blocks `http://`, localhost, IPs, credentials-in-URL, punycode, shorteners, risky TLDs).
- DNS + redirect-hop SSRF blocking in Python URL reader.
- All model output escaped as plain text; strict `CSP`, `HSTS`, `X-Frame-Options: DENY`, `nosniff`, and `Permissions-Policy`.
- `SHIPMENT_HIDE_HOST_INFO=1` hides GPU model names and local filesystem paths by default.

---

## Cloud Training (Gated — Approval Required)

Paid GPU runs are strictly gated with cost caps, checkpoint syncing, and auto-shutdown via [`scripts/run_with_guard.sh`](scripts/run_with_guard.sh) and [`scripts/run_phase4_cloud.sh`](scripts/run_phase4_cloud.sh). See [`configs/speedrun_d24.yaml`](configs/speedrun_d24.yaml) and [`data/DATA_MANIFEST.md`](data/DATA_MANIFEST.md) (uses **FineWeb-Edu ODC-By 1.0**, intentionally avoiding CC BY-NC 4.0 datasets).

---

## Credits & Licenses

- Repository code: [MIT License](LICENSE)
- Training pipeline based on **[`karpathy/nanochat`](https://github.com/karpathy/nanochat)** (MIT License, Copyright (c) 2025 Andrej Karpathy; preserved in [`vendor/nanochat/LICENSE`](vendor/nanochat/LICENSE)).
- Dataset licenses & exclusions: [`data/DATA_MANIFEST.md`](data/DATA_MANIFEST.md) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
- Brand marks in [`assets/`](assets/): minimal geometric SVG crest & wordmark (`shipment-ai-mark.svg`, `shipment-ai-logo.svg`).
