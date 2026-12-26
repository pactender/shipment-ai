"""Shipment AI interactive terminal CLI (pure Python + httpx; zero telemetry, no admin rights).

Supports:
- One-shot prompts: `shipment "Who is Elon Musk?"`
- Direct math/physics/chemistry check: `shipment --solve "diff(sin(x)*x^2, x)"`
- Direct safe HTTPS DuckDuckGo search: `shipment --search "Newton laws of motion"`
- Glass Box Lab streaming with inline token probs: `shipment --lab "Who are you?"`
- Full interactive REPL: `shipment` (with /help, /mode, /search, /solve, /file, /url, /provider, /model, /temp, /key, /status, /clear, /quit)

No PC info is collected or transmitted. Session API keys stay in RAM only.
"""

from __future__ import annotations

import argparse
import getpass
import json
import os
import sys
from pathlib import Path
from typing import Any

import httpx

DEFAULT_SERVER = os.environ.get("SHIPMENT_SERVER_URL", "https://shipment-ai.glassbox-lab.workers.dev").rstrip("/")


def _enable_windows_ansi() -> bool:
    if os.environ.get("NO_COLOR") or not sys.stdout.isatty():
        return False
    if os.name == "nt":
        try:
            import ctypes

            kernel32 = ctypes.windll.kernel32
            handle = kernel32.GetStdHandle(-11)  # STD_OUTPUT_HANDLE
            mode = ctypes.c_uint32()
            if kernel32.GetConsoleMode(handle, ctypes.byref(mode)):
                kernel32.SetConsoleMode(handle, mode.value | 0x0004)
            return True
        except Exception:
            return False
    return True


USE_COLOR = _enable_windows_ansi()


def _c(code: str, text: str) -> str:
    return f"\033[{code}m{text}\033[0m" if USE_COLOR else text


def teal(t: str) -> str:
    return _c("38;2;59;176;196", t)


def purple(t: str) -> str:
    return _c("38;2;182;124;224", t)


def blue(t: str) -> str:
    return _c("38;2;111;163;242", t)


def muted(t: str) -> str:
    return _c("2", t)


def bold(t: str) -> str:
    return _c("1", t)


def print_banner(server: str, mode: str, provider_label: str) -> None:
    print()
    print(f"  {bold('SHIPMENT AI')}  {muted('v0.2.0 Â· Terminal Client (not a logistics product)')}")
    print(f"  {muted('Server:')} {server}")
    print(f"  {muted('Mode:')}   {teal(mode)}  {muted('Â·')}  {purple(provider_label)}")
    print(f"  {muted('Type /help for commands, /quit to exit.')}")
    print()


def print_help() -> None:
    rows = [
        ("/help", "Show this command guide"),
        ("/mode assistant|lab", "Switch between Assistant Mode and Glass Box Lab"),
        ("/search <query>", "Safest-HTTPS DuckDuckGo search with source links"),
        ("/solve <expr>", "Verify math, physics, or chemistry with SymPy"),
        ("/file <path>", "Upload & index a local file (up to 100 MB)"),
        ("/url <https://...>", "Fetch & index a public URL (SSRF-protected)"),
        ("/docs", "List indexed documents on the server"),
        ("/provider <name>", "auto | zero_key_local | openrouter | gemini | groq | deepseek | qwen | nvidia"),
        ("/model <id>", "Set model ID (e.g. nvidia/nemotron-3-ultra-550b-a55b:free)"),
        ("/temp <0.0-2.0>", "Set generation temperature"),
        ("/probs on|off", "Toggle inline token probability readout in Lab Mode"),
        ("/key", "Enter session API key (hidden input, RAM only)"),
        ("/status", "Show server health & active provider"),
        ("/clear", "Clear screen"),
        ("/quit", "Exit cleanly"),
    ]
    print()
    for cmd, desc in rows:
        print(f"  {teal(cmd.ljust(22))} {desc}")
    print()


class Session:
    def __init__(self, server: str, mode: str = "assistant"):
        self.server = server.rstrip("/")
        self.mode = mode
        self.provider = "auto"
        self.model: str | None = None
        self.temperature = 0.4
        self.max_tokens = 1024
        self.use_web = True
        self.use_sympy = True
        self.show_probs = False
        self.session_key: str | None = None

    def _headers(self) -> dict[str, str]:
        h = {"Content-Type": "application/json"}
        if self.session_key:
            h["X-Provider-Api-Key"] = self.session_key
        return h

    def status(self) -> dict[str, Any]:
        with httpx.Client(timeout=15.0) as client:
            r = client.get(f"{self.server}/healthz")
            r.raise_for_status()
            return r.json()

    def solve(self, expr: str) -> None:
        with httpx.Client(timeout=20.0) as client:
            r = client.post(f"{self.server}/v1/assistant/solve", json={"expression": expr}, headers=self._headers())
        if r.status_code >= 400:
            print(f"  {purple('Error:')} {r.json().get('detail', r.text)}")
            return
        d = r.json()
        print(f"\n  {teal('SymPy Â· ' + d.get('kind', 'result'))}  {muted(d.get('input', ''))}")
        print(f"  {bold(str(d.get('exact', '')))}")
        if d.get("numeric") is not None and str(d.get("numeric")) != str(d.get("exact")):
            print(f"  {muted('Numeric:')} {d['numeric']}")
        if d.get("steps"):
            print(f"  {muted('Steps:')}   {d['steps']}")
        print()

    def upload_file(self, path_str: str) -> None:
        p = Path(path_str).expanduser()
        if not p.is_file():
            print(f"  {purple('Error:')} File not found: {p}")
            return
        size = p.stat().st_size
        if size > 100 * 1024 * 1024:
            print(f"  {purple('Error:')} File exceeds 100 MB limit.")
            return
        print(f"  {muted(f'Uploading {p.name} ({size / 1024:.1f} KB)...')}")
        with p.open("rb") as f, httpx.Client(timeout=120.0) as client:
            r = client.post(f"{self.server}/v1/assistant/upload", files={"file": (p.name, f)})
        if r.status_code >= 400:
            print(f"  {purple('Error:')} {r.json().get('detail', r.text)}")
            return
        d = r.json()
        print(f"  {teal('Indexed')} {d['filename']} ({d['chunks']} chunks)\n")

    def fetch_url(self, url: str) -> None:
        print(f"  {muted('Fetching URL safely...')}")
        with httpx.Client(timeout=25.0) as client:
            r = client.post(f"{self.server}/v1/assistant/url", json={"url": url}, headers=self._headers())
        if r.status_code >= 400:
            print(f"  {purple('Error:')} {r.json().get('detail', r.text)}")
            return
        d = r.json()
        print(f"  {teal('Indexed URL')} {d['url']} ({d['chunks']} chunks)\n")

    def list_docs(self) -> None:
        with httpx.Client(timeout=15.0) as client:
            r = client.get(f"{self.server}/v1/assistant/status")
            r.raise_for_status()
            docs = r.json().get("docs", [])
        if not docs:
            print(f"  {muted('No indexed files or URLs.')}\n")
            return
        print()
        for d in docs:
            print(f"  {teal(d['doc_id'])}  {d['filename']}  {muted(str(d['chunks']) + ' chunks')}")
        print()

    def ask_assistant(self, question: str, force_web: bool | None = None, force_sympy: bool | None = None) -> None:
        payload = {
            "question": question,
            "use_web_search": self.use_web if force_web is None else force_web,
            "use_sympy": self.use_sympy if force_sympy is None else force_sympy,
            "web_max_results": 5,
            "top_k": 4,
            "provider": self.provider,
            "model": self.model,
            "temperature": self.temperature,
            "max_tokens": self.max_tokens,
        }
        with httpx.Client(timeout=60.0) as client:
            r = client.post(f"{self.server}/v1/assistant/chat", json=payload, headers=self._headers())
        if r.status_code >= 400:
            try:
                detail = r.json().get("detail", r.text)
            except Exception:
                detail = r.text
            print(f"\n  {purple('Error:')} {detail}\n")
            return
        d = r.json()
        print()
        stem = d.get("stem_result")
        if stem and stem.get("ok"):
            print(f"  {teal('SymPy Â· ' + stem['kind'])}: {bold(str(stem['exact']))}")
            if stem.get("steps"):
                print(f"  {muted(stem['steps'])}")
            print()

        prov_label = d.get("provider", {}).get("label", "assistant")
        print(f"  {muted(prov_label)}")
        print()
        for line in (d.get("answer") or "").splitlines():
            print(f"  {line}")
        print()

        web_results = d.get("web_results") or []
        if web_results:
            print(f"  {teal('Web sources (HTTPS only):')}")
            for w in web_results:
                label = w.get("safety_label", "HTTPS")
                print(f"    - {bold(w['location'])}  {purple('[' + label + ']')}")
                print(f"      {blue(w['url'])}")
            print()

        citations = d.get("citations") or []
        if citations:
            print(f"  {purple('Document citations:')}")
            for c in citations:
                print(f"    - {teal(c['source'] + ' Â· ' + c['location'])}  {muted('BM25 ' + str(c['score']))}")
                print(f"      {c['text'][:200]}...")
            print()

    def ask_lab(self, prompt: str) -> None:
        payload = {
            "messages": [{"role": "user", "content": prompt}],
            "temperature": self.temperature,
            "top_k": 40,
            "max_new_tokens": min(self.max_tokens, 160),
            "seed": 42,
        }
        print()
        print(f"  {muted('Lab Mode (local nanochat weights â€” no external API)')}")
        print("  ", end="", flush=True)
        ev_name = ""
        try:
            with httpx.Client(timeout=60.0) as client:
                with client.stream("POST", f"{self.server}/v1/chat/stream", json=payload) as r:
                    if r.status_code >= 400:
                        body = r.read().decode("utf-8", errors="replace")
                        print(f"\n  {purple('Error:')} {body}\n")
                        return
                    for line in r.iter_lines():
                        if line.startswith("event: "):
                            ev_name = line[7:].strip()
                        elif line.startswith("data: "):
                            data = json.loads(line[6:])
                            if ev_name == "queued":
                                print(muted(f"[queued #{data.get('position')}] "), end="", flush=True)
                            elif ev_name == "token":
                                txt = data.get("text", "")
                                if self.show_probs:
                                    p_pct = data.get("raw_prob", 0.0) * 100
                                    ent = data.get("entropy", 0.0)
                                    print(f"{txt}{muted(f'[{p_pct:.0f}%|H{ent:.1f}]')}", end="", flush=True)
                                else:
                                    print(txt, end="", flush=True)
                            elif ev_name == "done":
                                tps = data.get("tok_per_s", "")
                                ct = data.get("completion_tokens", 0)
                                print(f"\n\n  {muted(f'{ct} tok Â· {tps} tok/s')}\n")
                            elif ev_name == "error":
                                print(f"\n  {purple('Error:')} {data.get('message')}\n")
        except KeyboardInterrupt:
            print(f"\n  {muted('[stopped]')}\n")


def handle_slash(sess: Session, line: str) -> bool:
    """Handle slash command. Returns False to exit REPL."""
    parts = line.strip().split(maxsplit=1)
    cmd = parts[0].lower()
    arg = parts[1].strip() if len(parts) > 1 else ""

    if cmd in ("/quit", "/exit", "/q"):
        return False
    if cmd == "/help":
        print_help()
    elif cmd == "/clear":
        os.system("cls" if os.name == "nt" else "clear")
    elif cmd == "/mode":
        if arg in ("assistant", "lab"):
            sess.mode = arg
            print(f"  {teal('Mode:')} {sess.mode}\n")
        else:
            print(f"  {muted('Usage: /mode assistant|lab')}\n")
    elif cmd == "/search":
        if arg:
            sess.ask_assistant(arg, force_web=True, force_sympy=False)
        else:
            print(f"  {muted('Usage: /search <query>')}\n")
    elif cmd == "/solve":
        if arg:
            sess.solve(arg)
        else:
            print(f"  {muted('Usage: /solve <expression>')}\n")
    elif cmd == "/file":
        if arg:
            sess.upload_file(arg)
        else:
            print(f"  {muted('Usage: /file <path>')}\n")
    elif cmd == "/url":
        if arg:
            sess.fetch_url(arg)
        else:
            print(f"  {muted('Usage: /url <https://...>')}\n")
    elif cmd == "/docs":
        sess.list_docs()
    elif cmd == "/provider":
        valid = {"auto", "zero_key_local", "openrouter", "gemini", "groq", "deepseek", "qwen", "nvidia"}
        if arg in valid:
            sess.provider = arg
            print(f"  {teal('Provider:')} {arg}\n")
        else:
            print(f"  {muted('Options:')} {', '.join(sorted(valid))}\n")
    elif cmd == "/model":
        sess.model = arg or None
        print(f"  {teal('Model:')} {sess.model or 'default'}\n")
    elif cmd == "/temp":
        try:
            val = float(arg)
            if not (0.0 <= val <= 2.0):
                raise ValueError
            sess.temperature = val
            print(f"  {teal('Temperature:')} {sess.temperature:.1f}\n")
        except ValueError:
            print(f"  {muted('Usage: /temp <0.0-2.0>')}\n")
    elif cmd == "/probs":
        sess.show_probs = arg.lower() in ("on", "1", "true", "yes")
        print(f"  {teal('Inline probs:')} {'on' if sess.show_probs else 'off'}\n")
    elif cmd == "/key":
        try:
            k = getpass.getpass("  Session API key (hidden, RAM only, empty to clear): ").strip()
            sess.session_key = k or None
            print(f"  {teal('Key updated')} (stored in RAM only)\n")
        except (EOFError, KeyboardInterrupt):
            print()
    elif cmd == "/status":
        st = sess.status()
        print(f"\n  {muted('Status:')}   {teal(st.get('status', 'unknown'))}")
        print(f"  {muted('Lab model:')} {st.get('model_tag') or 'disabled on server'}")
        print(f"  {muted('Provider:')} {st.get('assistant_provider', {}).get('label', 'unknown')}")
        print(f"  {muted('Docs:')}     {st.get('indexed_docs', 0)}\n")
    else:
        print(f"  {purple('Unknown command:')} {cmd}  {muted('(type /help)')}\n")
    return True


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="shipment",
        description="Shipment AI interactive terminal client (Assistant Mode + Glass Box Lab).",
    )
    parser.add_argument("prompt", nargs="*", help="One-shot prompt (omit to start interactive REPL)")
    parser.add_argument("--server", default=DEFAULT_SERVER, help="Shipment AI API URL")
    parser.add_argument("--lab", action="store_true", help="Use Glass Box Lab (local nanochat weights)")
    parser.add_argument("--probs", action="store_true", help="Show inline token probabilities in Lab Mode")
    parser.add_argument("--search", dest="search_q", help="Run safest-HTTPS DuckDuckGo search")
    parser.add_argument("--solve", dest="solve_expr", help="Verify math/physics/chemistry with SymPy")
    parser.add_argument("--provider", default="auto", help="Provider name for Assistant Mode")
    parser.add_argument("--model", default=None, help="Model ID override")
    parser.add_argument("--temp", type=float, default=0.4, help="Sampling temperature (0.0-2.0)")
    args = parser.parse_args(argv)

    sess = Session(server=args.server, mode="lab" if args.lab else "assistant")
    sess.show_probs = args.probs
    sess.provider = args.provider
    sess.model = args.model
    sess.temperature = max(0.0, min(2.0, args.temp))

    try:
        if args.solve_expr:
            sess.solve(args.solve_expr)
            return 0
        if args.search_q:
            sess.ask_assistant(args.search_q, force_web=True, force_sympy=False)
            return 0
        if args.prompt:
            q = " ".join(args.prompt)
            if args.lab:
                sess.ask_lab(q)
            else:
                sess.ask_assistant(q)
            return 0
    except httpx.ConnectError:
        print(f"  {purple('Could not connect to')} {sess.server}", file=sys.stderr)
        return 1
    except Exception as exc:
        print(f"  {purple('Error:')} {exc}", file=sys.stderr)
        return 1

    # Interactive REPL
    prov_label = "connecting..."
    try:
        st = sess.status()
        prov_label = st.get("assistant_provider", {}).get("label", "unknown")
    except Exception:
        prov_label = "server offline â€” start API or pass --server URL"
    print_banner(sess.server, sess.mode, prov_label)

    while True:
        try:
            prompt_prefix = f"{teal('shipment')}{muted('[' + sess.mode + ']')} > "
            line = input(prompt_prefix).strip()
        except (EOFError, KeyboardInterrupt):
            print(f"\n  {muted('Bye.')}\n")
            break
        if not line:
            continue
        try:
            if line.startswith("/"):
                if not handle_slash(sess, line):
                    print(f"  {muted('Bye.')}\n")
                    break
            elif sess.mode == "lab":
                sess.ask_lab(line)
            else:
                sess.ask_assistant(line)
        except httpx.ConnectError:
            print(f"  {purple('Server unreachable:')} {sess.server}\n")
        except Exception as exc:
            print(f"  {purple('Error:')} {exc}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
