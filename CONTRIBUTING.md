# Contributing

Thank you for checking out Shipment AI.

## Project Principles

1. **Dual-mode honesty:** Lab Mode (`/chat`) uses strictly our own trained `karpathy/nanochat` checkpoint — never route third-party LLM outputs through Lab Mode. Assistant Mode (`/assistant`) always badges external providers clearly.
2. **Real numbers only:** Do not invent benchmark scores, eval pass rates, API capabilities, or dataset licenses.
3. **Security first:** Escape all model output, avoid `eval`/`exec`, enforce SSRF checks on outbound fetches, and keep secrets strictly in environment variables.
4. **No paid compute surprises:** Never add scripts that launch paid cloud GPUs without explicit budget caps, checkpoints, and auto-shutdown guards.

## Local Checks

```bash
# Edge Worker type-check + unit tests
npx --prefix web tsc -p worker/tsconfig.json --noEmit
npx --prefix web tsc -p worker/tsconfig.json --noEmit false --outDir worker/dist
mv worker/dist/index.js worker/dist/index.mjs
node worker/test_worker.mjs

# Frontend static build & lint
NEXT_EXPORT=1 NEXT_PUBLIC_API_URL="" npm --prefix web run build

# Python FastAPI & STEM/SSRF tests
python -m pytest serve/tests/test_serve.py -v
python -m py_compile shipment_cli/cli.py
```

Pull requests should keep all checks green in GitHub Actions (`.github/workflows/ci.yml`).

## Contact for Issues

For bugs, feedback, or questions, open a GitHub Issue or email [biometrich938@gmail.com](mailto:biometrich938@gmail.com).
