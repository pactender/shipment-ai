"use client";

import { useEffect, useRef, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { ShipmentMark } from "@/components/ShipmentBrand";
import { AnswerRenderer, type SourceItem } from "@/components/AnswerRenderer";
import { API_URL } from "@/lib/api";

interface ProviderInfo {
  mode: string;
  label: string;
  external_api: boolean;
  configured: boolean;
}

interface ProviderCatalogItem {
  id: string;
  label: string;
  env_key: string | null;
  env_configured: boolean;
  default_model: string;
  presets: { id: string; label: string }[];
}

interface LiveOpenRouterModel {
  id: string;
  name: string;
  free: boolean;
}

interface IndexedDoc {
  doc_id: string;
  filename: string;
  size_bytes: number;
  kind: string;
  chunks: number;
  truncated: boolean;
}

interface StemResult {
  ok: boolean;
  kind: string;
  input: string;
  exact: string;
  numeric?: string | string[] | null;
  steps?: string;
}

interface Citation {
  doc_id: string;
  source: string;
  location: string;
  chunk_index: number;
  score: number;
  text: string;
}

interface Turn {
  id: string;
  question: string;
  answer: string;
  provider: ProviderInfo | null;
  stemResult: StemResult | null;
  webResults: SourceItem[];
  citations: Citation[];
  followUps: string[];
  webError: string | null;
  focusMode: FocusMode;
}

type FocusMode = "concise" | "balanced" | "detailed";

const STARTER_CARDS = [
  { label: "Current events", query: "latest AI news 2026", meta: "Dated news & citations" },
  { label: "Gaming & guides", query: "best Elden Ring builds", meta: "Multi-site web search" },
  { label: "Math & calculus", query: "solve 3*x^2 - 12 = 0", meta: "Deterministic solver + steps" },
  { label: "Chemistry", query: "molar mass Ca(OH)2", meta: "Exact element breakdown" },
];

function tierColor(tier?: string) {
  if (tier === "official") return "var(--data-teal-text)";
  if (tier === "gaming") return "var(--action-text)";
  if (tier === "reference") return "var(--data-purple-text)";
  return "var(--fg-muted)";
}

function makeTurnId() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export default function AssistantPage() {
  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [searchEngine, setSearchEngine] = useState<string>("multi_source_free");
  const [catalog, setCatalog] = useState<ProviderCatalogItem[]>([]);
  const [docs, setDocs] = useState<IndexedDoc[]>([]);
  const [maxUploadMb, setMaxUploadMb] = useState(100);

  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState("");
  const [focusMode, setFocusMode] = useState<FocusMode>("balanced");
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [useSympy, setUseSympy] = useState(true);

  const [showSettings, setShowSettings] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [drawerSources, setDrawerSources] = useState<{ title: string; items: SourceItem[] } | null>(null);
  const [sourceFilter, setSourceFilter] = useState<"all" | "recent" | "reference">("all");

  const [selectedProvider, setSelectedProvider] = useState("auto");
  const [customModel, setCustomModel] = useState("");
  const [sessionApiKey, setSessionApiKey] = useState("");
  const [temperature, setTemperature] = useState(0.35);
  const [maxTokens, setMaxTokens] = useState(900);
  const [liveOrModels, setLiveOrModels] = useState<LiveOpenRouterModel[]>([]);
  const [loadingOr, setLoadingOr] = useState(false);

  const [urlInput, setUrlInput] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [pendingQuestion, setPendingQuestion] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  async function refreshStatus() {
    try {
      const res = await fetch(`${API_URL}/v1/assistant/status`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setProvider(data.provider);
      setSearchEngine(data.search_engine || "multi_source_free");
      setCatalog(data.providers ?? []);
      setMaxUploadMb(data.max_upload_mb ?? 100);
      setDocs(data.docs ?? []);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Could not reach backend");
    }
  }

  useEffect(() => {
    void refreshStatus();
  }, []);

  // Keyboard shortcuts: Cmd/Ctrl+K focuses composer, Escape closes overlays
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        setShowSettings(false);
        setShowAttach(false);
        setDrawerSources(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (turns.length > 0 || pendingQuestion) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns.length, pendingQuestion]);

  function showNotice(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }

  const activeCatItem = catalog.find((c) => c.id === selectedProvider) ?? null;

  async function handleLoadOpenRouterModels() {
    setLoadingOr(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_URL}/v1/assistant/openrouter-models`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setLiveOrModels(data.models ?? []);
      showNotice(`Loaded ${(data.models ?? []).length} OpenRouter models.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to load OpenRouter models");
    } finally {
      setLoadingOr(false);
    }
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > maxUploadMb * 1024 * 1024) {
      setErrorMsg(`File exceeds ${maxUploadMb} MB limit.`);
      return;
    }
    setBusy("upload");
    setErrorMsg(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_URL}/v1/assistant/upload`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Upload failed (${res.status})`);
      showNotice(`Indexed ${data.filename} (${data.chunks} chunks).`);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(null);
      e.target.value = "";
    }
  }

  async function handleFetchUrl(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    setBusy("url");
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_URL}/v1/assistant/url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Fetch failed (${res.status})`);
      showNotice(`Indexed URL (${data.chunks} chunks).`);
      setUrlInput("");
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "URL fetch failed");
    } finally {
      setBusy(null);
    }
  }

  async function handleDeleteDoc(docId: string) {
    try {
      await fetch(`${API_URL}/v1/assistant/docs/${docId}`, { method: "DELETE" });
      await refreshStatus();
    } catch {
      // ignore
    }
  }

  async function runQuery(rawQuery: string) {
    const trimmed = rawQuery.trim();
    if (!trimmed || busy) return;
    setQuestion("");
    setPendingQuestion(trimmed);
    setBusy("ask");
    setErrorMsg(null);

    const historyPayload = turns.slice(-3).flatMap((t) => [
      { role: "user" as const, content: t.question.slice(0, 400) },
      { role: "assistant" as const, content: t.answer.slice(0, 400) },
    ]);

    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sessionApiKey.trim()) headers["X-Provider-Api-Key"] = sessionApiKey.trim();
      const targetMax = focusMode === "concise" ? 420 : focusMode === "detailed" ? 1400 : maxTokens;
      const res = await fetch(`${API_URL}/v1/assistant/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          question: trimmed,
          use_sympy: useSympy,
          use_web_search: useWebSearch,
          web_max_results: 16,
          top_k: 4,
          provider: selectedProvider,
          model: customModel.trim() || null,
          temperature,
          max_tokens: targetMax,
          focus_mode: focusMode,
          history: historyPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Request failed (${res.status})`);
      const newTurn: Turn = {
        id: makeTurnId(),
        question: trimmed,
        answer: data.answer || "",
        provider: data.provider ?? provider,
        stemResult: data.stem_result ?? null,
        webResults: data.web_results ?? [],
        citations: data.citations ?? [],
        followUps: data.follow_ups ?? [],
        webError: data.web_error ?? null,
        focusMode,
      };
      setTurns((prev) => [...prev, newTurn]);
      if (data.provider) setProvider(data.provider);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Request failed");
      setQuestion(trimmed);
    } finally {
      setPendingQuestion(null);
      setBusy(null);
    }
  }

  function handleSubmit(e?: React.FormEvent) {
    e?.preventDefault();
    void runQuery(question);
  }

  function handleComposerKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  async function copyTurn(turn: Turn) {
    const srcBlock =
      turn.webResults.length > 0
        ? "\n\nSources:\n" +
          turn.webResults.map((w, i) => `[${w.citation_index ?? i + 1}] ${w.location} — ${w.url}`).join("\n")
        : "";
    try {
      await navigator.clipboard.writeText(`${turn.answer}${srcBlock}`);
      setCopiedTurnId(turn.id);
      window.setTimeout(() => setCopiedTurnId((cur) => (cur === turn.id ? null : cur)), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  function exportMarkdown() {
    if (turns.length === 0) return;
    const md = turns
      .map((t, i) => {
        const srcs =
          t.webResults.length > 0
            ? "\n\n**Sources:**\n" +
              t.webResults
                .map((w, wi) => `- [${w.citation_index ?? wi + 1}] [${w.location}](${w.url}) (${w.source})`)
                .join("\n")
            : "";
        return `## ${i + 1}. ${t.question}\n\n${t.answer}${srcs}`;
      })
      .join("\n\n---\n\n");
    const blob = new Blob([`# Shipment AI Session\n\n${md}\n`], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "shipment-ai-session.md";
    a.click();
    URL.revokeObjectURL(url);
    showNotice("Exported session as Markdown.");
  }

  function resetThread() {
    setTurns([]);
    setErrorMsg(null);
    setDrawerSources(null);
    setQuestion("");
    inputRef.current?.focus();
  }

  const engineBadge = searchEngine === "tavily" ? "Tavily Search" : "Multi-source HTTPS";

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader active="assistant" />

      {/* Minimal sticky workspace utility strip */}
      <div
        className="border-b sticky top-14 z-10"
        style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
      >
        <div className="mx-auto max-w-3xl px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
            <span className="truncate">{provider?.label ?? "Connecting..."}</span>
            <span aria-hidden="true">·</span>
            <span style={{ color: searchEngine === "tavily" ? "var(--data-teal-text)" : "var(--fg-muted)" }}>
              {engineBadge}
            </span>
          </div>
          <div className="flex items-center gap-4 shrink-0">
            {turns.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={exportMarkdown}
                  className="press-btn text-[11px] font-mono-data underline underline-offset-2 cursor-pointer"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Export .md
                </button>
                <button
                  type="button"
                  onClick={resetThread}
                  className="press-btn text-[11px] font-mono-data underline underline-offset-2 cursor-pointer"
                  style={{ color: "var(--action-text)" }}
                >
                  New thread
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setShowSettings((v) => !v);
                setShowAttach(false);
              }}
              aria-expanded={showSettings}
              className="press-btn text-[11px] font-mono-data underline underline-offset-2 cursor-pointer"
              style={{ color: "var(--action-text)" }}
            >
              {showSettings ? "Close" : "Settings"}
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible provider & model settings */}
      {showSettings ? (
        <div className="border-b" style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)" }}>
          <div className="panel-reveal mx-auto max-w-3xl px-4 py-5 space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="provider-select" className="block font-medium" style={{ color: "var(--fg)" }}>
                  Synthesis model provider
                </label>
                <select
                  id="provider-select"
                  value={selectedProvider}
                  onChange={(e) => {
                    setSelectedProvider(e.target.value);
                    setCustomModel("");
                  }}
                  className="w-full border px-2.5 py-2 text-xs rounded-sm"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                >
                  <option value="auto">Auto (Free Workers AI / first configured key)</option>
                  {catalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}{p.env_configured && p.id !== "zero_key_local" ? " (ready)" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="model-input" className="block font-medium" style={{ color: "var(--fg)" }}>
                  Model ID
                </label>
                <input
                  id="model-input"
                  type="text"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder={activeCatItem?.default_model || "Default model"}
                  className="w-full border px-2.5 py-2 text-xs font-mono-data rounded-sm"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                />
              </div>
            </div>

            {activeCatItem && activeCatItem.presets.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span style={{ color: "var(--fg-muted)" }}>Available models</span>
                  {selectedProvider === "openrouter" ? (
                    <button
                      type="button"
                      onClick={handleLoadOpenRouterModels}
                      disabled={loadingOr}
                      className="press-btn font-mono-data text-[11px] underline underline-offset-2 cursor-pointer"
                      style={{ color: "var(--action-text)" }}
                    >
                      {loadingOr ? "Loading..." : "Load live OpenRouter catalog"}
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {activeCatItem.presets.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCustomModel(m.id)}
                      className="chip-btn font-mono-data text-[11px] px-2.5 py-1 cursor-pointer"
                      style={{
                        borderColor: customModel === m.id ? "var(--data-teal-bar)" : undefined,
                        color: customModel === m.id ? "var(--data-teal-text)" : undefined,
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedProvider === "openrouter" && liveOrModels.length > 0 ? (
              <select
                aria-label="Live OpenRouter models"
                value={customModel}
                onChange={(e) => setCustomModel(e.target.value)}
                className="w-full border px-2.5 py-2 text-xs font-mono-data rounded-sm"
                style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
              >
                <option value="">Select a model ({liveOrModels.length})</option>
                {liveOrModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.free ? "FREE · " : "PAID · "}{m.id}
                  </option>
                ))}
              </select>
            ) : null}

            {selectedProvider !== "zero_key_local" && selectedProvider !== "workers_ai" && selectedProvider !== "auto" ? (
              <div className="space-y-1">
                <label htmlFor="session-key" className="block font-medium" style={{ color: "var(--fg)" }}>
                  Session API key (optional, memory only)
                </label>
                <input
                  id="session-key"
                  type="password"
                  autoComplete="off"
                  value={sessionApiKey}
                  onChange={(e) => setSessionApiKey(e.target.value)}
                  placeholder={`Enter ${activeCatItem?.env_key || "key"} — never saved to browser storage`}
                  className="w-full border px-2.5 py-2 text-xs font-mono-data rounded-sm"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                />
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="ast-temp" style={{ color: "var(--fg-muted)" }}>Temperature</label>
                  <span className="font-mono-data" style={{ color: "var(--data-teal-text)" }}>{temperature.toFixed(2)}</span>
                </div>
                <input
                  id="ast-temp"
                  type="range"
                  min={0}
                  max={2}
                  step={0.05}
                  value={temperature}
                  onChange={(e) => setTemperature(parseFloat(e.target.value))}
                  className="control-range"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="ast-maxtok" style={{ color: "var(--fg-muted)" }}>Max output tokens</label>
                  <span className="font-mono-data" style={{ color: "var(--data-purple-text)" }}>{maxTokens}</span>
                </div>
                <input
                  id="ast-maxtok"
                  type="range"
                  min={256}
                  max={4096}
                  step={128}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
                  className="control-range"
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main centered reading thread */}
      <main className="flex-1 mx-auto w-full max-w-3xl px-4 pt-8 pb-44 space-y-10">
        {toast ? (
          <p className="panel-reveal font-mono-data text-xs border-l-2 pl-3 py-0.5" style={{ borderColor: "var(--data-teal-bar)", color: "var(--data-teal-text)" }}>
            {toast}
          </p>
        ) : null}

        {errorMsg ? (
          <p
            role="alert"
            className="panel-reveal border-l-2 pl-4 py-2 text-sm"
            style={{ borderColor: "var(--err-border)", backgroundColor: "var(--err-bg)", color: "var(--err-fg)" }}
          >
            {errorMsg}
          </p>
        ) : null}

        {/* Centered calm empty state before first message */}
        {turns.length === 0 && !pendingQuestion ? (
          <section className="page-settle pt-10 sm:pt-16 space-y-8">
            <div className="flex flex-col items-center text-center space-y-3">
              <div className="logo-plate p-2 inline-flex items-center justify-center">
                <ShipmentMark size={34} className="block" />
              </div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight" style={{ color: "var(--fg)" }}>
                What do you want to research?
              </h1>
              <p className="text-sm max-w-md leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                Grounded answers with clickable HTTPS citations across news, gaming, code, and docs — plus verified math and chemistry.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.query}
                  type="button"
                  onClick={() => void runQuery(card.query)}
                  className="chip-btn p-4 text-left space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--data-teal-text)" }}>
                      {card.label}
                    </span>
                    <span className="font-mono-data text-[10px]" style={{ color: "var(--fg-muted)" }}>
                      {card.meta}
                    </span>
                  </div>
                  <p className="text-sm font-medium" style={{ color: "var(--fg)" }}>
                    {card.query}
                  </p>
                </button>
              ))}
            </div>
          </section>
        ) : null}

        {/* Conversation turns */}
        {turns.map((turn) => (
          <article key={turn.id} className="panel-reveal space-y-5 border-b pb-9" style={{ borderColor: "var(--rule)" }}>
            {/* User question heading */}
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug" style={{ color: "var(--fg)" }}>
              {turn.question}
            </h2>

            {/* Top source cards strip */}
            {turn.webResults.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {turn.webResults.slice(0, 4).map((w, i) => (
                  <a
                    key={w.url}
                    href={w.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="chip-btn p-2.5 flex flex-col justify-between gap-1.5 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-1 font-mono-data text-[10px]">
                      <span style={{ color: "var(--action-text)" }}>[{w.citation_index ?? i + 1}]</span>
                      <span className="truncate" style={{ color: "var(--fg-muted)" }}>{w.source}</span>
                    </div>
                    <span className="text-[11px] font-medium line-clamp-2 leading-snug" style={{ color: "var(--fg)" }}>
                      {w.location}
                    </span>
                  </a>
                ))}
              </div>
            ) : null}

            {/* Deterministic verified math / chemistry block */}
            {turn.stemResult && turn.stemResult.ok ? (
              <div className="border-l-2 pl-4 py-1 space-y-0.5" style={{ borderColor: "var(--data-teal-bar)" }}>
                <p className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--data-teal-text)" }}>
                  Verified · {turn.stemResult.kind.replace(/_/g, " ")}
                </p>
                <p className="font-mono-data text-base font-semibold" style={{ color: "var(--fg)" }}>
                  {turn.stemResult.exact}
                </p>
                {turn.stemResult.steps ? (
                  <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
                    {turn.stemResult.steps}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Grounded answer prose + code blocks + inline citations */}
            <AnswerRenderer answer={turn.answer} sources={turn.webResults} />

            {turn.webError ? (
              <p className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                Note: {turn.webError}
              </p>
            ) : null}

            {/* Attached document citations (Python backend) */}
            {turn.citations.length > 0 ? (
              <div className="space-y-2 border-t pt-3" style={{ borderColor: "var(--rule)" }}>
                <p className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--data-purple-text)" }}>
                  Document citations ({turn.citations.length})
                </p>
                <ul className="space-y-2 text-xs">
                  {turn.citations.map((c) => (
                    <li key={`${c.doc_id}-${c.chunk_index}`} className="border-l-2 pl-3" style={{ borderColor: "var(--data-purple-bar)" }}>
                      <span className="font-mono-data" style={{ color: "var(--data-teal-text)" }}>
                        {c.source} · {c.location}
                      </span>
                      <p className="mt-0.5 leading-relaxed" style={{ color: "var(--fg-muted)" }}>{c.text}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {/* Clean action bar per turn */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 font-mono-data text-[11px]">
              <span style={{ color: "var(--fg-muted)" }}>
                {turn.provider?.label ?? "Assistant"}
              </span>
              <div className="flex items-center gap-4">
                {turn.webResults.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSourceFilter("all");
                      setDrawerSources({ title: turn.question, items: turn.webResults });
                    }}
                    className="press-btn underline underline-offset-2 cursor-pointer"
                    style={{ color: "var(--action-text)" }}
                  >
                    View all {turn.webResults.length} sources
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void copyTurn(turn)}
                  className="press-btn underline underline-offset-2 cursor-pointer"
                  style={{ color: "var(--fg-muted)" }}
                >
                  {copiedTurnId === turn.id ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            {/* Follow-up suggestions */}
            {turn.followUps.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {turn.followUps.map((fq) => (
                  <button
                    key={fq}
                    type="button"
                    disabled={!!busy}
                    onClick={() => void runQuery(fq)}
                    className="chip-btn text-xs px-3 py-1.5 text-left cursor-pointer"
                  >
                    {fq}
                  </button>
                ))}
              </div>
            ) : null}
          </article>
        ))}

        {/* In-flight pending question state */}
        {pendingQuestion ? (
          <section className="panel-reveal space-y-4 pb-6">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight" style={{ color: "var(--fg)" }}>
              {pendingQuestion}
            </h2>
            <div className="flex items-center gap-2 font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
              <span className="meter-bar" />
              <span className="meter-bar" />
              <span className="meter-bar" />
              <span className="ml-1">
                {useWebSearch ? `Searching ${engineBadge} and synthesizing answer...` : "Computing verified answer..."}
              </span>
            </div>
          </section>
        ) : null}

        <div ref={endRef} />
      </main>

      {/* Bottom sticky composer (Claude / ChatGPT / Perplexity style) */}
      <div
        className="fixed bottom-0 inset-x-0 z-20 border-t px-4 py-3"
        style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
      >
        <div className="mx-auto max-w-3xl space-y-2">
          {/* Expandable attach file / URL bar */}
          {showAttach ? (
            <div
              className="panel-reveal border p-3.5 rounded-sm grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
              style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)" }}
            >
              <div className="space-y-1.5">
                <p className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                  Attach file (max {maxUploadMb} MB · self-hosted backend)
                </p>
                <input
                  type="file"
                  aria-label="Upload file for analysis"
                  disabled={!!busy}
                  onChange={handleUpload}
                  className="file-clean block w-full text-xs cursor-pointer"
                  style={{ color: "var(--fg-muted)" }}
                />
              </div>
              <form onSubmit={handleFetchUrl} className="space-y-1.5">
                <label
                  htmlFor="composer-url"
                  className="block font-mono-data text-[10px] uppercase tracking-wider"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Index public HTTPS URL
                </label>
                <div className="flex gap-2">
                  <input
                    id="composer-url"
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example.com/article"
                    className="flex-1 min-w-0 border px-2 py-1.5 text-xs rounded-sm"
                    style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                  />
                  <button
                    type="submit"
                    disabled={!!busy || !urlInput.trim()}
                    className="press-btn border px-3 py-1.5 text-xs font-medium rounded-sm cursor-pointer"
                    style={{ borderColor: "var(--rule-strong)", color: "var(--action-text)" }}
                  >
                    Add
                  </button>
                </div>
              </form>
              {docs.length > 0 ? (
                <div className="sm:col-span-2 flex flex-wrap gap-2 border-t pt-2" style={{ borderColor: "var(--rule)" }}>
                  {docs.map((d) => (
                    <span
                      key={d.doc_id}
                      className="inline-flex items-center gap-2 font-mono-data text-[11px] px-2 py-0.5 border rounded-sm"
                      style={{ borderColor: "var(--rule)", color: "var(--fg)" }}
                    >
                      {d.filename}
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(d.doc_id)}
                        className="underline cursor-pointer"
                        style={{ color: "var(--action-text)" }}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <form
            onSubmit={handleSubmit}
            className="border rounded-sm p-2.5 space-y-2"
            style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)" }}
          >
            <textarea
              ref={inputRef}
              rows={2}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleComposerKeyDown}
              placeholder={turns.length > 0 ? "Ask a follow-up (Enter to send, Shift+Enter for newline)..." : "Ask anything — news, gaming, code, math, chemistry..."}
              maxLength={4000}
              className="w-full bg-transparent text-sm sm:text-[15px] leading-relaxed resize-none focus:outline-none px-1"
              style={{ color: "var(--fg)" }}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: "var(--rule)" }}>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-data" style={{ color: "var(--fg-muted)" }}>
                <button
                  type="button"
                  onClick={() => {
                    setShowAttach((v) => !v);
                    setShowSettings(false);
                  }}
                  aria-expanded={showAttach}
                  className="press-btn px-2 py-0.5 border rounded-sm cursor-pointer"
                  style={{ borderColor: "var(--rule)", color: showAttach ? "var(--action-text)" : "var(--fg-muted)" }}
                >
                  + Attach{docs.length > 0 ? ` (${docs.length})` : ""}
                </button>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={useWebSearch} onChange={(e) => setUseWebSearch(e.target.checked)} />
                  Web
                </label>
                <label className="inline-flex items-center gap-1 cursor-pointer">
                  <input type="checkbox" checked={useSympy} onChange={(e) => setUseSympy(e.target.checked)} />
                  Math
                </label>
                <div className="inline-flex items-center border rounded-sm overflow-hidden" style={{ borderColor: "var(--rule)" }}>
                  {(["concise", "balanced", "detailed"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setFocusMode(m)}
                      className="px-2 py-0.5 cursor-pointer capitalize transition-colors"
                      style={{
                        backgroundColor: focusMode === m ? "var(--surface-subtle)" : "transparent",
                        color: focusMode === m ? "var(--fg)" : "var(--fg-muted)",
                      }}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={!!busy || !question.trim()}
                className="press-btn px-4 py-1.5 text-xs font-medium rounded-sm cursor-pointer"
                style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
              >
                {busy === "ask" ? "Thinking..." : "Send"}
              </button>
            </div>
          </form>

          <p className="text-center font-mono-data text-[10px]" style={{ color: "var(--fg-muted)" }}>
            Shipment AI is not a logistics product · Responses are grounded and escaped · Verify important claims via inline citations
          </p>
        </div>
      </div>

      {/* Slide-over Sources Drawer */}
      {drawerSources ? (
        <div
          className="fixed inset-0 z-30 flex justify-end"
          style={{ backgroundColor: "rgba(23, 20, 38, 0.45)" }}
          onClick={() => setDrawerSources(null)}
        >
          <aside
            className="panel-reveal w-full max-w-md h-full overflow-y-auto border-l p-5 space-y-5"
            style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--bg)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b pb-3" style={{ borderColor: "var(--rule)" }}>
              <div className="space-y-0.5 min-w-0">
                <p className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--data-teal-text)" }}>
                  Sources ({drawerSources.items.length}) · HTTPS only
                </p>
                <p className="text-sm font-semibold truncate" style={{ color: "var(--fg)" }}>
                  {drawerSources.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerSources(null)}
                className="press-btn font-mono-data text-xs underline cursor-pointer shrink-0"
                style={{ color: "var(--action-text)" }}
              >
                Close
              </button>
            </div>

            {(() => {
              const recent = drawerSources.items.filter((w) => w.category === "recent");
              const ref = drawerSources.items.filter((w) => w.category !== "recent");
              const visible =
                sourceFilter === "recent" ? recent : sourceFilter === "reference" ? ref : drawerSources.items;
              return (
                <>
                  <div className="flex items-center gap-4 font-mono-data text-[11px]">
                    {(
                      [
                        ["all", `All (${drawerSources.items.length})`],
                        ["recent", `Recent (${recent.length})`],
                        ["reference", `Web & Ref (${ref.length})`],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setSourceFilter(id)}
                        className={`cursor-pointer ${
                          sourceFilter === id ? "underline underline-offset-4 font-semibold" : "opacity-70 hover:opacity-100"
                        }`}
                        style={{ color: sourceFilter === id ? "var(--action-text)" : "var(--fg-muted)" }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <ul>
                    {visible.map((w, i) => (
                      <li
                        key={w.url}
                        className="border-b py-3.5 space-y-1"
                        style={{ borderColor: "var(--rule)" }}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <a
                            href={w.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="text-sm font-medium underline underline-offset-2"
                            style={{ color: "var(--action-text)" }}
                          >
                            <span className="font-mono-data text-[11px] mr-1.5" style={{ color: "var(--fg-muted)" }}>
                              [{w.citation_index ?? i + 1}]
                            </span>
                            {w.location}
                          </a>
                          <span className="font-mono-data text-[10px] shrink-0" style={{ color: tierColor(w.safety_tier) }}>
                            {w.safety_label || "HTTPS"}
                          </span>
                        </div>
                        <p className="font-mono-data text-[10px]" style={{ color: "var(--fg-muted)" }}>
                          {w.source}{w.published_at ? ` · ${w.published_at}` : ""}
                        </p>
                        <p className="text-xs leading-relaxed break-words" style={{ color: "var(--fg-muted)" }}>
                          {w.text}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              );
            })()}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
