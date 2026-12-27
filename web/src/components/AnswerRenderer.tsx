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
      className="border rounded-xl my-2.5 overflow-hidden"
      style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
    >
      <div
        className="flex items-center justify-between px-3.5 py-2 border-b font-mono-data text-[11px]"
        style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)", color: "var(--fg-muted)" }}
      >
        <span>{language || "code"}</span>
        <button
          type="button"
          onClick={onCopy}
          className="press-btn inline-flex items-center gap-1.5 cursor-pointer"
          style={{ color: copied ? "var(--data-teal-text)" : "var(--action-text)" }}
        >
          {copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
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
            onClick={(e) => {
              e.stopPropagation();
              opts.onSelectCitation?.(n);
            }}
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
          className="font-mono-data text-[0.86em] px-1.5 py-0.5 border rounded-md"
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

type Block =
  | { type: "heading"; text: string; tone: "teal" | "purple" }
  | { type: "bullets"; items: string[] }
  | { type: "numbered"; items: string[] }
  | { type: "paragraph"; text: string };

const ATX_RE = /^#{1,4}\s+(.+)$/;
const BULLET_RE = /^[-•*]\s+(.+)$/;
const NUMBERED_RE = /^\d+\.\s+(.+)$/;

function isShortColonLabel(line: string): boolean {
  // Only short standalone labels (<= 44 chars, <= 6 words, no sentence period)
  if (!line.endsWith(":")) return false;
  if (line.length > 44) return false;
  if (/[.!?]\s/.test(line)) return false;
  return line.trim().split(/\s+/).length <= 6;
}

/**
 * Line-by-line block parser (handles LLM output even with zero blank lines between headings & lists).
 */
function parseBlocks(segment: string): Block[] {
  const rawLines = segment.split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < rawLines.length) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    const atx = ATX_RE.exec(trimmed);
    if (atx) {
      blocks.push({ type: "heading", text: atx[1].replace(/:$/, "").trim(), tone: "teal" });
      i++;
      continue;
    }

    if (BULLET_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < rawLines.length) {
        const m = BULLET_RE.exec(rawLines[i].trim());
        if (!m) break;
        items.push(m[1].trim());
        i++;
      }
      blocks.push({ type: "bullets", items });
      continue;
    }

    if (NUMBERED_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < rawLines.length) {
        const m = NUMBERED_RE.exec(rawLines[i].trim());
        if (!m) break;
        items.push(m[1].trim());
        i++;
      }
      blocks.push({ type: "numbered", items });
      continue;
    }

    // Check short colon label only when followed by a list or blank line
    const nextTrimmed = i + 1 < rawLines.length ? rawLines[i + 1].trim() : "";
    if (
      isShortColonLabel(trimmed) &&
      (!nextTrimmed || BULLET_RE.test(nextTrimmed) || NUMBERED_RE.test(nextTrimmed))
    ) {
      blocks.push({
        type: "heading",
        text: trimmed.replace(/:$/, "").trim(),
        tone: NUMBERED_RE.test(nextTrimmed) ? "purple" : "teal",
      });
      i++;
      continue;
    }

    // Collect contiguous prose lines into one paragraph
    const paraLines: string[] = [];
    while (i < rawLines.length) {
      const cur = rawLines[i].trim();
      if (!cur || ATX_RE.test(cur) || BULLET_RE.test(cur) || NUMBERED_RE.test(cur)) break;
      paraLines.push(cur);
      i++;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: "paragraph", text: paraLines.join(" ") });
    }
  }

  return blocks;
}

function renderProseSegment(segment: string, opts: InlineOpts, keyPrefix: string) {
  const blocks = parseBlocks(segment);
  return blocks.map((block, bi) => {
    if (block.type === "heading") {
      return (
        <h3
          key={`${keyPrefix}-${bi}`}
          className="font-mono-data text-[10.5px] font-semibold uppercase tracking-[0.14em] pt-2.5"
          style={{ color: block.tone === "purple" ? "var(--data-purple-text)" : "var(--data-teal-text)" }}
        >
          {renderInline(block.text, opts)}
        </h3>
      );
    }

    if (block.type === "bullets") {
      return (
        <ul key={`${keyPrefix}-${bi}`} className="space-y-2 text-[15px] leading-[1.7]" style={{ color: "var(--fg)" }}>
          {block.items.map((item, ii) => (
            <li key={ii} className="flex items-start gap-2.5">
              <span
                aria-hidden="true"
                className="inline-block w-1.5 h-1.5 rounded-full mt-[0.65em] shrink-0"
                style={{ backgroundColor: "var(--data-teal-bar)" }}
              />
              <span className="min-w-0 flex-1">{renderInline(item, opts)}</span>
            </li>
          ))}
        </ul>
      );
    }

    if (block.type === "numbered") {
      return (
        <ol key={`${keyPrefix}-${bi}`} className="space-y-2 text-[15px] leading-[1.7]" style={{ color: "var(--fg)" }}>
          {block.items.map((item, ii) => (
            <li key={ii} className="flex items-start gap-2.5">
              <span
                className="font-mono-data text-[11px] mt-[0.18em] shrink-0 w-5"
                style={{ color: "var(--data-purple-text)" }}
              >
                {String(ii + 1).padStart(2, "0")}
              </span>
              <span className="min-w-0 flex-1">{renderInline(item, opts)}</span>
            </li>
          ))}
        </ol>
      );
    }

    return (
      <p key={`${keyPrefix}-${bi}`} className="text-[15.5px] leading-[1.72] break-words" style={{ color: "var(--fg)" }}>
        {renderInline(block.text, opts)}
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
    <div className="space-y-3.5">
      {segments.map((seg, idx) => {
        const fence = /^```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```$/.exec(seg);
        if (fence) {
          return <CodeBlock key={`c-${idx}`} language={fence[1]} code={fence[2].replace(/\n$/, "")} />;
        }
        if (!seg.trim()) return null;
        return (
          <div key={`p-${idx}`} className="space-y-2.5">
            {renderProseSegment(seg, opts, `p-${idx}`)}
          </div>
        );
      })}
    </div>
  );
}
