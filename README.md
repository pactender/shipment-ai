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
  or switch to Assistant Mode for live Tavily / multi-source HTTPS search, Cloudflare Workers AI synthesis,
  exact zero-<code>eval</code> math &amp; chemistry, coding help, and bring-your-own-key APIs.
</p>

<p align="center">
  <a href="https://shipment-ai.glassbox-lab-ai.workers.dev">Live Site</a> ·
  <a href="https://shipment-ai.glassbox-lab-ai.workers.dev/assistant">Assistant</a> ·
  <a href="https://shipment-ai.glassbox-lab-ai.workers.dev/chat">Lab</a> ·
  <a href="CLI.md">Terminal CLI</a> ·
  <a href="DEPLOYMENT.md">Deployment</a> ·
  <a href="reports/phase4_model_card.md">Model Card</a> ·
  <a href="SECURITY.md">Security</a>
</p>

<p align="center">
  <a href="https://github.com/pactender/shipment-ai/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/pactender/shipment-ai/ci.yml?branch=main&style=flat-square&label=CI&color=3bb0c4" alt="CI status" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-24235a?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/CLI-v0.3.0-3bb0c4?style=flat-square" alt="CLI v0.3.0" />
  <img src="https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-24235a?style=flat-square" alt="Platforms" />
  <img src="https://img.shields.io/badge/edge-Cloudflare%20Workers-3f7ee8?style=flat-square" alt="Cloudflare Workers" />
  <img src="https://img.shields.io/badge/lab%20mode-0%20third--party%20LLMs-8a3db8?style=flat-square" alt="Zero third-party LLMs in Lab Mode" />
</p>

---

## Live Features

| Mode | Route | What Runs | Honesty Rule |
| --- | --- | --- | --- |
| **Assistant** | [`/assistant`](https://shipment-ai.glassbox-lab-ai.workers.dev/assistant) | Multi-turn chat with **Tavily** primary search (+ free multi-source HTTPS fallback), **Cloudflare Workers AI** (`Llama 3.3 70B Fast` free tier), deterministic zero-`eval` math/algebra/unit/nested molar-mass checks, inline `[1]` citation cross-highlighting, slide-in Sources drawer, `Concise / Balanced / Detailed` focus modes, `Export .md`, automatic **seasonal chatbox trim** (toggleable in Settings), local browser chat history, and optional BYO keys (OpenRouter, Gemini, Groq, DeepSeek, Qwen, NVIDIA NIM). | Always labels the active provider & search engine plainly; works with zero user keys. |
| **Glass Box Lab** | [`/chat`](https://shipment-ai.glassbox-lab-ai.workers.dev/chat) | Small GPT model trained from scratch on `karpathy/nanochat` (MIT), streaming top-5 probabilities, Shannon entropy, temperature scaling, and exact `prefix_token_ids` reply branching. | **Zero third-party LLMs** ever generate answers in Lab Mode. |
| **Terminal CLI** | [`/cli`](https://shipment-ai.glassbox-lab-ai.workers.dev/cli) | Pure-Python `v0.3.0` interactive multi-turn REPL & one-shot client ([`shipment_cli/cli.py`](shipment_cli/cli.py)) with `--focus`, `/new`, `/status`, numbered HTTPS citations, follow-up prompts, SHA-256 download printing, and zero telemetry. | No admin/sudo required; session API keys stay in RAM only. |

> **Public Edge Boundary:** On Cloudflare Workers, Assistant Mode runs live (Tavily / multi-source HTTPS search, Workers AI synthesis, zero-`eval` scientific math & molar mass solver, and BYO-key proxy). PyTorch Lab Mode (`/v1/chat/stream`), 100 MB file RAG (`/v1/assistant/upload`), and full SymPy calculus run on the self-hosted Python backend and return an explicit `503` on the public edge — never spoofed.

---

## Visual Direction & Frontend Craft

- **Manga-Cover Poster Stage ([`MangaCoverStage3D.tsx`](web/src/components/MangaCoverStage3D.tsx)):** Interactive Three.js multi-plane depth cover featuring our custom original mascot ([`ambassador.png`](web/public/assets/ambassador.png)), custom GLSL Ben-Day halftone shader backdrop, oversized tilted stitched chartbook prop, comic offset silhouette, floating charms, and mouse-coupled 3D parallax.
- **2D Inked Ship Action Reel ([`ShipActionMotion.tsx`](web/src/components/ShipActionMotion.tsx)):** Fast-paced 5-shot DPR-scaled Canvas reel (title slam, storm dash, prow impact, top-down probability split, horizon silhouette) with shutter wipes, speed lines, and `prefers-reduced-motion` support.
- **Seasonal Chatbox Trim ([`SeasonalTrim.tsx`](web/src/components/SeasonalTrim.tsx)):** Adapts automatically by month (**Winter** snowbank, **Spring** petals, **Summer** wave crest, **Autumn** leaves) — toggleable `On / Off` in Model settings.
- **True Dark & Warm Paper Themes:** High-contrast obsidian dark mode (`#0e0d13`) and warm paper light mode (`#f6f3ea`), `Anton` display headings paired with `Space Grotesk` & `JetBrains Mono`, bespoke rounded-cap icons ([`Icons.tsx`](web/src/components/Icons.tsx)), and zero gradients/sparkles/emoji.

---

## Architecture

<p align="center">
  <img src="assets/shipment-ai-architecture.svg" alt="Shipment AI dual-mode architecture diagram" width="100%" />
</p>

### Multi-Language Codebase

| Layer | Stack | Entrypoints |
| --- | --- | --- |
| Edge API & Routing | TypeScript · Cloudflare Workers | [`worker/src/index.ts`](worker/src/index.ts), [`worker/cloudflare.config.ts`](worker/cloudflare.config.ts), [`worker/test_worker.mjs`](worker/test_worker.mjs) |
| Web Interface | TypeScript · React 19 · Next.js 15 · Three.js | [`web/src/app/`](web/src/app/), [`web/src/components/`](web/src/components/) |
| Training & Inference | Python · PyTorch · FastAPI | [`scripts/shipment_sft.py`](scripts/shipment_sft.py), [`serve/app.py`](serve/app.py), [`serve/tools/`](serve/tools/) |
| Terminal Client | Python (`httpx`) | [`shipment_cli/cli.py`](shipment_cli/cli.py), [`CLI.md`](CLI.md) |
| Installers & Scripts | PowerShell · Bash · Node.js | [`install/install.ps1`](install/install.ps1), [`install/install.sh`](install/install.sh), [`scripts/deploy_cloudflare.mjs`](scripts/deploy_cloudflare.mjs), [`scripts/run_phase4_cloud.sh`](scripts/run_phase4_cloud.sh) |

---

## Quick Start

### One-Line Terminal CLI Install (`v0.3.0`)

**Windows (PowerShell):**
```powershell
irm "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.ps1" | iex
```

**macOS / Linux:**
```bash
curl -fsSL "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.sh" | bash
```

**Quick commands:**
```bash
shipment                                        # multi-turn interactive REPL
shipment "latest AI news 2026"                  # live Tavily / HTTPS search + citations
shipment --focus concise "explain transformers" # concise | balanced | detailed
shipment --solve "molar mass Ca(OH)2"           # exact chemistry molar mass (74.0920 g/mol)
shipment --server http://127.0.0.1:8000 --lab   # connect to local nanochat Lab
```

See [`CLI.md`](CLI.md) for all slash commands (`/new`, `/focus`, `/search`, `/solve`, `/file`, `/url`, `/provider`, `/model`, `/temp`, `/probs`, `/key`, `/status`, `/clear`, `/quit`).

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
node worker/test_worker.mjs

# Python FastAPI, STEM, SSRF, and privacy tests
python -m pytest serve/tests/test_serve.py -v

# CLI syntax check
python -m py_compile shipment_cli/cli.py web/public/install/shipment_cli.py

# Next.js static export
NEXT_EXPORT=1 NEXT_PUBLIC_API_URL="" npm --prefix web run build
```

---

## Real Measured Results (`$0.00` Paid GPU Spend)

| Stage | Measured Result |
| --- | --- |
| Pinned upstream | `karpathy/nanochat` @ `92d63d4e8bb4df75c3b71618f31ddde2378b2bcd` (MIT) |
| Anti-contamination (`verify_no_leak.py`) | `0` exact / `0` 8-gram collisions (`configs/eval_freeze.json`) |
| Tiny pretrain (`tiny-d4`, 36.7M params, steps 0→220) | `val bpb: 3.2355 → 2.0321` (exact resume at step 30: `2.582509`), `1,502 MiB` VRAM |
| Fixed SFT (`shipment-tiny-d4`, 40 steps) | `0` NaNs, `lrm 1.000 → 0.050`, `val bpb: 2.8667 → 2.7112`, `1,535 MiB` VRAM |
| FastAPI load test (8 req, conc 3, 24 tok) | `8/8` OK, `0` errors, **p50 TTFT `418.7 ms`**, **p95 TTFT `569.4 ms`**, **`41.5 tok/s`**, cancel release **`7.3 ms`** |
| Baseline custom eval (`shipment-tiny-d4`) | `identity 0/10`, `refusal 0/8`, `limits 0/8`, `xss escaping 4/4` ([`reports/eval_tiny_d4_custom.md`](reports/eval_tiny_d4_custom.md)) — tiny smoke checkpoint, **not** full `d24` |
| Cloudflare Workers bundle | `63.36 KiB` Worker (`19.53 KiB` gzip), `1–3 ms` startup, strict CSP/HSTS/XFO/`Permissions-Policy`, `redactQueryString: true`, `no-store` on 4xx/5xx static assets |

### Upstream Bugs Found & Fixed
[`scripts/shipment_sft.py`](scripts/shipment_sft.py) fixes three real issues caught in `vendor/nanochat/scripts/chat_sft.py`:
1. `approx_progress` increments per **optimizer step** instead of per micro-batch (avoiding early exit and negative `lrm`).
2. Guards against all-masked (`targets=-1`) micro-batches (preventing `0/0 = NaN` loss).
3. Isolates `GSM8K(test)` and `MMLU(test)` completely during SFT validation monitoring.

---

## Security & Credits

- **Defense in depth ([`SECURITY.md`](SECURITY.md)):** zero `eval()`/`Function()` math parser, AST-allowlisted SymPy, HTTPS-only search filter, DNS + redirect-hop SSRF blocking, pure-React escaped output (no `dangerouslySetInnerHTML`), `SHIPMENT_HIDE_HOST_INFO=1`, strict CSP/HSTS/XFO/`Permissions-Policy`, and `redactQueryString: true` on edge traces.
- **License & attribution:** [MIT License](LICENSE) · Training pipeline based on **[`karpathy/nanochat`](https://github.com/karpathy/nanochat)** (MIT License, Copyright (c) 2025 Andrej Karpathy; preserved in [`vendor/nanochat/LICENSE`](vendor/nanochat/LICENSE)).
- **Datasets & notices:** [`data/DATA_MANIFEST.md`](data/DATA_MANIFEST.md) (FineWeb-Edu **ODC-By 1.0**, avoiding CC BY-NC 4.0) and [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).
- **Cloud training guard:** Paid runs are gated behind [`scripts/run_with_guard.sh`](scripts/run_with_guard.sh) and [`scripts/run_phase4_cloud.sh`](scripts/run_phase4_cloud.sh) with hard cost caps, checkpoint syncing, and auto-shutdown.
- **Issues & contact:** [biometrich938@gmail.com](mailto:biometrich938@gmail.com) or [GitHub Issues](https://github.com/pactender/shipment-ai/issues).
