"use client";

import { useState } from "react";

export interface SourceItem {
  citation_index?: number;
  source: string;
  location: string;
  url: string;
  text: string;
  safety_tier?: "official" | "gaming" | "reference" | "https_verified";
  safety_label?: string;
  category?: "recent" | "reference";
  published_at?: string;
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div
      className="border rounded-sm overflow-hidden my-1"
      style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
    >
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b font-mono-data text-[10px]"
        style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-subtle)", color: "var(--fg-muted)" }}
      >
        <span>{language || "code"}</span>
        <button
          type="button"
          onClick={onCopy}
          className="press-btn cursor-pointer underline underline-offset-2"
          style={{ color: "var(--action-text)" }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="p-3.5 overflow-x-auto font-mono-data text-xs leading-6" style={{ color: "var(--fg)" }}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

/**
 * Pure React inline tokenizer (zero dangerouslySetInnerHTML).
 * Renders [1] citations as clickable badges, `code` as mono chips, and **bold** cleanly.
 */
function renderInline(text: string, sources: SourceItem[]) {
  const parts = text.split(/(\[\d+\]|`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    const cit = /^\[(\d+)\]$/.exec(part);
    if (cit) {
      const n = parseInt(cit[1], 10);
      const src = sources.find((s, i) => (s.citation_index ?? i + 1) === n);
      if (!src) return null;
      return (
        <a
          key={idx}
          href={src.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          title={`${src.location} — ${src.source}`}
          className="inline-flex items-center justify-center align-baseline font-mono-data text-[10px] font-semibold px-1.5 py-0 mx-0.5 border rounded-sm hover:opacity-80 transition-opacity"
          style={{
            borderColor: "var(--rule)",
            color: "var(--action-text)",
            backgroundColor: "var(--surface-subtle)",
          }}
        >
          {n}
        </a>
      );
    }
    const inlineCode = /^`([^`]+)`$/.exec(part);
    if (inlineCode) {
      return (
        <code
          key={idx}
          className="font-mono-data text-[0.86em] px-1.5 py-0.5 border rounded-sm"
          style={{
            borderColor: "var(--rule)",
            backgroundColor: "var(--surface-subtle)",
            color: "var(--fg)",
          }}
        >
          {inlineCode[1]}
        </code>
      );
    }
    const bold = /^\*\*([^*]+)\*\*$/.exec(part);
    if (bold) {
      return (
        <strong key={idx} className="font-semibold" style={{ color: "var(--fg)" }}>
          {bold[1]}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderProseSegment(segment: string, sources: SourceItem[], keyPrefix: string) {
  const blocks = segment.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((block, bi) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const isBullet = (l: string) => /^[-•*]\s+/.test(l);
    const isNumbered = (l: string) => /^\d+\.\s+/.test(l);

    if (lines.filter(isBullet).length >= 1 && (lines.every(isBullet) || (lines.length >= 2 && lines.slice(1).every(isBullet)))) {
      const heading = !isBullet(lines[0]) ? lines[0].replace(/^#+\s*/, "").replace(/:$/, "") : null;
      const items = heading ? lines.slice(1) : lines;
      return (
        <div key={`${keyPrefix}-${bi}`} className="space-y-1.5">
          {heading ? (
            <h4 className="font-mono-data text-[11px] uppercase tracking-wider pt-1" style={{ color: "var(--data-teal-text)" }}>
              {renderInline(heading, sources)}
            </h4>
          ) : null}
          <ul className="space-y-1.5 pl-4 list-disc text-[15px] leading-[1.7]" style={{ color: "var(--fg)" }}>
            {items.map((item, ii) => (
              <li key={ii}>{renderInline(item.replace(/^[-•*]\s+/, ""), sources)}</li>
            ))}
          </ul>
        </div>
      );
    }

    if (lines.filter(isNumbered).length >= 2) {
      const heading = !isNumbered(lines[0]) ? lines[0].replace(/^#+\s*/, "").replace(/:$/, "") : null;
      const items = heading ? lines.slice(1) : lines;
      return (
        <div key={`${keyPrefix}-${bi}`} className="space-y-1.5">
          {heading ? (
            <h4 className="font-mono-data text-[11px] uppercase tracking-wider pt-1" style={{ color: "var(--data-purple-text)" }}>
              {renderInline(heading, sources)}
            </h4>
          ) : null}
          <ol className="space-y-1.5 pl-5 list-decimal text-[15px] leading-[1.7]" style={{ color: "var(--fg)" }}>
            {items.map((item, ii) => (
              <li key={ii}>{renderInline(item.replace(/^\d+\.\s+/, ""), sources)}</li>
            ))}
          </ol>
        </div>
      );
    }

    if (lines.length === 1 && lines[0].length <= 68 && (lines[0].startsWith("#") || lines[0].endsWith(":"))) {
      return (
        <h4
          key={`${keyPrefix}-${bi}`}
          className="font-mono-data text-[11px] uppercase tracking-wider pt-2"
          style={{ color: "var(--data-teal-text)" }}
        >
          {renderInline(lines[0].replace(/^#+\s*/, "").replace(/:$/, ""), sources)}
        </h4>
      );
    }

    return (
      <p key={`${keyPrefix}-${bi}`} className="text-[15px] leading-[1.72] break-words whitespace-pre-line" style={{ color: "var(--fg)" }}>
        {renderInline(block, sources)}
      </p>
    );
  });
}

export function AnswerRenderer({ answer, sources }: { answer: string; sources: SourceItem[] }) {
  // Split cleanly on fenced code blocks so code never runs through inline prose tokenizer
  const segments = answer.split(/(```[a-zA-Z0-9_+-]*\n[\s\S]*?```)/g);
  return (
    <div className="space-y-3.5">
      {segments.map((seg, idx) => {
        const fence = /^```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```$/.exec(seg);
        if (fence) {
          return <CodeBlock key={`c-${idx}`} language={fence[1]} code={fence[2].replace(/\n$/, "")} />;
        }
        if (!seg.trim()) return null;
        return <div key={`p-${idx}`} className="space-y-3">{renderProseSegment(seg, sources, `p-${idx}`)}</div>;
      })}
    </div>
  );
}
