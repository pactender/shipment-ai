# Security Policy

Shipment AI is built as a transparent, defense-in-depth engineering showcase.

## Built-In Protections

- **No dynamic code execution:**
  - Edge math solver (`worker/src/index.ts`) uses a pure recursive-descent parser (zero `eval()`, zero `Function()`).
  - Python STEM solver (`serve/tools/stem_solver.py`) validates expressions with a strict AST allowlist before calling SymPy.
- **SSRF & URL safety filtering:**
  - Web search results (`serve/tools/web_search.py` and Edge `ddgSearchEdge`) enforce HTTPS-only URLs and block `localhost`, private/literal IPs, credentials-in-URL, punycode (`xn--`), URL shorteners, and risky TLDs.
  - Server-side URL reading (`serve/tools/url_reader.py`) resolves DNS and rejects private/link-local/loopback/metadata IP ranges on every redirect hop.
- **XSS & browser hardening:**
  - All generated model text is escaped and rendered strictly as plain text (never `dangerouslySetInnerHTML`).
  - Edge responses send `Content-Security-Policy` (`font-src 'self'`, `frame-ancestors 'none'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, and `Permissions-Policy`.
- **Privacy by default:**
  - `SHIPMENT_HIDE_HOST_INFO=1` hides host GPU names and local filesystem paths from `/v1/meta` and error responses.
  - Cloudflare Workers observability sets `redactQueryString: true`; structured request logs never record API keys, headers, or user prompts.
  - Session-only BYO API keys live in memory only and are never written to disk or logs.
- **Transparent CLI installers:**
  - `install/install.ps1` and `install/install.sh` run strictly in user space (no admin/sudo, no telemetry, no registry edits) and print the SHA-256 digest of `shipment_cli.py`.

## Reporting a Vulnerability

Please open a private security advisory on GitHub (**Security → Report a vulnerability**) or email **[biometrich938@gmail.com](mailto:biometrich938@gmail.com)** rather than posting exploit details in a public issue. Include reproduction steps, affected component (`worker/`, `serve/`, `web/`, or `shipment_cli/`), and impact.
