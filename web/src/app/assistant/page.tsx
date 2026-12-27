"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { ShipmentMark } from "@/components/ShipmentBrand";
import { ThemeToggle } from "@/components/ThemeToggle";
import { SeasonalTrim, detectSeason, SEASON_META } from "@/components/SeasonalTrim";
import { AnswerRenderer, type SourceItem } from "@/components/AnswerRenderer";
import {
  IconArrowRight,
  IconArrowUp,
  IconCheck,
  IconClip,
  IconClose,
  IconCopy,
  IconDoc,
  IconDownload,
  IconExternal,
  IconGlobe,
  IconLab,
  IconLink,
  IconPanelLeft,
  IconPlus,
  IconSearch,
  IconSigma,
  IconSliders,
  IconSources,
  IconTerminal,
  IconTrash,
  ShipmentSailEmblem,
} from "@/components/Icons";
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

type FocusMode = "concise" | "balanced" | "detailed";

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
  createdAt: number;
}

interface ResearchSession {
  id: string;
  title: string;
  updatedAt: number;
  turns: Turn[];
}

const STORAGE_KEY = "shipment-ai-sessions-v1";
const MAX_STORED_SESSIONS = 24;

const STARTER_PROMPTS = [
  { label: "AI news 2026", query: "latest AI news 2026", web: true, stem: false },
  { label: "Elden Ring builds", query: "best Elden Ring builds", web: true, stem: false },
  { label: "Solve 3x² - 12 = 0", query: "solve 3*x^2 - 12 = 0", web: false, stem: true },
  { label: "Molar mass Ca(OH)2", query: "molar mass Ca(OH)2", web: false, stem: true },
];

const FOCUS_ORDER: FocusMode[] = ["concise", "balanced", "detailed"];

function makeId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function tierColor(tier?: string) {
  if (tier === "official") return "var(--data-teal-text)";
  if (tier === "gaming") return "var(--action-text)";
  if (tier === "reference") return "var(--data-purple-text)";
  return "var(--fg-muted)";
}

function loadSessions(): ResearchSession[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (s): s is ResearchSession =>
        Boolean(s) && typeof s.id === "string" && typeof s.title === "string" && Array.isArray(s.turns),
    );
  } catch {
    return [];
  }
}

function saveSessions(sessions: ResearchSession[]) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions.slice(0, MAX_STORED_SESSIONS)));
  } catch {
    // ignore quota errors
  }
}

export default function AssistantPage() {
  const [provider, setProvider] = useState<ProviderInfo | null>(null);
  const [searchEngine, setSearchEngine] = useState<string>("multi_source_free");
  const [catalog, setCatalog] = useState<ProviderCatalogItem[]>([]);
  const [docs, setDocs] = useState<IndexedDoc[]>([]);
  const [maxUploadMb, setMaxUploadMb] = useState(100);

  // Local saved chats
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [chatFilter, setChatFilter] = useState("");
  const [hydrated, setHydrated] = useState(false);

  // Layout panels
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  // Citation highlight state
  const [selectedTurnId, setSelectedTurnId] = useState<string | null>(null);
  const [activeCitation, setActiveCitation] = useState<number | null>(null);
  const [sourceFilter, setSourceFilter] = useState<"all" | "recent" | "reference">("all");

  // Composer state
  const [question, setQuestion] = useState("");
  const [focusMode, setFocusMode] = useState<FocusMode>("balanced");
  const [useWebSearch, setUseWebSearch] = useState(true);
  const [useSympy, setUseSympy] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [seasonalEnabled, setSeasonalEnabled] = useState(true);
  const currentSeason = useMemo(() => detectSeason(), []);

  // Provider config (API keys stay in RAM only)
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
  const sourceRefs = useRef<Map<string, HTMLLIElement>>(new Map());
  const initialQueryRanRef = useRef(false);

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );
  const turns = activeSession?.turns ?? [];
  const isEmpty = turns.length === 0 && !pendingQuestion;

  const inspectedTurn = useMemo(() => {
    if (turns.length === 0) return null;
    if (selectedTurnId) {
      const hit = turns.find((t) => t.id === selectedTurnId);
      if (hit) return hit;
    }
    return turns[turns.length - 1];
  }, [turns, selectedTurnId]);

  const filteredSessions = useMemo(() => {
    const q = chatFilter.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) => s.title.toLowerCase().includes(q) || s.turns.some((t) => t.question.toLowerCase().includes(q)),
    );
  }, [sessions, chatFilter]);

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
    setSessions(loadSessions());
    try {
      const savedSeasonal = window.localStorage.getItem("shipment-seasonal-trim");
      if (savedSeasonal === "off") setSeasonalEnabled(false);
    } catch {
      // ignore storage errors
    }
    setHydrated(true);
    void refreshStatus();
  }, []);

  useEffect(() => {
    if (hydrated) saveSessions(sessions);
  }, [sessions, hydrated]);

  // Support deep links from the home quick-ask bar: /assistant?q=...
  useEffect(() => {
    if (!hydrated || initialQueryRanRef.current) return;
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qParam = params.get("q")?.trim();
    if (qParam) {
      initialQueryRanRef.current = true;
      window.history.replaceState({}, "", window.location.pathname);
      void runQuery(qParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        setShowSettings(false);
        setShowAttach(false);
        setMobileSidebarOpen(false);
        setSourcesOpen(false);
        setActiveCitation(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (turns.length > 1 || pendingQuestion) {
      endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns.length, pendingQuestion]);

  function showNotice(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }

  const activeCatItem = catalog.find((c) => c.id === selectedProvider) ?? null;
  const engineLabel = searchEngine === "tavily" ? "Tavily Search" : "Multi-source HTTPS";
  const shortModel =
    provider?.mode === "workers_ai"
      ? "Llama 3.3 70B"
      : provider?.label?.split("·")[0]?.trim() || "Auto";

  function handleSelectCitation(turnId: string, idx: number) {
    setSelectedTurnId(turnId);
    setActiveCitation(idx);
    setSourcesOpen(true);
    window.setTimeout(() => {
      const el = sourceRefs.current.get(`${turnId}-${idx}`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }, 60);
  }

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
      showNotice(`Added ${data.filename} (${data.chunks} chunks).`);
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
      showNotice(`Added URL (${data.chunks} chunks).`);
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

  async function runQuery(rawQuery: string, opts?: { web?: boolean; stem?: boolean }) {
    const trimmed = rawQuery.trim();
    if (!trimmed || busy) return;
    const effectiveWeb = opts?.web ?? useWebSearch;
    const effectiveStem = opts?.stem ?? useSympy;
    if (opts?.web !== undefined) setUseWebSearch(opts.web);
    if (opts?.stem !== undefined) setUseSympy(opts.stem);

    setQuestion("");
    setPendingQuestion(trimmed);
    setBusy("ask");
    setErrorMsg(null);
    setShowAttach(false);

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
          use_sympy: effectiveStem,
          use_web_search: effectiveWeb,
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
        id: makeId("t"),
        question: trimmed,
        answer: data.answer || "",
        provider: data.provider ?? provider,
        stemResult: data.stem_result ?? null,
        webResults: data.web_results ?? [],
        citations: data.citations ?? [],
        followUps: data.follow_ups ?? [],
        webError: data.web_error ?? null,
        focusMode,
        createdAt: Date.now(),
      };

      setSessions((prev) => {
        if (activeSessionId && prev.some((s) => s.id === activeSessionId)) {
          return prev
            .map((s) =>
              s.id === activeSessionId
                ? { ...s, updatedAt: Date.now(), turns: [...s.turns, newTurn] }
                : s,
            )
            .sort((a, b) => b.updatedAt - a.updatedAt);
        }
        const created: ResearchSession = {
          id: makeId("s"),
          title: trimmed.slice(0, 56),
          updatedAt: Date.now(),
          turns: [newTurn],
        };
        setActiveSessionId(created.id);
        return [created, ...prev].slice(0, MAX_STORED_SESSIONS);
      });
      setSelectedTurnId(newTurn.id);
      setActiveCitation(null);
      setSourceFilter("all");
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

  function cycleFocus() {
    const idx = FOCUS_ORDER.indexOf(focusMode);
    setFocusMode(FOCUS_ORDER[(idx + 1) % FOCUS_ORDER.length]);
  }

  function startNewChat() {
    setActiveSessionId(null);
    setSelectedTurnId(null);
    setActiveCitation(null);
    setSourcesOpen(false);
    setErrorMsg(null);
    setQuestion("");
    setMobileSidebarOpen(false);
    inputRef.current?.focus();
  }

  function selectSession(id: string) {
    setActiveSessionId(id);
    const target = sessions.find((s) => s.id === id);
    const lastTurn = target?.turns[target.turns.length - 1] ?? null;
    setSelectedTurnId(lastTurn?.id ?? null);
    setActiveCitation(null);
    setErrorMsg(null);
    setMobileSidebarOpen(false);
  }

  function deleteSession(id: string) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
      setSelectedTurnId(null);
      setActiveCitation(null);
      setSourcesOpen(false);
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
    const slug = (activeSession?.title || "chat").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    const blob = new Blob([`# Shipment AI Chat\n\n${md}\n`], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shipment-ai-${slug || "chat"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice("Exported as Markdown.");
  }

  function renderComposer() {
    return (
      <div className="w-full space-y-2.5">
        {showAttach ? (
          <div
            className="panel-reveal rounded-2xl border p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
          >
            <div className="space-y-1.5">
              <p className="font-medium" style={{ color: "var(--fg)" }}>
                Attach file (up to {maxUploadMb} MB)
              </p>
              <input
                type="file"
                aria-label="Upload file for analysis"
                disabled={!!busy}
                onChange={handleUpload}
                className="file-clean block w-full text-xs cursor-pointer"
                style={{ color: "var(--fg-muted)" }}
              />
              <p className="text-[11px]" style={{ color: "var(--fg-muted)" }}>
                Works on the self-hosted Python backend.
              </p>
            </div>
            <form onSubmit={handleFetchUrl} className="space-y-1.5">
              <label htmlFor="composer-url" className="flex items-center gap-1.5 font-medium" style={{ color: "var(--fg)" }}>
                <IconLink size={13} />
                Read public link
              </label>
              <div className="flex gap-2">
                <input
                  id="composer-url"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://example.com/article"
                  className="flex-1 min-w-0 rounded-full border px-3 py-1.5 text-xs"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                />
                <button
                  type="submit"
                  disabled={!!busy || !urlInput.trim()}
                  className="press-btn px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
                >
                  Add
                </button>
              </div>
            </form>
            {docs.length > 0 ? (
              <div className="sm:col-span-2 flex flex-wrap gap-1.5 border-t pt-2.5" style={{ borderColor: "var(--rule)" }}>
                {docs.map((d) => (
                  <span
                    key={d.doc_id}
                    className="inline-flex items-center gap-2 rounded-full text-[11px] px-2.5 py-1 border"
                    style={{ borderColor: "var(--rule)", color: "var(--fg)", backgroundColor: "var(--bg)" }}
                  >
                    {d.filename}
                    <button
                      type="button"
                      onClick={() => handleDeleteDoc(d.doc_id)}
                      className="cursor-pointer"
                      style={{ color: "var(--fg-muted)" }}
                      aria-label={`Remove ${d.filename}`}
                    >
                      <IconClose size={11} />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="w-full">
          <SeasonalTrim enabled={seasonalEnabled} seasonOverride={currentSeason} />
          <form onSubmit={handleSubmit} className="composer-card border-2 p-3 sm:p-3.5 space-y-2.5" style={{ borderColor: "var(--ink-frame)" }}>
          <textarea
            ref={inputRef}
            rows={isEmpty ? 2 : 1}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder={isEmpty ? "How can I help today?" : "Ask a follow-up..."}
            maxLength={4000}
            className="w-full bg-transparent text-[15px] leading-relaxed resize-none focus:outline-none px-1.5 pt-0.5 max-h-40"
            style={{ color: "var(--fg)" }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setShowAttach((v) => !v);
                  setShowSettings(false);
                }}
                aria-label="Attach file or link"
                aria-expanded={showAttach}
                title="Attach file or link"
                className="tool-btn !px-2 cursor-pointer"
                data-active={showAttach}
              >
                <IconPlus size={15} />
                {docs.length > 0 ? <span className="text-[11px]">{docs.length}</span> : null}
              </button>

              <button
                type="button"
                onClick={() => setUseWebSearch((v) => !v)}
                aria-pressed={useWebSearch}
                className="tool-btn cursor-pointer"
                data-active={useWebSearch}
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: useWebSearch ? "var(--data-teal-bar)" : "var(--rule)" }}
                />
                <IconGlobe size={14} />
                <span>Search</span>
              </button>

              <button
                type="button"
                onClick={() => setUseSympy((v) => !v)}
                aria-pressed={useSympy}
                className="tool-btn cursor-pointer"
                data-active={useSympy}
              >
                <span
                  aria-hidden="true"
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: useSympy ? "var(--data-purple-bar)" : "var(--rule)" }}
                />
                <IconSigma size={14} />
                <span>Math</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={cycleFocus}
                title="Switch reply length"
                className="tool-btn capitalize cursor-pointer hidden sm:inline-flex"
              >
                {focusMode}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSettings((v) => !v);
                  setShowAttach(false);
                }}
                aria-label="Model settings"
                title="Model settings"
                className="tool-btn !px-2 cursor-pointer"
                data-active={showSettings}
              >
                <IconSliders size={14} />
              </button>
              <button
                type="submit"
                disabled={!!busy || !question.trim()}
                aria-label="Send message"
                className="manga-btn inline-flex items-center justify-center w-8 h-8 rounded-xl cursor-pointer shrink-0"
                style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
              >
                <IconArrowUp size={16} />
              </button>
            </div>
          </div>
          </form>
        </div>
      </div>
    );
  }

  function renderSidebarContent() {
    return (
      <div className="flex flex-col h-full px-3 py-3 gap-3">
        {/* Brand row */}
        <div className="flex items-center justify-between px-1.5">
          <Link href="/" className="flex items-center gap-2.5 min-w-0 press-btn">
            <span className="logo-plate inline-flex items-center justify-center p-1 shrink-0">
              <ShipmentMark size={20} className="block" />
            </span>
            <span className="text-[14px] font-semibold tracking-[-0.02em] truncate" style={{ color: "var(--fg)" }}>
              Shipment AI
            </span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setMobileSidebarOpen(false);
              if (typeof window !== "undefined" && window.innerWidth >= 1024) setSidebarOpen(false);
            }}
            aria-label="Collapse sidebar"
            className="press-btn p-1.5 rounded-lg cursor-pointer"
            style={{ color: "var(--fg-muted)" }}
          >
            <IconPanelLeft size={16} />
          </button>
        </div>

        {/* Primary New Chat button */}
        <button
          type="button"
          onClick={startNewChat}
          className="sidebar-row border cursor-pointer"
          style={{
            borderColor: "var(--rule)",
            backgroundColor: isEmpty ? "var(--surface-active)" : "var(--surface)",
            color: "var(--fg)",
          }}
        >
          <IconPlus size={15} />
          <span>New chat</span>
        </button>

        {/* Quiet navigation links */}
        <nav aria-label="Workspace" className="space-y-0.5">
          <div
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border"
            style={{ borderColor: "transparent", backgroundColor: "transparent" }}
          >
            <IconSearch size={14} className="shrink-0 opacity-70" />
            <input
              type="search"
              value={chatFilter}
              onChange={(e) => setChatFilter(e.target.value)}
              placeholder="Search chats"
              aria-label="Search saved chats"
              className="w-full bg-transparent text-[12.5px] focus:outline-none"
              style={{ color: "var(--fg)" }}
            />
          </div>
          <Link href="/chat" className="sidebar-row">
            <IconLab size={15} />
            <span>Lab</span>
          </Link>
          <Link href="/cli" className="sidebar-row">
            <IconTerminal size={15} />
            <span>CLI</span>
          </Link>
          <Link href="/model-card" className="sidebar-row">
            <IconDoc size={15} />
            <span>Model card</span>
          </Link>
        </nav>

        {/* Saved Chats List */}
        <div className="flex-1 min-h-0 flex flex-col pt-2 border-t" style={{ borderColor: "var(--rule)" }}>
          <p className="px-2.5 pb-1.5 text-[11px] font-medium" style={{ color: "var(--fg-muted)" }}>
            Chats
          </p>
          <div className="flex-1 overflow-y-auto rail-scroll space-y-0.5 pr-0.5">
            {filteredSessions.length === 0 ? (
              <p className="px-2.5 py-2 text-[12px]" style={{ color: "var(--fg-muted)" }}>
                {sessions.length === 0 ? "No chats yet." : "No matches."}
              </p>
            ) : (
              filteredSessions.map((s) => {
                const isActive = s.id === activeSessionId;
                return (
                  <div key={s.id} className="group relative">
                    <button
                      type="button"
                      onClick={() => selectSession(s.id)}
                      data-active={isActive}
                      className="sidebar-row pr-8 text-left cursor-pointer"
                    >
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: isActive ? "var(--data-teal-bar)" : "var(--rule)" }}
                      />
                      <span className="truncate flex-1">{s.title}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSession(s.id)}
                      aria-label={`Delete ${s.title}`}
                      className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      <IconTrash size={13} />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Bottom footer chip */}
        <div className="pt-2.5 border-t flex items-center justify-between gap-2" style={{ borderColor: "var(--rule)" }}>
          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            className="flex-1 min-w-0 flex items-center gap-2.5 px-2 py-1.5 rounded-xl text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer"
          >
            <span
              className="w-8 h-8 rounded-full overflow-hidden border inline-flex items-center justify-center shrink-0"
              style={{ borderColor: "var(--ink-frame)", backgroundColor: "var(--surface-active)" }}
            >
              <img src="/assets/ambassador.png" alt="Shipment AI" className="w-full h-full object-cover object-top scale-[1.55] translate-y-1.5" />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block text-[12px] font-medium truncate" style={{ color: "var(--fg)" }}>
                {shortModel}
              </span>
              <span className="block text-[10.5px] truncate" style={{ color: "var(--fg-muted)" }}>
                {searchEngine === "tavily" ? "Tavily Search" : "Free HTTPS"}
              </span>
            </span>
          </button>
          <ThemeToggle compact />
        </div>
      </div>
    );
  }

  function renderSourcesDrawer() {
    const items = inspectedTurn?.webResults ?? [];
    const recent = items.filter((w) => w.category === "recent");
    const ref = items.filter((w) => w.category !== "recent");
    const visible = sourceFilter === "recent" ? recent : sourceFilter === "reference" ? ref : items;

    return (
      <div className="flex flex-col h-full p-3.5 gap-3">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center gap-2">
            <IconSources size={15} />
            <span className="text-[13px] font-semibold" style={{ color: "var(--fg)" }}>
              Sources ({items.length})
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSourcesOpen(false)}
            aria-label="Close sources"
            className="press-btn p-1.5 rounded-lg cursor-pointer"
            style={{ color: "var(--fg-muted)" }}
          >
            <IconClose size={15} />
          </button>
        </div>

        {items.length > 0 ? (
          <>
            <div className="flex items-center gap-1 p-1 rounded-xl border" style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}>
              {(
                [
                  ["all", `All (${items.length})`],
                  ["recent", `News (${recent.length})`],
                  ["reference", `Web (${ref.length})`],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSourceFilter(id)}
                  className="flex-1 py-1.5 rounded-lg text-[11.5px] font-medium cursor-pointer transition-colors"
                  style={{
                    backgroundColor: sourceFilter === id ? "var(--surface-active)" : "transparent",
                    color: sourceFilter === id ? "var(--fg)" : "var(--fg-muted)",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto rail-scroll space-y-2 pr-0.5">
              {visible.length === 0 ? (
                <p className="px-2 py-6 text-xs" style={{ color: "var(--fg-muted)" }}>
                  No sources in this filter.
                </p>
              ) : (
                <ul>
                  {visible.map((w, i) => {
                    const citNum = w.citation_index ?? i + 1;
                    const highlighted = activeCitation === citNum && inspectedTurn?.id === selectedTurnId;
                    return (
                      <li
                        key={w.url}
                        ref={(el) => {
                          if (!inspectedTurn) return;
                          const k = `${inspectedTurn.id}-${citNum}`;
                          if (el) sourceRefs.current.set(k, el);
                          else sourceRefs.current.delete(k);
                        }}
                        data-highlighted={highlighted}
                        onMouseEnter={() => {
                          if (inspectedTurn) {
                            setSelectedTurnId(inspectedTurn.id);
                            setActiveCitation(citNum);
                          }
                        }}
                        className="evidence-row p-3 mb-1.5 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-data text-[10px]">
                          <span className="font-semibold" style={{ color: "var(--data-teal-text)" }}>
                            [{citNum}]
                          </span>
                          <span className="truncate flex-1" style={{ color: "var(--fg-muted)" }}>
                            {w.source}
                          </span>
                          <span className="shrink-0" style={{ color: tierColor(w.safety_tier) }}>
                            {w.safety_label || "HTTPS"}
                          </span>
                        </div>
                        <a
                          href={w.url}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                          className="group flex items-start justify-between gap-1.5 text-[12.5px] font-medium leading-snug hover:underline underline-offset-2"
                          style={{ color: "var(--fg)" }}
                        >
                          <span className="line-clamp-2">{w.location}</span>
                          <IconExternal size={11} className="shrink-0 mt-0.5 opacity-60 group-hover:opacity-100" />
                        </a>
                        {w.published_at ? (
                          <p className="font-mono-data text-[10px]" style={{ color: "var(--data-purple-text)" }}>
                            {w.published_at}
                          </p>
                        ) : null}
                        <p className="text-[11.5px] leading-relaxed line-clamp-3 break-words" style={{ color: "var(--fg-muted)" }}>
                          {w.text}
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </>
        ) : (
          <p className="px-2 py-4 text-xs leading-relaxed" style={{ color: "var(--fg-muted)" }}>
            Send a search question to inspect ranked HTTPS links here.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="h-dvh flex overflow-hidden relative">
      {/* Desktop Collapsible Left Sidebar */}
      {sidebarOpen ? (
        <aside
          aria-label="Chats sidebar"
          className="hidden lg:block w-[258px] shrink-0 border-r h-full"
          style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
        >
          {renderSidebarContent()}
        </aside>
      ) : null}

      {/* Mobile Left Slide-over Sidebar */}
      {mobileSidebarOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          style={{ backgroundColor: "rgba(20, 18, 36, 0.45)" }}
          onClick={() => setMobileSidebarOpen(false)}
        >
          <aside
            aria-label="Chats sidebar"
            className="drawer-left w-[272px] max-w-[82vw] h-full border-r"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {renderSidebarContent()}
          </aside>
        </div>
      ) : null}

      {/* Main Open Canvas */}
      <div className="flex-1 min-w-0 flex flex-col h-full relative">
        {/* Minimal floating top bar */}
        <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.innerWidth >= 1024) setSidebarOpen((v) => !v);
                else setMobileSidebarOpen((v) => !v);
              }}
              aria-label="Toggle sidebar"
              className={`press-btn p-2 rounded-lg cursor-pointer ${sidebarOpen ? "lg:hidden" : ""}`}
              style={{ color: "var(--fg-muted)" }}
            >
              <IconPanelLeft size={16} />
            </button>
            {!isEmpty ? (
              <span className="text-[13px] font-medium truncate" style={{ color: "var(--fg-muted)" }}>
                {activeSession?.title || ""}
              </span>
            ) : (
              <span
                className="text-[11.5px] font-medium px-3 py-1 rounded-full border hidden sm:inline-flex items-center gap-1.5"
                style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)", color: "var(--fg-muted)" }}
              >
                <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: searchEngine === "tavily" ? "var(--data-teal-bar)" : "var(--data-purple-bar)" }} />
                {engineLabel} · Not a logistics product
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {turns.length > 0 ? (
              <button
                type="button"
                onClick={exportMarkdown}
                aria-label="Export chat as Markdown"
                title="Export chat as Markdown"
                className="tool-btn border !border-[var(--rule)] cursor-pointer"
                style={{ backgroundColor: "var(--surface)" }}
              >
                <IconDownload size={13} />
                <span className="hidden sm:inline">Export</span>
              </button>
            ) : null}
            {(inspectedTurn?.webResults.length ?? 0) > 0 ? (
              <button
                type="button"
                onClick={() => setSourcesOpen((v) => !v)}
                className="tool-btn border !border-[var(--rule)] cursor-pointer"
                data-active={sourcesOpen}
                style={{ backgroundColor: "var(--surface)" }}
              >
                <IconSources size={14} />
                <span>Sources ({inspectedTurn?.webResults.length ?? 0})</span>
              </button>
            ) : null}
          </div>
        </header>

        {/* Settings modal popover */}
        {showSettings ? (
          <div className="px-4 pb-2 shrink-0">
            <div
              className="panel-reveal mx-auto max-w-[720px] rounded-2xl border p-4 sm:p-5 space-y-4 text-xs"
              style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold" style={{ color: "var(--fg)" }}>
                  Model settings
                </span>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  aria-label="Close settings"
                  className="press-btn p-1 rounded-lg cursor-pointer"
                  style={{ color: "var(--fg-muted)" }}
                >
                  <IconClose size={14} />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1">
                  <label htmlFor="provider-select" className="block font-medium" style={{ color: "var(--fg-muted)" }}>
                    Provider
                  </label>
                  <select
                    id="provider-select"
                    value={selectedProvider}
                    onChange={(e) => {
                      setSelectedProvider(e.target.value);
                      setCustomModel("");
                    }}
                    className="w-full rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                  >
                    <option value="auto">Auto (Free Workers AI / first key)</option>
                    {catalog.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}{p.env_configured && p.id !== "zero_key_local" ? " (ready)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <label htmlFor="model-input" className="block font-medium" style={{ color: "var(--fg-muted)" }}>
                    Model ID
                  </label>
                  <input
                    id="model-input"
                    type="text"
                    value={customModel}
                    onChange={(e) => setCustomModel(e.target.value)}
                    placeholder={activeCatItem?.default_model || "Default model"}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono-data"
                    style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                  />
                </div>
              </div>

              {activeCatItem && activeCatItem.presets.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span style={{ color: "var(--fg-muted)" }}>Quick models</span>
                    {selectedProvider === "openrouter" ? (
                      <button
                        type="button"
                        onClick={handleLoadOpenRouterModels}
                        disabled={loadingOr}
                        className="press-btn text-xs underline underline-offset-2 cursor-pointer"
                        style={{ color: "var(--action-text)" }}
                      >
                        {loadingOr ? "Loading..." : "Load OpenRouter catalog"}
                      </button>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {activeCatItem.presets.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setCustomModel(m.id)}
                        className="pill-btn !py-1 !px-3 !text-[11.5px] cursor-pointer"
                        style={{
                          borderColor: customModel === m.id ? "var(--data-teal-bar)" : undefined,
                          color: customModel === m.id ? "var(--fg)" : undefined,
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
                  className="w-full rounded-xl border px-3 py-2 text-xs font-mono-data"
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
                  <label htmlFor="session-key" className="block font-medium" style={{ color: "var(--fg-muted)" }}>
                    Session API key (stays in memory only)
                  </label>
                  <input
                    id="session-key"
                    type="password"
                    autoComplete="off"
                    value={sessionApiKey}
                    onChange={(e) => setSessionApiKey(e.target.value)}
                    placeholder={`Enter ${activeCatItem?.env_key || "key"}`}
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono-data"
                    style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
                <div className="space-y-1.5">
                  <div className="flex justify-between font-mono-data text-[11px]">
                    <label htmlFor="ast-temp" style={{ color: "var(--fg-muted)" }}>Temperature</label>
                    <span style={{ color: "var(--data-teal-text)" }}>{temperature.toFixed(2)}</span>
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
                  <div className="flex justify-between font-mono-data text-[11px]">
                    <label htmlFor="ast-maxtok" style={{ color: "var(--fg-muted)" }}>Max tokens</label>
                    <span style={{ color: "var(--data-purple-text)" }}>{maxTokens}</span>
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
              <div className="flex items-center justify-between pt-2 border-t" style={{ borderColor: "var(--rule)" }}>
                <span style={{ color: "var(--fg-muted)" }}>
                  Seasonal chatbox trim ({SEASON_META[currentSeason].label})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !seasonalEnabled;
                    setSeasonalEnabled(next);
                    try {
                      window.localStorage.setItem("shipment-seasonal-trim", next ? "on" : "off");
                    } catch {
                      // ignore
                    }
                  }}
                  aria-pressed={seasonalEnabled}
                  className="pill-btn !py-1 !px-3 !text-[11px] cursor-pointer"
                  style={{
                    borderColor: seasonalEnabled ? "var(--data-teal-bar)" : undefined,
                    color: seasonalEnabled ? "var(--fg)" : "var(--fg-muted)",
                  }}
                >
                  {seasonalEnabled ? "On" : "Off"}
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Centered Empty State vs Active Reading Stream */}
        {isEmpty ? (
          <main className="flex-1 flex flex-col items-center justify-center px-4 pb-12">
            <div className="page-settle w-full max-w-[680px] space-y-6">
              {errorMsg ? (
                <p
                  role="alert"
                  className="rounded-xl border px-4 py-2.5 text-sm"
                  style={{ borderColor: "var(--err-border)", backgroundColor: "var(--err-bg)", color: "var(--err-fg)" }}
                >
                  {errorMsg}
                </p>
              ) : null}

              <div className="flex items-center justify-center gap-3.5 text-center">
                <div
                  className="w-12 h-12 rounded-2xl border-2 overflow-hidden shrink-0"
                  style={{ borderColor: "var(--ink-frame)", backgroundColor: "var(--surface-active)" }}
                >
                  <img
                    src="/assets/ambassador.png"
                    alt="Shipment AI mascot"
                    className="w-full h-full object-cover object-top scale-[1.8] translate-y-2.5"
                  />
                </div>
                <h1
                  className="font-display text-2xl sm:text-[34px] uppercase tracking-[-0.02em] leading-tight"
                  style={{ color: "var(--fg)" }}
                >
                  How can I help?
                </h1>
              </div>

              {renderComposer()}

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                {STARTER_PROMPTS.map((sp, i) => (
                  <button
                    key={sp.label}
                    type="button"
                    onClick={() => void runQuery(sp.query, { web: sp.web, stem: sp.stem })}
                    className={`pill-btn page-settle cursor-pointer stagger-${i + 1}`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: sp.stem ? "var(--data-purple-bar)" : "var(--data-teal-bar)" }}
                    />
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>
          </main>
        ) : (
          <>
            <main className="flex-1 min-h-0 overflow-y-auto rail-scroll">
              <div className="mx-auto w-full max-w-[720px] px-4 sm:px-6 pt-5 pb-20 space-y-8">
                {toast ? (
                  <p
                    className="panel-reveal inline-flex items-center gap-2 rounded-full border px-3.5 py-1 text-xs"
                    style={{ borderColor: "var(--data-teal-bar)", color: "var(--data-teal-text)", backgroundColor: "var(--surface)" }}
                  >
                    <IconCheck size={12} />
                    {toast}
                  </p>
                ) : null}

                {errorMsg ? (
                  <p
                    role="alert"
                    className="panel-reveal rounded-xl border px-4 py-2.5 text-sm"
                    style={{ borderColor: "var(--err-border)", backgroundColor: "var(--err-bg)", color: "var(--err-fg)" }}
                  >
                    {errorMsg}
                  </p>
                ) : null}

                {turns.map((turn) => {
                  const isInspected = inspectedTurn?.id === turn.id;
                  return (
                    <article
                      key={turn.id}
                      onClick={() => setSelectedTurnId(turn.id)}
                      className="panel-reveal space-y-4"
                    >
                      {/* Clean rounded user bubble */}
                      <div className="flex justify-end">
                        <div
                          className="max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px] leading-relaxed"
                          style={{ backgroundColor: "var(--surface-subtle)", color: "var(--fg)" }}
                        >
                          {turn.question}
                        </div>
                      </div>

                      {/* Assistant reply directly on open canvas */}
                      <div className="space-y-4 pl-0.5">
                        {turn.stemResult && turn.stemResult.ok ? (
                          <div
                            className="rounded-xl border border-l-[3px] px-4 py-3 space-y-1"
                            style={{
                              borderColor: "var(--rule)",
                              borderLeftColor: "var(--data-purple-bar)",
                              backgroundColor: "var(--surface)",
                            }}
                          >
                            <p className="font-mono-data text-[10.5px] uppercase tracking-wider" style={{ color: "var(--data-purple-text)" }}>
                              Exact · {turn.stemResult.kind.replace(/_/g, " ")}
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

                        <AnswerRenderer
                          answer={turn.answer}
                          sources={turn.webResults}
                          activeCitation={isInspected ? activeCitation : null}
                          onSelectCitation={(n) => handleSelectCitation(turn.id, n)}
                        />

                        {turn.webError ? (
                          <p className="text-xs" style={{ color: "var(--fg-muted)" }}>
                            Note: {turn.webError}
                          </p>
                        ) : null}

                        {turn.citations.length > 0 ? (
                          <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--rule)" }}>
                            <p className="text-xs font-medium" style={{ color: "var(--data-purple-text)" }}>
                              Document citations ({turn.citations.length})
                            </p>
                            <ul className="space-y-2 text-xs">
                              {turn.citations.map((c) => (
                                <li
                                  key={`${c.doc_id}-${c.chunk_index}`}
                                  className="rounded-xl border px-3 py-2"
                                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface)" }}
                                >
                                  <span className="font-mono-data" style={{ color: "var(--data-teal-text)" }}>
                                    {c.source} · {c.location}
                                  </span>
                                  <p className="mt-1 leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                                    {c.text}
                                  </p>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null}

                        {/* Quiet action row */}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void copyTurn(turn);
                            }}
                            className="tool-btn !py-1.5 !px-2.5 cursor-pointer"
                          >
                            {copiedTurnId === turn.id ? <IconCheck size={13} /> : <IconCopy size={13} />}
                            <span>{copiedTurnId === turn.id ? "Copied" : "Copy"}</span>
                          </button>
                          {turn.webResults.length > 0 ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTurnId(turn.id);
                                setSourceFilter("all");
                                setSourcesOpen(true);
                              }}
                              className="tool-btn !py-1.5 !px-2.5 cursor-pointer"
                            >
                              <IconSources size={13} />
                              <span>{turn.webResults.length} sources</span>
                            </button>
                          ) : null}
                          <span className="text-[11px] ml-auto" style={{ color: "var(--fg-muted)" }}>
                            {turn.provider?.label ?? ""}
                          </span>
                        </div>

                        {/* Soft follow-up pills */}
                        {turn.followUps.length > 0 ? (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {turn.followUps.map((fq) => (
                              <button
                                key={fq}
                                type="button"
                                disabled={!!busy}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void runQuery(fq);
                                }}
                                className="pill-btn !text-[12px] text-left cursor-pointer"
                              >
                                <span>{fq}</span>
                                <IconArrowRight size={12} className="shrink-0 opacity-60" />
                              </button>
                            ))}
                          </div>
                        ) : null}
                      </div>
                    </article>
                  );
                })}

                {pendingQuestion ? (
                  <section className="panel-reveal space-y-4">
                    <div className="flex justify-end">
                      <div
                        className="max-w-[85%] rounded-2xl px-4 py-2.5 text-[15px]"
                        style={{ backgroundColor: "var(--surface-subtle)", color: "var(--fg)" }}
                      >
                        {pendingQuestion}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 pl-1 text-xs" style={{ color: "var(--fg-muted)" }}>
                      <span className="flex items-center gap-1">
                        <span className="meter-bar" />
                        <span className="meter-bar" />
                        <span className="meter-bar" />
                      </span>
                      <span>{useWebSearch ? `Searching ${engineLabel}...` : "Thinking..."}</span>
                    </div>
                  </section>
                ) : null}

                <div ref={endRef} />
              </div>
            </main>

            {/* Bottom Docked Composer */}
            <div className="shrink-0 px-3 sm:px-6 pt-2 pb-3.5">
              <div className="mx-auto w-full max-w-[720px]">{renderComposer()}</div>
              <p className="text-center text-[11px] pt-2" style={{ color: "var(--fg-muted)" }}>
                Shipment AI can make mistakes. Check inline links for important facts.
              </p>
            </div>
          </>
        )}
      </div>

      {/* Desktop Right Slide-in Sources Panel */}
      {sourcesOpen ? (
        <aside
          aria-label="Sources"
          className="hidden xl:block w-[320px] shrink-0 border-l h-full drawer-right"
          style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
        >
          {renderSourcesDrawer()}
        </aside>
      ) : null}

      {/* Mobile/Tablet Right Slide-over Sources Drawer */}
      {sourcesOpen ? (
        <div
          className="fixed inset-0 z-40 flex justify-end xl:hidden"
          style={{ backgroundColor: "rgba(20, 18, 36, 0.45)" }}
          onClick={() => setSourcesOpen(false)}
        >
          <aside
            className="drawer-right w-full max-w-sm h-full border-l"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {renderSourcesDrawer()}
          </aside>
        </div>
      ) : null}
    </div>
  );
}
