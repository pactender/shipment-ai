"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { IconArrowUp, IconCheck, IconCopy, IconGlobe, IconTerminal } from "./Icons";
import { SeasonalTrim } from "./SeasonalTrim";

export function HomeQuickAsk() {
  const router = useRouter();
  const [q, setQ] = useState("");

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = q.trim();
    if (!trimmed) return;
    router.push(`/assistant?q=${encodeURIComponent(trimmed)}`);
  }

  return (
    <div className="w-full">
      <SeasonalTrim />
      <form
        onSubmit={onSubmit}
        className="composer-card flex items-center gap-2.5 px-3.5 py-2.5 w-full border-2 manga-shadow"
        style={{ borderColor: "var(--ink-frame)" }}
      >
        <span className="shrink-0 pl-0.5" style={{ color: "var(--data-teal-text)" }}>
          <IconGlobe size={16} />
        </span>
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask anything right here..."
          aria-label="Ask Shipment AI"
          maxLength={400}
          className="flex-1 min-w-0 bg-transparent text-[14.5px] focus:outline-none py-1"
          style={{ color: "var(--fg)" }}
        />
        <button
          type="submit"
          disabled={!q.trim()}
          aria-label="Open answer in Assistant"
          className="manga-btn inline-flex items-center justify-center w-9 h-9 rounded-xl cursor-pointer shrink-0"
          style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
        >
          <IconArrowUp size={16} />
        </button>
      </form>
    </div>
  );
}

const INSTALL_CMDS = {
  ps: { label: "Windows", cmd: "irm https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.ps1 | iex" },
  sh: { label: "macOS / Linux", cmd: "curl -fsSL https://shipment-ai.glassbox-lab-ai.workers.dev/install/install.sh | bash" },
} as const;

export function HomeCliSnippet() {
  const [os, setOs] = useState<"ps" | "sh">("ps");
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(INSTALL_CMDS[os].cmd);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div
      className="rounded-2xl border p-5 sm:p-6 flex flex-col justify-between gap-4 h-full"
      style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <IconTerminal size={16} />
          <h2 className="text-base font-semibold" style={{ color: "var(--fg)" }}>
            Terminal CLI
          </h2>
        </div>
        <div
          className="inline-flex items-center p-0.5 rounded-full border text-[11.5px] font-medium"
          style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
        >
          {(["ps", "sh"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setOs(k)}
              className="px-2.5 py-1 rounded-full cursor-pointer transition-colors"
              style={{
                backgroundColor: os === k ? "var(--surface-active)" : "transparent",
                color: os === k ? "var(--fg)" : "var(--fg-muted)",
              }}
            >
              {INSTALL_CMDS[k].label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 font-mono-data text-xs overflow-x-auto"
        style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
      >
        <code className="truncate">{INSTALL_CMDS[os].cmd}</code>
        <button
          type="button"
          onClick={onCopy}
          aria-label="Copy install command"
          className="press-btn inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          style={{ color: copied ? "var(--data-teal-text)" : "var(--action-text)" }}
        >
          {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  );
}
