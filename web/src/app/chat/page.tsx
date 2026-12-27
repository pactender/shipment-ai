"use client";

import { useEffect, useRef, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { TokenInspector } from "@/components/TokenInspector";
import { ShipmentHero3D } from "@/components/ShipmentHero3D";
import { fetchMeta, formatTokenLabel, streamChat } from "@/lib/api";
import type { Branch, CandidateToken, ChatPhase, ModelMeta, StreamToken } from "@/lib/types";

function makeId() {
  return `b_${Math.random().toString(36).slice(2, 9)}`;
}

export default function ChatPage() {
  const [meta, setMeta] = useState<ModelMeta | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [temperature, setTemperature] = useState(0.7);
  const [topK, setTopK] = useState(40);
  const [maxNewTokens, setMaxNewTokens] = useState(64);
  const [phase, setPhase] = useState<ChatPhase>("empty");
  const [queueInfo, setQueueInfo] = useState<{ position: number; etaS: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [branches, setBranches] = useState<Branch[]>([]);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [selectedTokenIndex, setSelectedTokenIndex] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    fetchMeta(ctrl.signal)
      .then((m) => {
        setMeta(m);
        setMetaError(null);
      })
      .catch((err) => {
        if (err.name !== "AbortError") setMetaError(err.message || "Backend unavailable");
      });
    return () => ctrl.abort();
  }, []);

  const activeBranch = branches.find((b) => b.id === activeBranchId) ?? null;
  const selectedToken =
    activeBranch && selectedTokenIndex !== null ? activeBranch.tokens[selectedTokenIndex] ?? null : null;
  const isBusy = phase === "loading" || phase === "queued" || phase === "streaming";

  function stopGeneration() {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase("stopped");
    setQueueInfo(null);
  }

  async function runStream(opts: {
    branchId: string;
    promptText: string;
    messages?: { role: "user" | "assistant"; content: string }[];
    prefixTokenIds?: number[];
    seed: number;
  }) {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setErrorMsg(null);
    setQueueInfo(null);
    setPhase("loading");

    try {
      await streamChat(
        {
          messages: opts.messages,
          prefixTokenIds: opts.prefixTokenIds,
          temperature,
          topK,
          maxNewTokens,
          seed: opts.seed,
        },
        {
          onQueued: (position, etaS) => {
            setPhase("queued");
            setQueueInfo({ position, etaS });
          },
          onToken: (tok) => {
            setPhase("streaming");
            setQueueInfo(null);
            setBranches((prev) =>
              prev.map((b) => (b.id === opts.branchId ? { ...b, tokens: [...b.tokens, tok] } : b)),
            );
          },
          onDone: (info) => {
            setBranches((prev) =>
              prev.map((b) =>
                b.id === opts.branchId
                  ? { ...b, finishReason: info.finish_reason, elapsedS: info.elapsed_s, tokPerS: info.tok_per_s }
                  : b,
              ),
            );
            setPhase(info.finish_reason === "cancelled" ? "stopped" : "done");
          },
          onError: (msg) => {
            setErrorMsg(msg);
            setPhase("error");
          },
        },
        ctrl.signal,
      );
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setPhase("stopped");
      } else {
        setErrorMsg(err instanceof Error ? err.message : "Stream failed");
        setPhase("error");
      }
    } finally {
      if (abortRef.current === ctrl) abortRef.current = null;
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed || isBusy) return;

    const id = makeId();
    const newBranch: Branch = {
      id,
      parentId: null,
      branchPointIndex: null,
      label: "Main",
      promptText: trimmed,
      temperature,
      topK,
      tokens: [],
    };
    setBranches([newBranch]);
    setActiveBranchId(id);
    setSelectedTokenIndex(null);
    void runStream({
      branchId: id,
      promptText: trimmed,
      messages: [{ role: "user", content: trimmed }],
      seed: 42,
    });
  }

  function handleBranch(sourceToken: StreamToken, candidate: CandidateToken) {
    if (!activeBranch || isBusy) return;
    const prefixBefore = sourceToken.prefix_token_ids.slice(0, -1);
    const branchPrefix = [...prefixBefore, candidate.token_id];
    const keptTokens = activeBranch.tokens.slice(0, sourceToken.index);
    const forcedToken: StreamToken = {
      index: sourceToken.index,
      token_id: candidate.token_id,
      text: candidate.text,
      prob: candidate.prob,
      raw_prob: candidate.raw_prob,
      logprob: candidate.logprob,
      entropy: sourceToken.entropy,
      top5: sourceToken.top5,
      prefix_token_ids: branchPrefix,
    };

    const id = makeId();
    const siblingCount = branches.length;
    const child: Branch = {
      id,
      parentId: activeBranch.id,
      branchPointIndex: sourceToken.index,
      label: `Branch ${siblingCount} (${formatTokenLabel(candidate.text)})`,
      promptText: activeBranch.promptText,
      temperature,
      topK,
      tokens: [...keptTokens, forcedToken],
    };
    setBranches((prev) => [...prev, child]);
    setActiveBranchId(id);
    setSelectedTokenIndex(sourceToken.index);

    void runStream({
      branchId: id,
      promptText: activeBranch.promptText,
      prefixTokenIds: branchPrefix,
      seed: 42 + siblingCount,
    });
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader active="chat" />

      <main className="page-settle flex-1 mx-auto w-full max-w-5xl px-4 py-8 space-y-8">
        {/* Quiet header line */}
        <div
          className="border-b pb-4 flex flex-wrap items-baseline justify-between gap-2"
          style={{ borderColor: "var(--rule-strong)" }}
        >
          <div className="space-y-0.5">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight" style={{ color: "var(--fg)" }}>
              Glass Box Lab
            </h1>
            <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
              Direct inference on local nanochat weights. No external APIs. Output may be inaccurate.
            </p>
          </div>
          {meta ? (
            <span className="font-mono-data text-xs" style={{ color: "var(--data-teal-text)" }}>
              {meta.lab_model_loaded === false
                ? "Edge mode · local PyTorch weights offline"
                : `${meta.model_tag} · step ${meta.model_step} · ${(meta.param_count / 1e6).toFixed(1)}M`}
            </span>
          ) : metaError ? (
            <span className="font-mono-data text-xs" style={{ color: "var(--err-fg)" }}>
              Offline ({metaError})
            </span>
          ) : (
            <span className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>Connecting...</span>
          )}
        </div>

        {meta && meta.lab_model_loaded === false ? (
          <div
            className="border-l-2 pl-4 py-2 text-sm space-y-1.5"
            style={{ borderColor: "var(--data-purple-bar)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
          >
            <p className="font-semibold">Glass Box Lab weights are not running on the public edge.</p>
            <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
              Lab Mode only runs our own trained <span className="font-mono-data">karpathy/nanochat</span> PyTorch checkpoint
              (zero third-party LLMs spoof answers here). Run <span className="font-mono-data">serve/app.py</span> locally
              for live token inspection, or use{" "}
              <a href="/assistant" className="underline underline-offset-4" style={{ color: "var(--action-text)" }}>
                Assistant Mode
              </a>{" "}
              for live search, math, chemistry, and BYO-key answers.
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left column */}
          <section className="lg:col-span-8 space-y-8">
            <form onSubmit={handleSubmit} className="space-y-4">
              <label htmlFor="prompt-input" className="sr-only">Prompt</label>
              <textarea
                id="prompt-input"
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Write a short prompt to inspect token probabilities..."
                maxLength={2000}
                className="w-full border px-3.5 py-3 text-sm sm:text-base resize-y rounded-sm"
                style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono-data text-[11px]">
                    <label htmlFor="temp-range" style={{ color: "var(--fg-muted)" }}>Temperature</label>
                    <span style={{ color: "var(--data-teal-text)" }}>{temperature.toFixed(1)}</span>
                  </div>
                  <input
                    id="temp-range"
                    type="range"
                    min={0}
                    max={2}
                    step={0.1}
                    value={temperature}
                    onChange={(e) => setTemperature(parseFloat(e.target.value))}
                    className="control-range"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono-data text-[11px]">
                    <label htmlFor="topk-range" style={{ color: "var(--fg-muted)" }}>Top-K</label>
                    <span style={{ color: "var(--data-purple-text)" }}>{topK}</span>
                  </div>
                  <input
                    id="topk-range"
                    type="range"
                    min={1}
                    max={200}
                    step={1}
                    value={topK}
                    onChange={(e) => setTopK(parseInt(e.target.value, 10))}
                    className="control-range"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono-data text-[11px]">
                    <label htmlFor="max-tok-range" style={{ color: "var(--fg-muted)" }}>Max tokens</label>
                    <span style={{ color: "var(--fg)" }}>{maxNewTokens}</span>
                  </div>
                  <input
                    id="max-tok-range"
                    type="range"
                    min={8}
                    max={160}
                    step={8}
                    value={maxNewTokens}
                    onChange={(e) => setMaxNewTokens(parseInt(e.target.value, 10))}
                    className="control-range"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="submit"
                  disabled={isBusy || !prompt.trim()}
                  className="press-btn px-5 py-2 text-sm font-medium rounded-sm cursor-pointer"
                  style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
                >
                  {isBusy ? "Generating..." : "Send"}
                </button>
                {isBusy ? (
                  <button
                    type="button"
                    onClick={stopGeneration}
                    className="press-btn text-xs underline underline-offset-4 cursor-pointer"
                    style={{ color: "var(--fg)" }}
                  >
                    Stop
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setPrompt("Who are you? Are you a logistics app?")}
                  className="text-xs underline underline-offset-4 cursor-pointer"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Sample prompt
                </button>
              </div>
            </form>

            {/* Branch tabs */}
            {branches.length > 0 ? (
              <div
                className="flex flex-wrap items-center gap-4 border-b pb-2"
                style={{ borderColor: "var(--rule)" }}
                role="tablist"
                aria-label="Reply branches"
              >
                {branches.map((b) => {
                  const isActive = b.id === activeBranchId;
                  return (
                    <button
                      key={b.id}
                      role="tab"
                      aria-selected={isActive}
                      type="button"
                      onClick={() => {
                        setActiveBranchId(b.id);
                        setSelectedTokenIndex(b.branchPointIndex);
                      }}
                      className={`nav-link font-mono-data text-xs cursor-pointer ${
                        isActive ? "nav-link-active font-semibold" : ""
                      }`}
                      style={{ color: isActive ? "var(--data-purple-text)" : "var(--fg-muted)" }}
                    >
                      {b.label}
                    </button>
                  );
                })}
              </div>
            ) : null}

            {/* Output sheet */}
            <div className="min-h-[180px] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                <span>Output</span>
                <span>
                  {phase === "empty" && "idle"}
                  {phase === "loading" && "prefilling"}
                  {phase === "queued" && queueInfo && `queued #${queueInfo.position}`}
                  {phase === "streaming" && `${activeBranch?.tokens.length ?? 0} tokens`}
                  {phase === "stopped" && "stopped"}
                  {phase === "error" && "error"}
                  {phase === "done" &&
                    activeBranch &&
                    `${activeBranch.tokens.length} tok · ${activeBranch.tokPerS ?? 0} tok/s · ${activeBranch.finishReason ?? "done"}`}
                </span>
              </div>

              {phase === "error" && errorMsg ? (
                <p
                  role="alert"
                  className="border-l-2 pl-4 py-1 text-sm"
                  style={{ borderColor: "var(--err-border)", backgroundColor: "var(--err-bg)", color: "var(--err-fg)" }}
                >
                  {errorMsg}
                </p>
              ) : null}

              {phase === "empty" ? (
                <p className="text-sm leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                  Send a prompt to stream tokens. Click any token to view its probabilities and branch the reply.
                </p>
              ) : null}

              {phase === "queued" && queueInfo ? (
                <p className="font-mono-data text-xs" style={{ color: "var(--data-purple-text)" }}>
                  Queued at position #{queueInfo.position} (est. {queueInfo.etaS}s).
                </p>
              ) : null}

              {phase === "loading" && (!activeBranch || activeBranch.tokens.length === 0) ? (
                <div className="flex items-center gap-2 font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
                  <span className="meter-bar" />
                  <span className="meter-bar" />
                  <span className="meter-bar" />
                  <span className="ml-1">Running prompt prefill...</span>
                </div>
              ) : null}

              {activeBranch && activeBranch.tokens.length > 0 ? (
                <div className="text-sm sm:text-base leading-8 break-words whitespace-pre-wrap" aria-label="Generated tokens">
                  {activeBranch.tokens.map((tok, i) => {
                    const isSelected = selectedTokenIndex === i;
                    const isBranchPt = activeBranch.branchPointIndex === i;
                    const isWs = /^\s+$/.test(tok.text);
                    const display = tok.text.includes("\n") ? tok.text.replace(/\n/g, "↵\n") : tok.text;
                    return (
                      <button
                        key={`${activeBranch.id}-${i}-${tok.token_id}`}
                        type="button"
                        onClick={() => setSelectedTokenIndex(i)}
                        title={`#${i + 1} · id ${tok.token_id} · p=${(tok.raw_prob * 100).toFixed(1)}% · H=${tok.entropy.toFixed(2)}b`}
                        className={`token-ink font-mono-data inline border-b-[1.5px] transition-opacity duration-150 hover:opacity-75 cursor-pointer ${
                          isWs ? "text-xs opacity-60" : ""
                        }`}
                        style={{
                          backgroundColor: isSelected ? "var(--data-teal-bar)" : "transparent",
                          color: isSelected ? "#171426" : isWs ? "var(--fg-muted)" : "var(--fg)",
                          padding: isSelected ? "0 2px" : "0",
                          borderBottomColor: isBranchPt
                            ? "var(--data-purple-bar)"
                            : tok.raw_prob < 0.35
                              ? "var(--data-purple-bar)"
                              : tok.raw_prob < 0.7
                                ? "var(--data-teal-bar)"
                                : "transparent",
                        }}
                      >
                        {display}
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div
                className="border-t pt-3 flex flex-wrap gap-x-5 gap-y-1 font-mono-data text-[11px]"
                style={{ borderColor: "var(--rule)", color: "var(--fg-muted)" }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-[1.5px]" style={{ backgroundColor: "var(--data-teal-bar)" }} />
                  35–70% probability
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-3 h-[1.5px]" style={{ backgroundColor: "var(--data-purple-bar)" }} />
                  under 35% or branch point
                </span>
              </div>
            </div>
          </section>

          {/* Right hairline-separated inspector + compact 3D token monolith */}
          <div className="lg:col-span-4 lg:border-l lg:pl-7 lg:sticky lg:top-16 space-y-6" style={{ borderColor: "var(--rule)" }}>
            <ShipmentHero3D variant="monolith" className="w-full h-[210px] hidden lg:block" />
            <TokenInspector
              token={selectedToken}
              temperature={temperature}
              disabled={isBusy}
              onBranch={handleBranch}
            />
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
