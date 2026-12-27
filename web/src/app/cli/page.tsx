"use client";

import { useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";

const LIVE_ORIGIN = "https://shipment-ai.glassbox-lab-ai.workers.dev";

const INSTALL_COMMANDS = [
  {
    os: "Windows (PowerShell)",
    cmd: `irm "${LIVE_ORIGIN}/install/install.ps1" | iex`,
    scriptHref: "/install/install.ps1",
    uninstall: "Remove-Item -Recurse -Force $HOME\\.shipment-ai",
  },
  {
    os: "macOS (Terminal)",
    cmd: `curl -fsSL "${LIVE_ORIGIN}/install/install.sh" | bash`,
    scriptHref: "/install/install.sh",
    uninstall: "rm -rf ~/.shipment-ai ~/.local/bin/shipment",
  },
  {
    os: "Linux (bash)",
    cmd: `curl -fsSL "${LIVE_ORIGIN}/install/install.sh" | bash`,
    scriptHref: "/install/install.sh",
    uninstall: "rm -rf ~/.shipment-ai ~/.local/bin/shipment",
  },
];

const SLASH_COMMANDS = [
  ["/new", "Start a fresh chat (clears conversation history)"],
  ["/focus concise|balanced|detailed", "Switch reply length and detail"],
  ["/search <query>", "HTTPS web search (Tavily or free multi-source fallback)"],
  ["/solve <expr>", "Exact math, quadratic roots, and molar mass (full SymPy on local backend)"],
  ["/file <path>", "Upload and index a local file (up to 100 MB on self-hosted backend)"],
  ["/url <https://...>", "Fetch and index a public URL (SSRF-protected on self-hosted backend)"],
  ["/mode assistant|lab", "Switch between Assistant Mode and Glass Box Lab"],
  ["/provider <name>", "auto, workers_ai, openrouter, gemini, groq, deepseek, qwen, nvidia, or zero_key_local"],
  ["/model <id>", "Override model ID (free or paid)"],
  ["/temp <0.0-2.0>", "Adjust sampling temperature"],
  ["/probs on|off", "Show inline token probabilities in Lab Mode"],
  ["/key", "Enter session API key (hidden prompt, RAM only)"],
  ["/status", "Check server health and active provider"],
  ["/quit", "Exit cleanly"],
];

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <button
      type="button"
      onClick={onCopy}
      className="press-btn font-mono-data text-[11px] underline underline-offset-2 shrink-0 cursor-pointer"
      style={{ color: "var(--action-text)" }}
    >
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

export default function CliPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader active="cli" />
      <main className="page-settle flex-1 mx-auto w-full max-w-4xl px-4 py-10 space-y-12">
        <header className="space-y-2 border-b pb-6" style={{ borderColor: "var(--rule-strong)" }}>
          <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
            Terminal client · Python 3.9+
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight" style={{ color: "var(--fg)" }}>
            Shipment AI CLI
          </h1>
          <p className="text-sm leading-relaxed max-w-2xl" style={{ color: "var(--fg-muted)" }}>
            Use Shipment AI directly from your terminal. Pure Python plus{" "}
            <span className="font-mono-data text-xs">httpx</span>, installed strictly in user space
            with no admin rights, no sudo, and no telemetry. Inspect every script before running it.
          </p>
        </header>

        {/* One-line installers */}
        <section className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
              One-line install
            </h2>
            <a
              href="/install/shipment_cli.py"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono-data text-[11px] underline underline-offset-2"
              style={{ color: "var(--action-text)" }}
            >
              Inspect shipment_cli.py
            </a>
          </div>
          <div className="border-t" style={{ borderColor: "var(--rule)" }}>
            {INSTALL_COMMANDS.map((item) => (
              <div
                key={item.os}
                className="border-b py-4 space-y-2"
                style={{ borderColor: "var(--rule)" }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
                    {item.os}
                  </span>
                  <div className="flex items-center gap-4">
                    <a
                      href={item.scriptHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-mono-data text-[11px] underline underline-offset-2"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      View script
                    </a>
                    <CopyButton text={item.cmd} />
                  </div>
                </div>
                <pre
                  className="font-mono-data text-xs overflow-x-auto p-3 border rounded-sm"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
                >
                  {item.cmd}
                </pre>
                <p className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  Uninstall: {item.uninstall}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Quick examples */}
        <section className="space-y-3">
          <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
            Quick usage
          </h2>
          <pre
            className="font-mono-data text-xs leading-6 overflow-x-auto p-4 border rounded-sm"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
          >{`shipment                                          # interactive multi-turn REPL
shipment --version                                # verify installed CLI version
shipment "latest AI news 2026"                    # Tavily / HTTPS web search + citations
shipment --focus concise "explain transformers"   # reply length: concise | balanced | detailed
shipment --solve "molar mass Ca(OH)2"             # exact chemistry molar mass
shipment --solve "x^2 - 5x + 6 = 0"               # quadratic solver
shipment --search "best Elden Ring builds"        # HTTPS web search
shipment --server http://127.0.0.1:8000 --lab     # connect to local nanochat Lab`}</pre>
        </section>

        {/* Slash command index */}
        <section className="space-y-3">
          <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
            Slash commands
          </h2>
          <table className="w-full text-left text-xs border-collapse">
            <tbody>
              {SLASH_COMMANDS.map(([cmd, desc]) => (
                <tr key={cmd} className="border-b" style={{ borderColor: "var(--rule)" }}>
                  <td className="py-2.5 pr-4 font-mono-data whitespace-nowrap" style={{ color: "var(--data-teal-text)" }}>
                    {cmd}
                  </td>
                  <td className="py-2.5" style={{ color: "var(--fg-muted)" }}>
                    {desc}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="space-y-2 border-t pt-6" style={{ borderColor: "var(--rule)" }}>
          <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
            Privacy &amp; safety
          </h2>
          <p className="text-sm leading-relaxed" style={{ color: "var(--fg-muted)" }}>
            The API hides host GPU model names and local filesystem paths by default. The CLI stores no
            telemetry, never asks for admin/sudo permissions, prints SHA-256 checksums on download, and
            keeps session API keys in memory only.
          </p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
