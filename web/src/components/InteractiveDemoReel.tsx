"use client";

import { useEffect, useState } from "react";

const SCENES = [
  { id: 0, label: "Token probabilities", durationMs: 4200 },
  { id: 1, label: "Reply branching", durationMs: 4200 },
  { id: 2, label: "Math & chemistry", durationMs: 4000 },
  { id: 3, label: "News & references", durationMs: 4200 },
];

const DEMO_TOKENS = [
  { text: "Entropy", p: 0.62, alt: "Surprise", altP: 0.21 },
  { text: " measures", p: 0.81, alt: " tracks", altP: 0.11 },
  { text: " how", p: 0.74, alt: " the", altP: 0.16 },
  { text: " spread", p: 0.41, alt: " uncertain", altP: 0.34 },
  { text: " out", p: 0.89, alt: " apart", altP: 0.06 },
  { text: " probabilities", p: 0.68, alt: " choices", altP: 0.19 },
  { text: " are.", p: 0.93, alt: " look.", altP: 0.04 },
];

export function InteractiveDemoReel() {
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [stepTick, setStepTick] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mq.matches) {
      setPlaying(false);
    }
  }, []);

  useEffect(() => {
    if (!playing) return;
    const t = window.setInterval(() => {
      setStepTick((k) => k + 1);
    }, 450);
    return () => window.clearInterval(t);
  }, [playing]);

  useEffect(() => {
    if (!playing) return;
    const dur = SCENES[scene].durationMs;
    const timer = window.setTimeout(() => {
      setScene((s) => (s + 1) % SCENES.length);
      setStepTick(0);
    }, dur);
    return () => window.clearTimeout(timer);
  }, [scene, playing]);

  const visibleCount = playing ? Math.min(DEMO_TOKENS.length, stepTick + 1) : DEMO_TOKENS.length;
  const branched = playing ? stepTick >= 3 : true;

  return (
    <div
      className="border-t border-b py-6 space-y-5"
      style={{ borderColor: "var(--rule-strong)" }}
      aria-label="Interactive product walkthrough"
    >
      {/* Controls bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 sm:gap-5" role="tablist" aria-label="Walkthrough scenes">
          {SCENES.map((s) => {
            const active = s.id === scene;
            return (
              <button
                key={s.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  setScene(s.id);
                  setStepTick(0);
                }}
                className={`nav-link font-mono-data text-[11px] sm:text-xs cursor-pointer ${
                  active ? "nav-link-active font-semibold" : ""
                }`}
                style={{ color: active ? "var(--fg)" : "var(--fg-muted)" }}
              >
                {s.label}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="press-btn font-mono-data text-[11px] px-2.5 py-1 border cursor-pointer"
          style={{ borderColor: "var(--rule)", color: "var(--action-text)", backgroundColor: "transparent" }}
        >
          {playing ? "Pause" : "Play"}
        </button>
      </div>

      {/* Stage */}
      <div
        className="min-h-[210px] border p-5 sm:p-6 flex flex-col justify-between gap-5"
        style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
      >
        {scene === 0 ? (
          <div key="scene-0" className="panel-reveal space-y-4">
            <div className="flex flex-wrap justify-between gap-2 font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
              <span>Explain entropy in one sentence</span>
              <span style={{ color: "var(--data-teal-text)" }}>Live example</span>
            </div>
            <p className="font-mono-data text-base sm:text-lg leading-relaxed" style={{ color: "var(--fg)" }}>
              {DEMO_TOKENS.slice(0, visibleCount).map((tok, i) => (
                <span
                  key={tok.text}
                  className="token-ink inline border-b-[1.5px]"
                  style={{
                    borderBottomColor:
                      tok.p < 0.5 ? "var(--data-purple-bar)" : tok.p < 0.78 ? "var(--data-teal-bar)" : "transparent",
                    animationDelay: `${i * 40}ms`,
                  }}
                >
                  {tok.text}
                </span>
              ))}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 font-mono-data text-[11px]">
              {[
                { label: "spread", pct: 41, color: "var(--data-teal-bar)" },
                { label: "uncertain", pct: 34, color: "var(--data-purple-bar)" },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between">
                    <span style={{ color: "var(--fg)" }}>{bar.label}</span>
                    <span style={{ color: "var(--fg-muted)" }}>{bar.pct}%</span>
                  </div>
                  <div className="h-1.5 w-full" style={{ backgroundColor: "var(--surface-subtle)" }}>
                    <div
                      className="h-full origin-left transition-transform duration-300"
                      style={{
                        backgroundColor: bar.color,
                        transform: `scaleX(${visibleCount >= 4 ? bar.pct / 100 : 0.08})`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {scene === 1 ? (
          <div key="scene-1" className="panel-reveal space-y-4">
            <div className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
              Lab · Exact token-ID branch at token #4
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 font-mono-data text-sm">
              <div className="border-l-2 pl-3.5 space-y-1" style={{ borderColor: "var(--data-teal-bar)" }}>
                <span className="text-[10px] uppercase tracking-wider" style={{ color: "var(--data-teal-text)" }}>
                  Main (41%)
                </span>
                <p style={{ color: "var(--fg)" }}>
                  Entropy measures how <strong style={{ color: "var(--data-teal-text)" }}>spread</strong> out probabilities are.
                </p>
              </div>
              <div
                className="border-l-2 pl-3.5 space-y-1 transition-opacity duration-300"
                style={{
                  borderColor: "var(--data-purple-bar)",
                  opacity: branched ? 1 : 0.25,
                }}
              >
                <span className="text-[10px] uppercase tracking-wider" style={{ color: "var(--data-purple-text)" }}>
                  Branch 1 (34%)
                </span>
                <p style={{ color: "var(--fg)" }}>
                  Entropy measures how <strong style={{ color: "var(--data-purple-text)" }}>uncertain</strong> the next token is.
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {scene === 2 ? (
          <div key="scene-2" className="panel-reveal space-y-4">
            <div className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
              Assistant · Verified math, derivatives, and molar mass
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 font-mono-data">
              <div className="border-l-2 pl-3.5 space-y-1" style={{ borderColor: "var(--data-teal-bar)" }}>
                <span className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  diff(sin(x)*x^2, x)
                </span>
                <p className="text-sm font-semibold" style={{ color: "var(--data-teal-text)" }}>
                  x^2*cos(x) + 2*x*sin(x)
                </p>
              </div>
              <div className="border-l-2 pl-3.5 space-y-1" style={{ borderColor: "var(--data-purple-bar)" }}>
                <span className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  molar mass Ca(OH)2
                </span>
                <p className="text-sm font-semibold" style={{ color: "var(--data-purple-text)" }}>
                  74.0920 g/mol
                </p>
              </div>
            </div>
          </div>
        ) : null}

        {scene === 3 ? (
          <div key="scene-3" className="panel-reveal space-y-3">
            <div className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
              Assistant · Dated news &amp; HTTPS reference citations
            </div>
            <ul className="space-y-2.5 text-xs">
              <li className="flex flex-wrap justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--rule)" }}>
                <span className="font-medium" style={{ color: "var(--action-text)" }}>
                  ZDNET · Most popular AI tools of 2026 (2026-12-25)
                </span>
                <span className="font-mono-data text-[10px] uppercase" style={{ color: "var(--data-teal-text)" }}>
                  News · HTTPS
                </span>
              </li>
              <li className="flex flex-wrap justify-between gap-2 border-b pb-2" style={{ borderColor: "var(--rule)" }}>
                <span className="font-medium" style={{ color: "var(--action-text)" }}>
                  en.wikipedia.org · Newton&apos;s laws of motion
                </span>
                <span className="font-mono-data text-[10px] uppercase" style={{ color: "var(--data-purple-text)" }}>
                  Trusted Reference
                </span>
              </li>
            </ul>
          </div>
        ) : null}

        {/* Subtle progress hairline */}
        <div className="h-[2px] w-full overflow-hidden" style={{ backgroundColor: "var(--rule)" }}>
          <div
            key={`${scene}-${playing}`}
            className="h-full origin-left"
            style={{
              backgroundColor: scene % 2 === 0 ? "var(--data-teal-bar)" : "var(--data-purple-bar)",
              transform: playing ? undefined : "scaleX(1)",
              animation: playing ? `reel-progress ${SCENES[scene].durationMs}ms linear both` : "none",
            }}
          />
        </div>
      </div>
    </div>
  );
}
