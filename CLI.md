# Shipment AI Terminal CLI (`v0.3.0`)

Run Shipment AI directly from Windows PowerShell, macOS Terminal, or Linux bash.

- **Readable pure Python** ([`shipment_cli/cli.py`](shipment_cli/cli.py), depends only on `httpx`).
- **Default live server:** `https://shipment-ai.glassbox-lab-ai.workers.dev` (override anytime via `--server` or `SHIPMENT_SERVER_URL`).
- **Multi-turn conversations:** tracks the last 6 messages inside the REPL; use `/new` to reset.
- **User-scope install only:** no `sudo`, no admin rights, no telemetry, no registry edits.
- **Session API keys stay in RAM only** (prompted via hidden `getpass` when using `/key`).
- **Auditable checksum:** installers print the SHA-256 hash of `shipment_cli.py` on download.

## One-Line Install

### Windows (PowerShell)
```powershell
irm "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.ps1" | iex
```

### macOS / Linux
```bash
curl -fsSL "https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.sh" | bash
```

### From a Local Clone
```bash
python -m pip install --upgrade .
```

## Quick Commands

```bash
# Start interactive multi-turn REPL
shipment

# Check installed version
shipment --version

# One-shot questions, HTTPS web search, focus control, or exact STEM checks
shipment "latest AI news 2026"
shipment --focus concise "explain transformer attention"
shipment --search "best Elden Ring builds"
shipment --solve "molar mass Ca(OH)2"
shipment --solve "x^2 - 5x + 6 = 0"

# Connect to a self-hosted Python backend (full SymPy + 100 MB RAG + local nanochat Lab)
shipment --server http://127.0.0.1:8000 --lab --probs "Who are you?"
```

## Interactive Slash Commands

| Command | Action |
| --- | --- |
| `/help` | Show command guide |
| `/new` | Start a new chat (clears conversation history) |
| `/mode assistant\|lab` | Switch between Assistant Mode and Glass Box Lab |
| `/focus concise\|balanced\|detailed` | Switch reply length and detail |
| `/search <query>` | HTTPS web search (Tavily or free multi-source fallback) |
| `/solve <expr>` | Exact math, quadratic roots, and molar mass (full SymPy on local backend) |
| `/file <path>` | Upload and index a local file (up to 100 MB on self-hosted backend) |
| `/url <https://...>` | Fetch and index a public URL (SSRF-protected on self-hosted backend) |
| `/docs` | List indexed sources |
| `/provider <name>` | `auto`, `workers_ai`, `zero_key_local`, `openrouter`, `gemini`, `groq`, `deepseek`, `qwen`, `nvidia` |
| `/model <id>` | Switch model ID override |
| `/temp <0.0-2.0>` | Set sampling temperature |
| `/probs on\|off` | Toggle inline token probabilities in Lab Mode |
| `/key` | Enter session API key (hidden input, RAM only) |
| `/status` | Show server health, search engine, focus mode & active provider |
| `/clear` | Clear terminal screen |
| `/quit` | Exit cleanly |

## Uninstall

- **Windows:** `Remove-Item -Recurse -Force "$HOME\.shipment-ai"`
- **macOS / Linux:** `rm -rf ~/.shipment-ai ~/.local/bin/shipment`

## Issues & Contact

Email [biometrich938@gmail.com](mailto:biometrich938@gmail.com) or open an issue at https://github.com/pactender/shipment-ai/issues.
