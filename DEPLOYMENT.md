# Deployment Guide — Shipment AI

Shipment AI supports a **`$0/month` Cloudflare Workers** public deployment (frontend + Edge Assistant API + CLI installers) and an optional **self-hosted Python FastAPI** backend for PyTorch Glass Box Lab weights, full SymPy calculus, and 100 MB file RAG.

## Architecture

| Component | Host | What Runs There |
| --- | --- | --- |
| **Web UI + Edge API (`web/out/` + `worker/src/index.ts`)** | Cloudflare Workers (`$0` free tier) | `/`, `/assistant`, `/chat`, `/cli`, `/model-card`, unaltered SVG marks in `/assets/`, CLI installers in `/install/`, `/healthz`, `/v1/meta`, `/v1/assistant/status`, `/v1/assistant/openrouter-models`, `/v1/assistant/solve` (zero-`eval` math, nested molar mass, quadratic roots), `/v1/assistant/chat` (HTTPS-only DuckDuckGo + BYO-key providers) |
| **Full Python Backend (`serve/`)** | Local machine or Render Free / any >2 GB host | Full SymPy calculus/physics, streaming 100 MB BM25 RAG, SSRF-hardened URL reader, and **Glass Box Lab** (`shipment-tiny-d4`, local `karpathy/nanochat` PyTorch weights — zero third-party AI) |

> **Honest boundary:** On the public Cloudflare Edge deployment, `/v1/chat/stream`, `/v1/assistant/upload`, and `/v1/assistant/url` return an explicit `503` explaining that PyTorch weights and 100 MB PDF/file parsing require the self-hosted Python backend. Zero third-party APIs spoof Lab Mode.

---

## Option 1: Deploy to Cloudflare Workers (`cf` CLI + Vite Plugin)

Live URL: **`https://shipment-ai.glassbox-lab-ai.workers.dev`**

1. Build the static Next.js export (includes `/assets/` SVGs and `/install/` CLI scripts):
   ```powershell
   $env:NEXT_EXPORT = "1"
   $env:NEXT_PUBLIC_API_URL = ""
   npm --prefix web run build
   ```
2. Build and deploy with `cf` inside [`worker/`](worker/) (configured via [`worker/cloudflare.config.ts`](worker/cloudflare.config.ts) and [`worker/vite.config.ts`](worker/vite.config.ts)):
   ```powershell
   cd worker
   cf build
   cf deploy --prebuilt
   ```
   Observability Logs and Traces (`redactQueryString: true`) are enabled automatically, and [`web/public/_headers`](web/public/_headers) plus `SECURITY_HEADERS` in [`worker/src/index.ts`](worker/src/index.ts) enforce strict CSP, HSTS, `X-Frame-Options: DENY`, `nosniff`, and `Permissions-Policy`.

*(Alternative zero-dependency REST uploader: `node scripts\deploy_cloudflare.mjs` using `CLOUDFLARE_API_TOKEN`.)*

---

## Option 2: Self-Host Python Backend (`serve/`)

### Local (Full Lab Mode + Assistant Mode)
```powershell
$env:NANOCHAT_BASE_DIR = "$PWD\.cache\nanochat"
$env:SHIPMENT_ENABLE_LOCAL_MODEL = "1"
$env:SHIPMENT_HIDE_HOST_INFO = "1"
$env:SHIPMENT_MODEL_TAG = "shipment-tiny-d4"
$env:SHIPMENT_MODEL_STEP = "40"
.\vendor\nanochat\.venv\Scripts\python.exe -m uvicorn serve.app:app --host 127.0.0.1 --port 8000
```

### Render Free (`$0`, Assistant Mode)
1. Push the repo to GitHub (`.gitignore` already excludes `.env`, `.cache/`, `.venv/`, `*.mp4`, `*.pt`, `*.parquet`).
2. Create a Blueprint on [Render](https://render.com/) using [`render.yaml`](render.yaml) and [`Dockerfile`](Dockerfile).
3. Configure optional env vars (`SHIPMENT_CORS_ORIGINS`, `OPENROUTER_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY`, `DEEPSEEK_API_KEY`, `DASHSCOPE_API_KEY`, `NVIDIA_API_KEY`).

---

## Optional Secrets on Cloudflare Workers
To supply default server-side API keys (never required — users can also paste session-only keys in the browser):
```powershell
npx wrangler secret put OPENROUTER_API_KEY --name shipment-ai
npx wrangler secret put GEMINI_API_KEY --name shipment-ai
```
