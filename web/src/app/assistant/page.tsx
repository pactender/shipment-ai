"use client";

import { useEffect, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { SiteFooter } from "@/components/SiteFooter";
import { API_URL } from "@/lib/api";

interface ProviderInfo {
  mode: string;
  label: string;
  model?: string;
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

interface WebResult {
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

/**
 * Pure React safe inline citation & bold renderer (zero dangerouslySetInnerHTML).
 * Turns [1], [2] into clickable source chips and **text** into <strong>.
 */
function renderInlineTokens(text: string, sources: WebResult[]) {
  const parts = text.split(/(\[\d+\]|\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    const citMatch = /^\[(\d+)\]$/.exec(part);
    if (citMatch) {
      const n = parseInt(citMatch[1], 10);
      const src = sources.find((s, i) => (s.citation_index ?? i + 1) === n);
      if (src) {
        return (
          <a
            key={idx}
            href={src.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title={`${src.location} (${src.source})`}
            className="inline-flex items-center align-baseline font-mono-data text-[10px] font-semibold px-1 py-0 mx-0.5 border rounded-sm hover:opacity-80"
            style={{
              borderColor: "var(--rule-strong)",
              color: "var(--action-text)",
              backgroundColor: "var(--surface)",
            }}
          >
            {n}
          </a>
        );
      }
      return null;
    }
    const boldMatch = /^\*\*([^*]+)\*\*$/.exec(part);
    if (boldMatch) {
      return (
        <strong key={idx} className="font-semibold" style={{ color: "var(--fg)" }}>
          {boldMatch[1]}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

function renderStructuredAnswer(answer: string, sources: WebResult[]) {
  const blocks = answer.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-4">
      {blocks.map((block, bi) => {
        const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
        const bulletLines = lines.filter((l) => /^[-•*]\s+/.test(l));
        const numberedLines = lines.filter((l) => /^\d+\.\s+/.test(l));

        if (bulletLines.length >= 2 || (lines.length === 1 && /^[-•*]\s+/.test(lines[0]))) {
          const maybeHeading = !/^[-•*]\s+/.test(lines[0]) ? lines[0].replace(/:$/, "") : null;
          const items = maybeHeading ? lines.slice(1) : lines;
          return (
            <div key={bi} className="space-y-2">
              {maybeHeading ? (
                <h3 className="text-xs font-mono-data uppercase tracking-wider" style={{ color: "var(--data-teal-text)" }}>
                  {renderInlineTokens(maybeHeading, sources)}
                </h3>
              ) : null}
              <ul className="space-y-1.5 pl-4 list-disc text-sm sm:text-[15px] leading-7" style={{ color: "var(--fg)" }}>
                {items.map((item, ii) => (
                  <li key={ii}>{renderInlineTokens(item.replace(/^[-•*]\s+/, ""), sources)}</li>
                ))}
              </ul>
            </div>
          );
        }

        if (numberedLines.length >= 2) {
          const maybeHeading = !/^\d+\.\s+/.test(lines[0]) ? lines[0].replace(/:$/, "") : null;
          const items = maybeHeading ? lines.slice(1) : lines;
          return (
            <div key={bi} className="space-y-2">
              {maybeHeading ? (
                <h3 className="text-xs font-mono-data uppercase tracking-wider" style={{ color: "var(--data-purple-text)" }}>
                  {renderInlineTokens(maybeHeading, sources)}
                </h3>
              ) : null}
              <ol className="space-y-1.5 pl-5 list-decimal text-sm sm:text-[15px] leading-7" style={{ color: "var(--fg)" }}>
                {items.map((item, ii) => (
                  <li key={ii}>{renderInlineTokens(item.replace(/^\d+\.\s+/, ""), sources)}</li>
                ))}
              </ol>
            </div>
          );
        }

        // Single short heading line
        if (lines.length === 1 && lines[0].length <= 60 && (lines[0].endsWith(":") || lines[0].startsWith("#"))) {
          return (
            <h3
              key={bi}
              className="text-xs font-mono-data uppercase tracking-wider pt-1"
              style={{ color: "var(--data-teal-text)" }}
            >
              {renderInlineTokens(lines[0].replace(/^#+\s*/, "").replace(/:$/, ""), sources)}
            </h3>
          );
        }

        return (
          <p key={bi} className="text-sm sm:text-[15px] leading-7 break-words whitespace-pre-line" style={{ color: "var(--fg)" }}>
            {renderInlineTokens(block, sources)}
          </p>
        );
      })}
    </div>
  );
}

function tierTextColor(tier?: string) {
  if (tier === "official") return "var(--data-teal-text)";
  if (tier === "gaming") return "var(--action-text)";
  if (tier === "reference") return "var(--data-purple-text)";
  return "var(--fg-muted)";
}

export default function AssistantPage() {
  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [catalog, setCatalog] = useState<ProviderCatalogItem[]>([]);
  const [docs, setDocs] = useState<IndexedDoc[]>([]);
  const [maxUploadMb, setMaxUploadMb] = useState(100);

  const [urlInput, setUrlInput] = useState("");
  const [question, setQuestion] = useState("");
  const [useSympy, setUseSympy] = useState(true);
  const [useWebSearch, setUseWebSearch] = useState(true);

  const [showSettings, setShowSettings] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState("auto");
  const [customModel, setCustomModel] = useState("");
  const [sessionApiKey, setSessionApiKey] = useState("");
  const [temperature, setTemperature] = useState(0.4);
  const [maxTokens, setMaxTokens] = useState(1024);
  const [liveOrModels, setLiveOrModels] = useState<LiveOpenRouterModel[]>([]);
  const [loadingOr, setLoadingOr] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [webError, setWebError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<string | null>(null);
  const [stemResult, setStemResult] = useState<StemResult | null>(null);
  const [citations, setCitations] = useState<Citation[]>([]);
  const [webResults, setWebResults] = useState<WebResult[]>([]);
  const [followUps, setFollowUps] = useState<string[]>([]);
  const [sourceFilter, setSourceFilter] = useState<"all" | "recent" | "reference">("all");

  async function refreshStatus() {
    try {
      const res = await fetch(`${API_URL}/v1/assistant/status`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setProvider(data.provider);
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

  const activeCatItem = catalog.find((c) => c.id === selectedProvider) ?? null;

  async function handleLoadOpenRouterModels() {
    setLoadingOr(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`${API_URL}/v1/assistant/openrouter-models`, { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `HTTP ${res.status}`);
      setLiveOrModels(data.models ?? []);
      setStatusMsg(`Loaded ${(data.models ?? []).length} OpenRouter models.`);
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
    setStatusMsg(`Indexing ${file.name}...`);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(`${API_URL}/v1/assistant/upload`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Upload failed (${res.status})`);
      setStatusMsg(`Indexed ${data.filename} (${data.chunks} chunks${data.truncated ? ", truncated" : ""}).`);
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Upload failed");
      setStatusMsg(null);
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
    setStatusMsg("Fetching URL...");
    try {
      const res = await fetch(`${API_URL}/v1/assistant/url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Fetch failed (${res.status})`);
      setStatusMsg(`Indexed URL (${data.chunks} chunks).`);
      setUrlInput("");
      await refreshStatus();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "URL fetch failed");
      setStatusMsg(null);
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
    setQuestion(trimmed);
    setBusy("ask");
    setErrorMsg(null);
    setWebError(null);
    setAnswer(null);
    setStemResult(null);
    setCitations([]);
    setWebResults([]);
    setFollowUps([]);
    setSourceFilter("all");
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (sessionApiKey.trim()) headers["X-Provider-Api-Key"] = sessionApiKey.trim();
      const res = await fetch(`${API_URL}/v1/assistant/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          question: trimmed,
          use_sympy: useSympy,
          use_web_search: useWebSearch,
          web_max_results: 18,
          top_k: 4,
          provider: selectedProvider,
          model: customModel.trim() || null,
          temperature,
          max_tokens: maxTokens,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || `Request failed (${res.status})`);
      setAnswer(data.answer);
      setProvider(data.provider);
      setStemResult(data.stem_result);
      setCitations(data.citations ?? []);
      setWebResults(data.web_results ?? []);
      setFollowUps(data.follow_ups ?? []);
      setWebError(data.web_error ?? null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Request failed");
    } finally {
      setBusy(null);
    }
  }

  function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    void runQuery(question);
  }

  return (
    <div className="min-h-screen flex flex-col">
      <SiteHeader active="assistant" />

      <main className="page-settle flex-1 mx-auto w-full max-w-5xl px-4 py-8 space-y-8">
        {/* Quiet top bar */}
        <div
          className="border-b pb-4 flex flex-wrap items-baseline justify-between gap-3"
          style={{ borderColor: "var(--rule-strong)" }}
        >
          <div className="space-y-0.5">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight" style={{ color: "var(--fg)" }}>
              Assistant
            </h1>
            <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
              {provider ? (provider.external_api ? `Provider: ${provider.label}` : provider.label) : "Connecting..."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            aria-expanded={showSettings}
            className="press-btn text-xs font-medium underline underline-offset-4 cursor-pointer"
            style={{ color: "var(--action-text)" }}
          >
            {showSettings ? "Close settings" : "Provider & model settings"}
          </button>
        </div>

        {/* Collapsible provider settings — flat hairline section */}
        {showSettings ? (
          <section
            className="panel-reveal border-b pb-6 space-y-4 text-xs"
            style={{ borderColor: "var(--rule)" }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label htmlFor="provider-select" className="block font-medium" style={{ color: "var(--fg)" }}>
                  Provider
                </label>
                <select
                  id="provider-select"
                  value={selectedProvider}
                  onChange={(e) => {
                    setSelectedProvider(e.target.value);
                    setCustomModel("");
                  }}
                  className="w-full border px-2.5 py-2 text-xs rounded-sm"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
                >
                  <option value="auto">Auto (Free Workers AI / first key in .env)</option>
                  {catalog.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}{p.env_configured && p.id !== "zero_key_local" ? " (configured)" : ""}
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
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
                />
              </div>
            </div>

            {activeCatItem && activeCatItem.presets.length > 0 ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span style={{ color: "var(--fg-muted)" }}>Presets</span>
                  {selectedProvider === "openrouter" ? (
                    <button
                      type="button"
                      onClick={handleLoadOpenRouterModels}
                      disabled={loadingOr}
                      className="press-btn font-mono-data text-[11px] underline underline-offset-2 cursor-pointer"
                      style={{ color: "var(--action-text)" }}
                    >
                      {loadingOr ? "Loading..." : "Load live OpenRouter list"}
                    </button>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                  {activeCatItem.presets.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setCustomModel(m.id)}
                      className={`font-mono-data text-[11px] cursor-pointer ${
                        customModel === m.id ? "underline underline-offset-4 font-semibold" : "hover:underline underline-offset-4"
                      }`}
                      style={{ color: customModel === m.id ? "var(--data-teal-text)" : "var(--fg-muted)" }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedProvider === "openrouter" && liveOrModels.length > 0 ? (
              <div className="space-y-1">
                <label htmlFor="or-live" className="block" style={{ color: "var(--fg-muted)" }}>
                  Live OpenRouter models ({liveOrModels.length})
                </label>
                <select
                  id="or-live"
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  className="w-full border px-2.5 py-2 text-xs font-mono-data rounded-sm"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
                >
                  <option value="">Select a model</option>
                  {liveOrModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.free ? "FREE · " : "PAID · "}{m.id}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            {selectedProvider !== "zero_key_local" && selectedProvider !== "workers_ai" && selectedProvider !== "auto" ? (
              <div className="space-y-1">
                <label htmlFor="session-key" className="block font-medium" style={{ color: "var(--fg)" }}>
                  Session API key (optional)
                </label>
                <input
                  id="session-key"
                  type="password"
                  autoComplete="off"
                  value={sessionApiKey}
                  onChange={(e) => setSessionApiKey(e.target.value)}
                  placeholder={
                    activeCatItem?.env_configured
                      ? `Using ${activeCatItem.env_key} from .env`
                      : `Enter ${activeCatItem?.env_key || "key"} (memory only)`
                  }
                  className="w-full border px-2.5 py-2 text-xs font-mono-data rounded-sm"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
                />
                <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                  Sent in memory only, never saved to browser storage or logged. For permanent use, place keys in `.env`.
                </p>
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <label htmlFor="ast-temp" style={{ color: "var(--fg-muted)" }}>Temperature</label>
                  <span className="font-mono-data" style={{ color: "var(--data-teal-text)" }}>
                    {temperature.toFixed(1)}
                  </span>
                </div>
                <input
                  id="ast-temp"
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
                <div className="flex justify-between">
                  <label htmlFor="ast-maxtok" style={{ color: "var(--fg-muted)" }}>Max tokens</label>
                  <span className="font-mono-data" style={{ color: "var(--data-purple-text)" }}>
                    {maxTokens}
                  </span>
                </div>
                <input
                  id="ast-maxtok"
                  type="range"
                  min={128}
                  max={4096}
                  step={128}
                  value={maxTokens}
                  onChange={(e) => setMaxTokens(parseInt(e.target.value, 10))}
                  className="control-range"
                />
              </div>
            </div>
          </section>
        ) : null}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Primary reading & query column */}
          <section className="lg:col-span-8 space-y-8">
            <form onSubmit={handleAsk} className="space-y-3">
              <label htmlFor="assistant-q" className="sr-only">Question</label>
              <textarea
                id="assistant-q"
                rows={3}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ask about people, recent news, science, or enter math like solve 3*x^2 - 12 = 0..."
                maxLength={4000}
                className="w-full border px-3.5 py-3 text-sm sm:text-base leading-relaxed resize-y rounded-sm"
                style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
              />

              {/* One-click starter prompts */}
              <div className="flex flex-wrap gap-2">
                {[
                  "Microsoft ceo",
                  "GTA 6 release date",
                  "best Elden Ring builds",
                  "solve 3*x^2 - 12 = 0",
                  "5 miles to km",
                  "molar mass Ca(OH)2",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    disabled={!!busy}
                    onClick={() => void runQuery(sample)}
                    className="chip-btn font-mono-data text-[11px] px-2.5 py-1 cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: "var(--fg-muted)" }}>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={useWebSearch} onChange={(e) => setUseWebSearch(e.target.checked)} />
                    Web &amp; news search
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={useSympy} onChange={(e) => setUseSympy(e.target.checked)} />
                    Math &amp; chemistry
                  </label>
                </div>

                <div className="flex items-center gap-4">
                  <button
                    type="submit"
                    disabled={!!busy || !question.trim()}
                    className="press-btn px-5 py-2 text-sm font-medium rounded-sm cursor-pointer"
                    style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
                  >
                    {busy === "ask" ? "Searching..." : "Ask"}
                  </button>
                </div>
              </div>
            </form>

            {busy === "ask" ? (
              <div className="flex items-center gap-2 font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
                <span className="meter-bar" />
                <span className="meter-bar" />
                <span className="meter-bar" />
                <span className="ml-1">Querying tools and HTTPS sources...</span>
              </div>
            ) : null}

            {errorMsg ? (
              <p
                role="alert"
                className="panel-reveal border-l-2 pl-4 py-1 text-sm"
                style={{ borderColor: "var(--err-border)", backgroundColor: "var(--err-bg)", color: "var(--err-fg)" }}
              >
                {errorMsg}
              </p>
            ) : null}

            {statusMsg ? (
              <p className="font-mono-data text-xs" style={{ color: "var(--data-teal-text)" }}>
                {statusMsg}
              </p>
            ) : null}

            {webError ? (
              <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
                Search note: {webError}
              </p>
            ) : null}

            {/* SymPy result — clean left rule accent */}
            {stemResult && stemResult.ok ? (
              <div
                className="panel-reveal border-l-2 pl-4 py-1 space-y-1"
                style={{ borderColor: "var(--data-teal-bar)" }}
              >
                <p className="font-mono-data text-[11px]" style={{ color: "var(--data-teal-text)" }}>
                  SymPy · {stemResult.kind} · {stemResult.input}
                </p>
                <p className="font-mono-data text-lg font-semibold" style={{ color: "var(--fg)" }}>
                  {stemResult.exact}
                </p>
                {stemResult.numeric ? (
                  <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
                    Numeric: {Array.isArray(stemResult.numeric) ? stemResult.numeric.join(", ") : stemResult.numeric}
                  </p>
                ) : null}
                {stemResult.steps ? (
                  <p className="font-mono-data text-xs" style={{ color: "var(--fg-muted)" }}>
                    {stemResult.steps}
                  </p>
                ) : null}
              </div>
            ) : null}

            {/* Compact top source strip (Google AI Mode / Perplexity style) */}
            {webResults.length > 0 && answer !== null ? (
              <div className="panel-reveal grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-2">
                {webResults.slice(0, 4).map((w, i) => (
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
                    <span className="text-xs font-medium line-clamp-2 leading-snug" style={{ color: "var(--fg)" }}>
                      {w.location}
                    </span>
                  </a>
                ))}
              </div>
            ) : null}

            {/* Structured AI Mode Answer with inline clickable [1] citations */}
            {answer !== null ? (
              <article className="panel-reveal space-y-4 border-t pt-5" style={{ borderColor: "var(--rule)" }}>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-mono-data text-[11px]" style={{ color: "var(--data-teal-text)" }}>
                    Answer · {provider?.label}
                  </p>
                  {provider?.external_api ? (
                    <span className="font-mono-data text-[10px]" style={{ color: "var(--fg-muted)" }}>
                      External free/BYO model · grounded in cited sources
                    </span>
                  ) : null}
                </div>
                {renderStructuredAnswer(answer, webResults)}

                {followUps.length > 0 ? (
                  <div className="border-t pt-4 space-y-2" style={{ borderColor: "var(--rule)" }}>
                    <p className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                      Follow-up questions
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {followUps.map((fq) => (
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
                  </div>
                ) : null}
              </article>
            ) : null}

            {/* Structured HTTPS sources: Recent & Updated vs Reference & Background */}
            {webResults.length > 0 ? (() => {
              const recentSources = webResults.filter((w) => w.category === "recent");
              const refSources = webResults.filter((w) => w.category !== "recent");
              const showRecent = sourceFilter === "all" || sourceFilter === "recent";
              const showRef = sourceFilter === "all" || sourceFilter === "reference";

              const renderGroup = (title: string, accent: string, items: WebResult[]) => (
                <div className="space-y-1">
                  <h3 className="font-mono-data text-[11px] uppercase tracking-wider pt-2" style={{ color: accent }}>
                    {title} ({items.length})
                  </h3>
                  <ul>
                    {items.map((w) => (
                      <li
                        key={w.url}
                        className="index-row border-b py-3.5 px-1 -mx-1 space-y-1"
                        style={{ borderColor: "var(--rule)" }}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <a
                            href={w.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="text-sm font-medium underline underline-offset-2"
                            style={{ color: "var(--action-text)" }}
                          >
                            <span className="font-mono-data text-[11px] mr-1.5" style={{ color: "var(--fg-muted)" }}>
                              [{w.citation_index ?? "?"}]
                            </span>
                            {w.location}
                          </a>
                          <span
                            className="font-mono-data text-[10px] uppercase tracking-wide shrink-0"
                            style={{ color: tierTextColor(w.safety_tier) }}
                          >
                            {w.safety_label || "HTTPS"}
                          </span>
                        </div>
                        <p className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                          {w.source}
                          {w.published_at ? ` · ${w.published_at}` : ""}
                        </p>
                        <p className="text-xs leading-relaxed break-words" style={{ color: "var(--fg-muted)" }}>
                          {w.text}
                        </p>
                        <a
                          href={w.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="font-mono-data text-[11px] inline-block underline underline-offset-2"
                          style={{ color: "var(--action-text)" }}
                        >
                          Open source
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              );

              return (
                <section className="panel-reveal space-y-4 border-t pt-5" style={{ borderColor: "var(--rule)" }}>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                      Sources ({webResults.length}) · HTTPS only
                    </h2>
                    <div className="flex items-center gap-4 font-mono-data text-[11px]">
                      {(
                        [
                          ["all", `All (${webResults.length})`],
                          ["recent", `Recent (${recentSources.length})`],
                          ["reference", `Web & Reference (${refSources.length})`],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSourceFilter(id)}
                          className={`cursor-pointer pb-0.5 ${
                            sourceFilter === id ? "underline underline-offset-4 font-semibold" : "opacity-70 hover:opacity-100"
                          }`}
                          style={{ color: sourceFilter === id ? "var(--action-text)" : "var(--fg-muted)" }}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {showRecent && recentSources.length > 0
                    ? renderGroup("Recent & Updated", "var(--data-teal-text)", recentSources)
                    : null}
                  {showRef && refSources.length > 0
                    ? renderGroup("Web, Gaming, Forums & Reference", "var(--data-purple-text)", refSources)
                    : null}
                </section>
              );
            })() : null}

            {/* Uploaded file & URL excerpts */}
            {citations.length > 0 ? (
              <section className="panel-reveal space-y-1 border-t pt-5" style={{ borderColor: "var(--rule)" }}>
                <h2 className="font-mono-data text-xs uppercase tracking-wider pb-2" style={{ color: "var(--data-purple-text)" }}>
                  Document excerpts ({citations.length})
                </h2>
                <ul>
                  {citations.map((c) => (
                    <li
                      key={`${c.doc_id}-${c.chunk_index}`}
                      className="border-b py-3.5 space-y-1 text-xs"
                      style={{ borderColor: "var(--rule)" }}
                    >
                      <div className="flex flex-wrap justify-between gap-2 font-mono-data">
                        <span style={{ color: "var(--data-teal-text)" }}>
                          {c.source} · {c.location}
                        </span>
                        <span style={{ color: "var(--fg-muted)" }}>BM25 {c.score}</span>
                      </div>
                      <p className="leading-relaxed break-words" style={{ color: "var(--fg)" }}>
                        {c.text}
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </section>

          {/* Slim right rail separated by hairline */}
          <aside className="lg:col-span-4 lg:border-l lg:pl-7 space-y-8" style={{ borderColor: "var(--rule)" }}>
            <div className="space-y-2.5">
              <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                Attach file (max {maxUploadMb} MB)
              </h2>
              <p className="text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                PDF, TXT, MD, CSV, JSON, code, LaTeX, or HTML. Parsed in chunks; raw file removed after indexing.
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

            <form onSubmit={handleFetchUrl} className="space-y-2.5 border-t pt-6" style={{ borderColor: "var(--rule)" }}>
              <label
                htmlFor="url-input"
                className="block font-mono-data text-xs uppercase tracking-wider"
                style={{ color: "var(--fg-muted)" }}
              >
                Read public URL
              </label>
              <input
                id="url-input"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://example.com/article"
                className="w-full border px-2.5 py-2 text-xs rounded-sm"
                style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg)" }}
              />
              <button
                type="submit"
                disabled={!!busy || !urlInput.trim()}
                className="press-btn w-full border px-3 py-1.5 text-xs font-medium rounded-sm cursor-pointer"
                style={{ borderColor: "var(--rule-strong)", color: "var(--action-text)", backgroundColor: "transparent" }}
              >
                {busy === "url" ? "Fetching..." : "Fetch URL"}
              </button>
              <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                Blocks localhost, private IPs, and metadata endpoints.
              </p>
            </form>

            <div className="space-y-2 border-t pt-6" style={{ borderColor: "var(--rule)" }}>
              <h2 className="font-mono-data text-xs uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                Sources ({docs.length})
              </h2>
              {docs.length === 0 ? (
                <p className="text-xs" style={{ color: "var(--fg-muted)" }}>None attached.</p>
              ) : (
                <ul className="divide-y" style={{ borderColor: "var(--rule)" }}>
                  {docs.map((d) => (
                    <li key={d.doc_id} className="py-2 flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-mono-data truncate" style={{ color: "var(--fg)" }}>{d.filename}</div>
                        <div className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                          {d.chunks} chunks · {(d.size_bytes / 1024).toFixed(1)} KB
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(d.doc_id)}
                        className="text-[11px] underline shrink-0 cursor-pointer"
                        style={{ color: "var(--action-text)" }}
                      >
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
