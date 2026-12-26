"use client";

import { formatTokenLabel, previewTempRescale } from "@/lib/api";
import type { CandidateToken, StreamToken } from "@/lib/types";

interface TokenInspectorProps {
  token: StreamToken | null;
  temperature: number;
  disabled: boolean;
  onBranch: (sourceToken: StreamToken, candidate: CandidateToken) => void;
}

export function TokenInspector({ token, temperature, disabled, onBranch }: TokenInspectorProps) {
  if (!token) {
    return (
      <aside className="space-y-2">
        <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
          Token inspector
        </h2>
        <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
          Select any token in the output to inspect its top 5 candidates, entropy, and branch from an
          alternative token.
        </p>
      </aside>
    );
  }

  const previewProbs = previewTempRescale(token.top5, temperature);
  const entropyPct = Math.min(100, (token.entropy / 15) * 100);

  return (
    <aside
      key={`${token.index}-${token.token_id}`}
      className="panel-reveal space-y-5"
      aria-live="polite"
    >
      <div className="flex items-baseline justify-between gap-2 border-b pb-3" style={{ borderColor: "var(--rule)" }}>
        <div>
          <h2 className="text-sm font-semibold" style={{ color: "var(--fg)" }}>
            Token #{token.index + 1}
          </h2>
          <p className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
            id {token.token_id} · logp {token.logprob.toFixed(3)}
          </p>
        </div>
        <span className="font-mono-data text-xs font-medium" style={{ color: "var(--data-teal-text)" }}>
          {formatTokenLabel(token.text)}
        </span>
      </div>

      {/* Entropy meter */}
      <div className="space-y-1.5">
        <div className="flex justify-between font-mono-data text-[11px]">
          <span style={{ color: "var(--fg-muted)" }}>Entropy</span>
          <span style={{ color: "var(--data-purple-text)" }}>{token.entropy.toFixed(2)} / 15.0 bits</span>
        </div>
        <div className="h-1 w-full overflow-hidden" style={{ backgroundColor: "var(--rule)" }}>
          <div
            className="h-full transition-transform duration-200 origin-left"
            style={{
              backgroundColor: "var(--data-purple-bar)",
              transform: `scaleX(${Math.max(0.02, entropyPct / 100)})`,
            }}
          />
        </div>
      </div>

      {/* Top-5 list — flat ruled rows */}
      <div className="space-y-2">
        <div className="flex items-center justify-between font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
          <span>Top 5 candidates</span>
          <span>T={temperature.toFixed(1)}</span>
        </div>

        <ul>
          {token.top5.map((cand, i) => {
            const isChosen = cand.token_id === token.token_id;
            const previewPct = (previewProbs[i] ?? 0) * 100;
            const rawPct = cand.raw_prob * 100;
            return (
              <li
                key={cand.token_id}
                className="border-b py-2.5 space-y-1.5"
                style={{ borderColor: "var(--rule)" }}
              >
                <div className="flex items-baseline justify-between gap-2 font-mono-data text-xs">
                  <span className="truncate font-medium" style={{ color: "var(--fg)" }}>
                    {formatTokenLabel(cand.text)}
                    {isChosen ? (
                      <span className="ml-1.5 text-[10px] font-normal" style={{ color: "var(--data-teal-text)" }}>
                        picked
                      </span>
                    ) : null}
                  </span>
                  <span className="shrink-0" style={{ color: "var(--data-teal-text)" }}>
                    {rawPct.toFixed(1)}%
                  </span>
                </div>

                <div className="h-1 w-full overflow-hidden" style={{ backgroundColor: "var(--surface-subtle)" }}>
                  <div
                    className="h-full origin-left transition-transform duration-200"
                    style={{
                      backgroundColor: isChosen ? "var(--data-teal-bar)" : "var(--data-purple-bar)",
                      transform: `scaleX(${Math.max(0.01, cand.raw_prob)})`,
                    }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[10px]" style={{ color: "var(--fg-muted)" }}>
                    share at T={temperature.toFixed(1)}: {previewPct.toFixed(1)}%
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onBranch(token, cand)}
                    className="press-btn text-[11px] font-medium underline underline-offset-2 cursor-pointer"
                    style={{ color: "var(--action-text)" }}
                  >
                    {isChosen ? "Replay" : "Branch"}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="text-[11px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
        Branching reuses exact token IDs up to #{token.index} with zero re-tokenization.
      </p>
    </aside>
  );
}
