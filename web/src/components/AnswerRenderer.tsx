"use client";

import { useState } from "react";
import { IconCheck, IconCopy } from "./Icons";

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
      className="border my-2 overflow-hidden"
      style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
    >
      <div
        className="flex items-center justify-between px-3 py-1.5 border-b font-mono-data text-[10px] uppercase tracking-wider"
        style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)", color: "var(--fg-muted)" }}
      >
        <span>{language || "snippet"}</span>
        <button
          type="button"
          onClick={onCopy}
          className="press-btn inline-flex items-center gap-1.5 cursor-pointer"
          style={{ color: copied ? "var(--data-teal-text)" : "var(--action-text)" }}
        >
          {copied ? <IconCheck size={11} /> : <IconCopy size={11} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="p-4 overflow-x-auto font-mono-data text-[12.5px] leading-[1.65]" style={{ color: "var(--fg)" }}>
        <code>{code}</code>
      </pre>
    </div>
  );
}

interface InlineOpts {
  sources: SourceItem[];
  activeCitation?: number | null;
  onSelectCitation?: (index: number) => void;
}

/**
 * Pure React inline tokenizer (zero dangerouslySetInnerHTML).
 * Wires [1] citation badges to the live right-hand Evidence Rail for instant cross-highlighting.
 */
function renderInline(text: string, opts: InlineOpts) {
  const parts = text.split(/(\[\d+\]|`[^`]+`|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    const cit = /^\[(\d+)\]$/.exec(part);
    if (cit) {
      const n = parseInt(cit[1], 10);
      const src = opts.sources.find((s, i) => (s.citation_index ?? i + 1) === n);
      if (!src) return null;
      if (opts.onSelectCitation) {
        return (
          <button
            key={idx}
            type="button"
            data-active={opts.activeCitation === n}
            onClick={() => opts.onSelectCitation?.(n)}
            onMouseEnter={() => opts.onSelectCitation?.(n)}
            title={`Inspect source [${n}]: ${src.location} (${src.source})`}
            className="cite-chip"
          >
            {n}
          </button>
        );
      }
      return (
        <a
          key={idx}
          href={src.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          title={`${src.location} — ${src.source}`}
          className="cite-chip"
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
          className="font-mono-data text-[0.86em] px-1 py-0.5 border"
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

function renderProseSegment(segment: string, opts: InlineOpts, keyPrefix: string) {
  const blocks = segment.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((block, bi) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const isBullet = (l: string) => /^[-•*]\s+/.test(l);
    const isNumbered = (l: string) => /^\d+\.\s+/.test(l);

    if (
      lines.filter(isBullet).length >= 1 &&
      (lines.every(isBullet) || (lines.length >= 2 && lines.slice(1).every(isBullet)))
    ) {
      const heading = !isBullet(lines[0]) ? lines[0].replace(/^#+\s*/, "").replace(/:$/, "") : null;
      const items = heading ? lines.slice(1) : lines;
      return (
        <div key={`${keyPrefix}-${bi}`} className="space-y-2">
          {heading ? (
            <h4 className="font-mono-data text-[10px] uppercase tracking-[0.14em] pt-1" style={{ color: "var(--data-teal-text)" }}>
              {renderInline(heading, opts)}
            </h4>
          ) : null}
          <ul className="space-y-2 text-[15px] leading-[1.72]" style={{ color: "var(--fg)" }}>
            {items.map((item, ii) => (
              <li key={ii} className="flex items-start gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-block w-1.5 h-[1.5px] mt-[0.78em] shrink-0"
                  style={{ backgroundColor: "var(--data-teal-bar)" }}
                />
                <span className="min-w-0 flex-1">{renderInline(item.replace(/^[-•*]\s+/, ""), opts)}</span>
              </li>
            ))}
          </ul>
        </div>
      );
    }

    if (lines.filter(isNumbered).length >= 2) {
      const heading = !isNumbered(lines[0]) ? lines[0].replace(/^#+\s*/, "").replace(/:$/, "") : null;
      const items = heading ? lines.slice(1) : lines;
      return (
        <div key={`${keyPrefix}-${bi}`} className="space-y-2">
          {heading ? (
            <h4 className="font-mono-data text-[10px] uppercase tracking-[0.14em] pt-1" style={{ color: "var(--data-purple-text)" }}>
              {renderInline(heading, opts)}
            </h4>
          ) : null}
          <ol className="space-y-2 text-[15px] leading-[1.72]" style={{ color: "var(--fg)" }}>
            {items.map((item, ii) => (
              <li key={ii} className="flex items-start gap-2.5">
                <span
                  className="font-mono-data text-[11px] mt-[0.18em] shrink-0 w-5"
                  style={{ color: "var(--data-purple-text)" }}
                >
                  {String(ii + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">{renderInline(item.replace(/^\d+\.\s+/, ""), opts)}</span>
              </li>
            ))}
          </ol>
        </div>
      );
    }

    if (lines.length === 1 && lines[0].length <= 68 && (lines[0].startsWith("#") || lines[0].endsWith(":"))) {
      return (
        <h4
          key={`${keyPrefix}-${bi}`}
          className="font-mono-data text-[10px] uppercase tracking-[0.14em] pt-2"
          style={{ color: "var(--data-teal-text)" }}
        >
          {renderInline(lines[0].replace(/^#+\s*/, "").replace(/:$/, ""), opts)}
        </h4>
      );
    }

    return (
      <p key={`${keyPrefix}-${bi}`} className="text-[15.5px] leading-[1.74] break-words whitespace-pre-line" style={{ color: "var(--fg)" }}>
        {renderInline(block, opts)}
      </p>
    );
  });
}

export function AnswerRenderer({
  answer,
  sources,
  activeCitation,
  onSelectCitation,
}: {
  answer: string;
  sources: SourceItem[];
  activeCitation?: number | null;
  onSelectCitation?: (index: number) => void;
}) {
  const segments = answer.split(/(```[a-zA-Z0-9_+-]*\n[\s\S]*?```)/g);
  const opts: InlineOpts = { sources, activeCitation, onSelectCitation };
  return (
    <div className="space-y-4">
      {segments.map((seg, idx) => {
        const fence = /^```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```$/.exec(seg);
        if (fence) {
          return <CodeBlock key={`c-${idx}`} language={fence[1]} code={fence[2].replace(/\n$/, "")} />;
        }
        if (!seg.trim()) return null;
        return (
          <div key={`p-${idx}`} className="space-y-3.5">
            {renderProseSegment(seg, opts, `p-${idx}`)}
          </div>
        );
      })}
    </div>
  );
}
