"""Shipment AI interactive terminal CLI (pure Python + httpx; zero telemetry, no admin rights).

Supports:
- One-shot prompts: `shipment "latest AI news 2026"`
- Direct math/physics/chemistry check: `shipment --solve "molar mass Ca(OH)2"`
- Direct HTTPS web search (Tavily + multi-source fallback): `shipment --search "best Elden Ring builds"`
- Reply depth control: `shipment --focus concise|balanced|detailed "..."`
- Glass Box Lab streaming with inline token probs: `shipment --lab "Who are you?"`
- Full multi-turn interactive REPL: `shipment` (/help, /mode, /focus, /search, /solve, /new, /file, /url, /provider, /model, /temp, /key, /status, /clear, /quit)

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

CLI_VERSION = "0.3.0"

DEFAULT_SERVER = os.environ.get(
    "SHIPMENT_SERVER_URL",
    "https://shipment-ai.glassbox-lab-ai.workers.dev",
).rstrip("/")


def _configure_stdio_utf8() -> None:
    for stream in (sys.stdout, sys.stderr):
        try:
            if hasattr(stream, "reconfigure"):
                stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass


_configure_stdio_utf8()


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


def print_banner(server: str, mode: str, provider_label: str, search_engine: str) -> None:
    print()
    print(f"  {bold('SHIPMENT AI')}  {muted('v0.3.0 · Terminal Client (not a logistics product)')}")
    print(f"  {muted('Server:')} {server}")
    print(f"  {muted('Mode:')}   {teal(mode)}  {muted('·')}  {purple(provider_label)}")
    if search_engine:
        eng = "Tavily Search" if search_engine == "tavily" else "Multi-source HTTPS"
        print(f"  {muted('Search:')} {teal(eng)}")
    print(f"  {muted('Type /help for commands, /new to reset chat, /quit to exit.')}")
    print()


def print_help() -> None:
    rows = [
        ("/help", "Show this command guide"),
        ("/new", "Start a fresh conversation (clears chat history)"),
        ("/mode assistant|lab", "Switch between Assistant Mode and Glass Box Lab"),
        ("/focus concise|balanced|detailed", "Adjust reply length and detail"),
        ("/search <query>", "HTTPS web search (Tavily or free multi-source fallback)"),
        ("/solve <expr>", "Verify math, physics, or chemistry (full SymPy on local backend)"),
        ("/file <path>", "Upload & index a local file (up to 100 MB on self-hosted backend)"),
        ("/url <https://...>", "Fetch & index a public URL (SSRF-protected on self-hosted backend)"),
        ("/docs", "List indexed documents on the server"),
        ("/provider <name>", "auto | workers_ai | zero_key_local | openrouter | gemini | groq | deepseek | qwen | nvidia"),
        ("/model <id>", "Set model ID override"),
        ("/temp <0.0-2.0>", "Set generation temperature"),
        ("/probs on|off", "Toggle inline token probability readout in Lab Mode"),
        ("/key", "Enter session API key (hidden input, RAM only)"),
        ("/status", "Show server health, search engine & active provider"),
        ("/clear", "Clear screen"),
        ("/quit", "Exit cleanly"),
    ]
    print()
    for cmd, desc in rows:
        print(f"  {teal(cmd.ljust(34))} {desc}")
    print()


class Session:
    def __init__(self, server: str, mode: str = "assistant", focus_mode: str = "balanced"):
        self.server = server.rstrip("/")
        self.mode = mode
        self.focus_mode = focus_mode if focus_mode in ("concise", "balanced", "detailed") else "balanced"
        self.provider = "auto"
        self.model: str | None = None
        self.temperature = 0.35
        self.max_tokens = 900
        self.use_web = True
        self.use_sympy = True
        self.show_probs = False
        self.session_key: str | None = None
        self.history: list[dict[str, str]] = []

    def _headers(self) -> dict[str, str]:
        h = {"Content-Type": "application/json"}
        if self.session_key:
            h["X-Provider-Api-Key"] = self.session_key
        return h

    def _extract_detail(self, r: httpx.Response) -> str:
        try:
            data = r.json()
            if isinstance(data, dict) and data.get("detail"):
                return str(data["detail"])
        except Exception:
            pass
        return (r.text or f"HTTP {r.status_code}").strip()[:300]

    def status(self) -> dict[str, Any]:
        with httpx.Client(timeout=15.0) as client:
            r = client.get(f"{self.server}/healthz")
            r.raise_for_status()
            return r.json()

    def solve(self, expr: str) -> None:
        try:
            with httpx.Client(timeout=20.0) as client:
                r = client.post(
                    f"{self.server}/v1/assistant/solve",
                    json={"expression": expr},
                    headers=self._headers(),
                )
        except httpx.TimeoutException:
            print(f"  {purple('Timeout:')} Solver request timed out. Please try again.")
            return
        if r.status_code >= 400:
            print(f"  {purple('Error:')} {self._extract_detail(r)}")
            return
        d = r.json()
        print(f"\n  {teal('Exact · ' + d.get('kind', 'result'))}  {muted(d.get('input', ''))}")
        print(f"  {bold(str(d.get('exact', '')))}")
        if d.get("numeric") is not None and str(d.get("numeric")) != str(d.get("exact")):
            print(f"  {muted('Numeric:')} {d['numeric']}")
        if d.get("steps"):
            print(f"  {muted('Steps:')}   {d['steps']}")
        print()

    def upload_file(self, path_str: str) -> None:
        cleaned = path_str.strip()
        if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ('"', "'"):
            cleaned = cleaned[1:-1]
        p = Path(cleaned).expanduser()
        if not p.is_file():
            print(f"  {purple('Error:')} File not found: {p}")
            return
        size = p.stat().st_size
        if size > 100 * 1024 * 1024:
            print(f"  {purple('Error:')} File exceeds 100 MB limit.")
            return
        print(f"  {muted(f'Uploading {p.name} ({size / 1024:.1f} KB)...')}")
        try:
            with p.open("rb") as f, httpx.Client(timeout=120.0) as client:
                r = client.post(f"{self.server}/v1/assistant/upload", files={"file": (p.name, f)})
        except httpx.TimeoutException:
            print(f"  {purple('Timeout:')} Upload timed out. Try a smaller file or local backend.")
            return
        if r.status_code >= 400:
            print(f"  {purple('Error:')} {self._extract_detail(r)}")
            return
        d = r.json()
        print(f"  {teal('Indexed')} {d['filename']} ({d['chunks']} chunks)\n")

    def fetch_url(self, url: str) -> None:
        cleaned = url.strip()
        if len(cleaned) >= 2 and cleaned[0] == cleaned[-1] and cleaned[0] in ('"', "'"):
            cleaned = cleaned[1:-1]
        print(f"  {muted('Fetching URL safely...')}")
        try:
            with httpx.Client(timeout=25.0) as client:
                r = client.post(
                    f"{self.server}/v1/assistant/url",
                    json={"url": cleaned},
                    headers=self._headers(),
                )
        except httpx.TimeoutException:
            print(f"  {purple('Timeout:')} URL fetch timed out.")
            return
        if r.status_code >= 400:
            print(f"  {purple('Error:')} {self._extract_detail(r)}")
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

    def ask_assistant(
        self,
        question: str,
        force_web: bool | None = None,
        force_sympy: bool | None = None,
    ) -> None:
        target_max = 420 if self.focus_mode == "concise" else (1400 if self.focus_mode == "detailed" else self.max_tokens)
        payload = {
            "question": question,
            "use_web_search": self.use_web if force_web is None else force_web,
            "use_sympy": self.use_sympy if force_sympy is None else force_sympy,
            "web_max_results": 10,
            "top_k": 4,
            "provider": self.provider,
            "model": self.model,
            "temperature": self.temperature,
            "max_tokens": target_max,
            "focus_mode": self.focus_mode,
            "history": self.history[-6:],
        }
        try:
            with httpx.Client(timeout=60.0) as client:
                r = client.post(f"{self.server}/v1/assistant/chat", json=payload, headers=self._headers())
        except httpx.TimeoutException:
            print(f"\n  {purple('Timeout:')} Request took too long. Try again or use --focus concise.\n")
            return
        if r.status_code >= 400:
            print(f"\n  {purple('Error:')} {self._extract_detail(r)}\n")
            return
        d = r.json()
        answer_text = d.get("answer") or ""
        print()
        stem = d.get("stem_result")
        if stem and stem.get("ok"):
            print(f"  {teal('Exact · ' + stem['kind'])}: {bold(str(stem['exact']))}")
            if stem.get("steps"):
                print(f"  {muted(stem['steps'])}")
            print()

        prov_label = d.get("provider", {}).get("label", "assistant")
        print(f"  {muted(prov_label)}")
        print()
        for line in answer_text.splitlines():
            print(f"  {line}")
        print()

        # Save turn to local multi-turn history (last 6 messages, capped cleanly)
        self.history.append({"role": "user", "content": question[:400]})
        self.history.append({"role": "assistant", "content": answer_text[:400]})
        self.history = self.history[-6:]

        web_results = d.get("web_results") or []
        if web_results:
            print(f"  {teal('Sources (HTTPS only):')}")
            for idx, w in enumerate(web_results, start=1):
                cit = w.get("citation_index", idx)
                label = w.get("safety_label", "HTTPS")
                pub = f" · {w['published_at']}" if w.get("published_at") else ""
                print(f"    {teal(f'[{cit}]')} {bold(w['location'])}  {muted(w.get('source', '') + pub)}  {purple('[' + label + ']')}")
                print(f"        {blue(w['url'])}")
            print()

        citations = d.get("citations") or []
        if citations:
            print(f"  {purple('Document citations:')}")
            for c in citations:
                print(f"    - {teal(c['source'] + ' · ' + c['location'])}  {muted('BM25 ' + str(c['score']))}")
                print(f"      {c['text'][:200]}...")
            print()

        follow_ups = d.get("follow_ups") or []
        if follow_ups:
            print(f"  {muted('Follow-ups:')}")
            for fq in follow_ups[:3]:
                print(f"    {muted('→')} {fq}")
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
        print(f"  {muted('Lab Mode (local nanochat weights — no external API)')}")
        print("  ", end="", flush=True)
        ev_name = ""
        try:
            with httpx.Client(timeout=60.0) as client:
                with client.stream("POST", f"{self.server}/v1/chat/stream", json=payload) as r:
                    if r.status_code >= 400:
                        body = r.read().decode("utf-8", errors="replace")
                        try:
                            detail = json.loads(body).get("detail", body)
                        except Exception:
                            detail = body
                        print(f"\n  {purple('Error:')} {detail}\n")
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
                                print(f"\n\n  {muted(f'{ct} tok · {tps} tok/s')}\n")
                            elif ev_name == "error":
                                print(f"\n  {purple('Error:')} {data.get('message')}\n")
        except httpx.TimeoutException:
            print(f"\n  {purple('Timeout:')} Stream timed out. Check your connection.\n")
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
    elif cmd == "/new":
        sess.history.clear()
        print(f"  {teal('Started new chat.')}\n")
    elif cmd == "/clear":
        os.system("cls" if os.name == "nt" else "clear")
    elif cmd == "/mode":
        if arg in ("assistant", "lab"):
            sess.mode = arg
            print(f"  {teal('Mode:')} {sess.mode}\n")
        else:
            print(f"  {muted('Usage: /mode assistant|lab')}\n")
    elif cmd == "/focus":
        if arg in ("concise", "balanced", "detailed"):
            sess.focus_mode = arg
            print(f"  {teal('Focus:')} {sess.focus_mode}\n")
        else:
            print(f"  {muted('Usage: /focus concise|balanced|detailed')}\n")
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
        valid = {"auto", "workers_ai", "zero_key_local", "openrouter", "gemini", "groq", "deepseek", "qwen", "nvidia"}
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
            print(f"  {teal('Temperature:')} {sess.temperature:.2f}\n")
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
        print(f"\n  {muted('Status:')}    {teal(st.get('status', 'unknown'))}")
        print(f"  {muted('Search:')}    {st.get('search_engine', 'multi_source_free')}")
        print(f"  {muted('Focus:')}     {sess.focus_mode}")
        print(f"  {muted('Lab model:')} {st.get('model_tag') or 'offline on public edge'}")
        print(f"  {muted('Provider:')}  {st.get('assistant_provider', {}).get('label', 'unknown')}")
        print(f"  {muted('Docs:')}      {st.get('indexed_docs', 0)}\n")
    else:
        print(f"  {purple('Unknown command:')} {cmd}  {muted('(type /help)')}\n")
    return True


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="shipment",
        description="Shipment AI interactive terminal client (Assistant Mode + Glass Box Lab).",
    )
    parser.add_argument("--version", action="version", version=f"shipment {CLI_VERSION}")
    parser.add_argument("prompt", nargs="*", help="One-shot prompt (omit to start interactive REPL)")
    parser.add_argument("--server", default=DEFAULT_SERVER, help="Shipment AI API URL")
    parser.add_argument("--lab", action="store_true", help="Use Glass Box Lab (local nanochat weights)")
    parser.add_argument("--probs", action="store_true", help="Show inline token probabilities in Lab Mode")
    parser.add_argument("--search", dest="search_q", help="Run HTTPS web search")
    parser.add_argument("--solve", dest="solve_expr", help="Verify math/physics/chemistry")
    parser.add_argument("--focus", choices=["concise", "balanced", "detailed"], default="balanced", help="Reply length")
    parser.add_argument("--provider", default="auto", help="Provider name for Assistant Mode")
    parser.add_argument("--model", default=None, help="Model ID override")
    parser.add_argument("--temp", type=float, default=0.35, help="Sampling temperature (0.0-2.0)")
    args = parser.parse_args(argv)

    sess = Session(server=args.server, mode="lab" if args.lab else "assistant", focus_mode=args.focus)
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
    search_engine = ""
    try:
        st = sess.status()
        prov_label = st.get("assistant_provider", {}).get("label", "unknown")
        search_engine = st.get("search_engine", "")
    except Exception:
        prov_label = "server offline — check connection or pass --server URL"
    print_banner(sess.server, sess.mode, prov_label, search_engine)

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
