"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { AnswerRenderer, type SourceItem } from "@/components/AnswerRenderer";
import {
  IconArrowRight,
  IconArrowUp,
  IconCheck,
  IconClip,
  IconClose,
  IconCopy,
  IconDownload,
  IconExternal,
  IconGlobe,
  IconLink,
  IconPanelLeft,
  IconPanelRight,
  IconPlus,
  IconSearch,
  IconSigma,
  IconSliders,
  IconTrash,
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

const RESEARCH_BRIEFS = [
  { index: "01", domain: "NEWS", query: "latest AI news 2026", pipeline: "Tavily + citations", useWeb: true, useStem: false },
  { index: "02", domain: "GAMING", query: "best Elden Ring builds", pipeline: "Multi-site web", useWeb: true, useStem: false },
  { index: "03", domain: "ALGEBRA", query: "solve 3*x^2 - 12 = 0", pipeline: "Exact roots + steps", useWeb: false, useStem: true },
  { index: "04", domain: "CHEM", query: "molar mass Ca(OH)2", pipeline: "Element breakdown", useWeb: false, useStem: true },
];

function makeId(prefix: string) {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function tierColor(tier?: string) {
  if (tier === "official") return "var(--data-teal-text)";
  if (tier === "gaming") return "var(--action-text)";
  if (tier === "reference") return "var(--data-purple-text)";
  return "var(--fg-muted)";
}

function formatShortDate(ts: number) {
  try {
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  } catch {
    return "";
  }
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

  // Local session ledger
  const [sessions, setSessions] = useState<ResearchSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [ledgerFilter, setLedgerFilter] = useState("");
  const [hydrated, setHydrated] = useState(false);

  // Workbench panes
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);

  // Active plate & citation cross-highlight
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

  // Provider configuration (session memory only for API keys)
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
  const readingEndRef = useRef<HTMLDivElement | null>(null);
  const evidenceRefs = useRef<Map<string, HTMLLIElement>>(new Map());

  const activeSession = useMemo(
    () => sessions.find((s) => s.id === activeSessionId) ?? null,
    [sessions, activeSessionId],
  );
  const turns = activeSession?.turns ?? [];

  const inspectedTurn = useMemo(() => {
    if (turns.length === 0) return null;
    if (selectedTurnId) {
      const hit = turns.find((t) => t.id === selectedTurnId);
      if (hit) return hit;
    }
    return turns[turns.length - 1];
  }, [turns, selectedTurnId]);

  const filteredSessions = useMemo(() => {
    const q = ledgerFilter.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter(
      (s) => s.title.toLowerCase().includes(q) || s.turns.some((t) => t.question.toLowerCase().includes(q)),
    );
  }, [sessions, ledgerFilter]);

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
    const stored = loadSessions();
    setSessions(stored);
    setHydrated(true);
    void refreshStatus();
  }, []);

  useEffect(() => {
    if (hydrated) saveSessions(sessions);
  }, [sessions, hydrated]);

  // Keyboard shortcuts: Cmd/Ctrl+K focus composer, Escape closes overlays
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
      } else if (e.key === "Escape") {
        setShowSettings(false);
        setShowAttach(false);
        setMobileLeftOpen(false);
        setMobileRightOpen(false);
        setActiveCitation(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (turns.length > 0 || pendingQuestion) {
      readingEndRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, [turns.length, pendingQuestion]);

  function showNotice(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2400);
  }

  const activeCatItem = catalog.find((c) => c.id === selectedProvider) ?? null;

  function handleSelectCitation(turnId: string, idx: number, openMobileDrawer: boolean) {
    setSelectedTurnId(turnId);
    setActiveCitation(idx);
    if (openMobileDrawer && typeof window !== "undefined" && window.innerWidth < 1280) {
      setMobileRightOpen(true);
    } else if (typeof window !== "undefined" && window.innerWidth >= 1280) {
      setRightOpen(true);
    }
    const el = evidenceRefs.current.get(`${turnId}-${idx}`);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
        if (activeSessionId) {
          const exists = prev.some((s) => s.id === activeSessionId);
          if (exists) {
            return prev
              .map((s) =>
                s.id === activeSessionId
                  ? { ...s, updatedAt: Date.now(), turns: [...s.turns, newTurn] }
                  : s,
              )
              .sort((a, b) => b.updatedAt - a.updatedAt);
          }
        }
        const created: ResearchSession = {
          id: makeId("s"),
          title: trimmed.slice(0, 60),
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

  function startNewSession() {
    setActiveSessionId(null);
    setSelectedTurnId(null);
    setActiveCitation(null);
    setErrorMsg(null);
    setQuestion("");
    setMobileLeftOpen(false);
    inputRef.current?.focus();
  }

  function selectSession(id: string) {
    setActiveSessionId(id);
    const target = sessions.find((s) => s.id === id);
    const lastTurn = target?.turns[target.turns.length - 1] ?? null;
    setSelectedTurnId(lastTurn?.id ?? null);
    setActiveCitation(null);
    setErrorMsg(null);
    setMobileLeftOpen(false);
  }

  function deleteSession(id: string) {
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      setActiveSessionId(null);
      setSelectedTurnId(null);
      setActiveCitation(null);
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
        return `## §${String(i + 1).padStart(2, "0")} ${t.question}\n\n${t.answer}${srcs}`;
      })
      .join("\n\n---\n\n");
    const slug = (activeSession?.title || "session").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
    const blob = new Blob([`# Shipment AI Research Ledger\n\n${md}\n`], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `shipment-ai-${slug || "session"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showNotice("Exported ledger as Markdown.");
  }

  const engineShort = searchEngine === "tavily" ? "TAVILY" : "MULTI-SRC";
  const engineLabel = searchEngine === "tavily" ? "Tavily Search" : "Multi-source HTTPS";

  function renderLedgerContent() {
    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b" style={{ borderColor: "var(--rule)" }}>
          <span className="font-mono-data text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--fg-muted)" }}>
            Ledger ({sessions.length})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={startNewSession}
              className="press-btn inline-flex items-center gap-1 px-2 py-1 border font-mono-data text-[10px] uppercase tracking-wider cursor-pointer"
              style={{ borderColor: "var(--rule-strong)", color: "var(--action-text)" }}
            >
              <IconPlus size={11} />
              New
            </button>
            <button
              type="button"
              onClick={() => setMobileLeftOpen(false)}
              aria-label="Close session ledger"
              className="press-btn lg:hidden p-1 cursor-pointer"
              style={{ color: "var(--fg-muted)" }}
            >
              <IconClose size={13} />
            </button>
          </div>
        </div>

        {sessions.length >= 2 ? (
          <div className="px-3 py-2 border-b" style={{ borderColor: "var(--rule)" }}>
            <div className="flex items-center gap-2 px-2 py-1 border" style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}>
              <IconSearch size={11} />
              <input
                type="search"
                value={ledgerFilter}
                onChange={(e) => setLedgerFilter(e.target.value)}
                placeholder="Filter sessions..."
                aria-label="Filter saved sessions"
                className="w-full bg-transparent text-[11px] font-mono-data focus:outline-none"
                style={{ color: "var(--fg)" }}
              />
            </div>
          </div>
        ) : null}

        <div className="flex-1 overflow-y-auto rail-scroll">
          {filteredSessions.length === 0 ? (
            <div className="px-4 py-6 space-y-1.5">
              <p className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                {sessions.length === 0 ? "No saved sessions yet." : "No matching sessions."}
              </p>
              <p className="text-[11px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                {sessions.length === 0
                  ? "Queries stay stored locally in your browser. Zero cloud tracking."
                  : "Clear the filter to view your ledger."}
              </p>
            </div>
          ) : (
            <ul>
              {filteredSessions.map((s) => {
                const isActive = s.id === activeSessionId;
                return (
                  <li
                    key={s.id}
                    className="group relative border-b transition-colors"
                    style={{
                      borderColor: "var(--rule)",
                      borderLeftWidth: "2px",
                      borderLeftColor: isActive ? "var(--data-teal-bar)" : "transparent",
                      backgroundColor: isActive ? "var(--surface-active)" : "transparent",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => selectSession(s.id)}
                      className="w-full text-left px-3.5 py-2.5 pr-8 space-y-1 cursor-pointer"
                    >
                      <p className="text-[12.5px] font-medium truncate leading-snug" style={{ color: "var(--fg)" }}>
                        {s.title}
                      </p>
                      <div className="flex items-center justify-between font-mono-data text-[10px]" style={{ color: "var(--fg-muted)" }}>
                        <span>{String(s.turns.length).padStart(2, "0")} plates</span>
                        <span>{formatShortDate(s.updatedAt)}</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteSession(s.id)}
                      aria-label={`Delete session ${s.title}`}
                      className="absolute right-2 top-3 p-1 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      <IconTrash size={12} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Bottom system spec readout */}
        <div
          className="px-3.5 py-3 border-t space-y-1.5 font-mono-data text-[10px]"
          style={{ borderColor: "var(--rule)", color: "var(--fg-muted)" }}
        >
          <div className="flex items-center justify-between">
            <span>SEARCH</span>
            <span style={{ color: searchEngine === "tavily" ? "var(--data-teal-text)" : "var(--fg)" }}>{engineShort}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>ENGINE</span>
            <span className="truncate">{provider?.mode === "workers_ai" ? "WORKERS AI" : provider?.mode?.toUpperCase() || "AUTO"}</span>
          </div>
          <div className="pt-1 border-t text-[9.5px] uppercase tracking-wider" style={{ borderColor: "var(--rule)" }}>
            Not a logistics product
          </div>
        </div>
      </div>
    );
  }

  function renderEvidenceContent() {
    const items = inspectedTurn?.webResults ?? [];
    const recent = items.filter((w) => w.category === "recent");
    const ref = items.filter((w) => w.category !== "recent");
    const visible = sourceFilter === "recent" ? recent : sourceFilter === "reference" ? ref : items;
    const plateNum = inspectedTurn ? turns.findIndex((t) => t.id === inspectedTurn.id) + 1 : 0;

    return (
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-3.5 py-2.5 border-b" style={{ borderColor: "var(--rule)" }}>
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono-data text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--fg-muted)" }}>
              Evidence
            </span>
            {plateNum > 0 ? (
              <span
                className="font-mono-data text-[10px] px-1.5 py-0.5 border"
                style={{ borderColor: "var(--data-teal-bar)", color: "var(--data-teal-text)" }}
              >
                §{String(plateNum).padStart(2, "0")}
              </span>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono-data text-[10px]" style={{ color: "var(--fg-muted)" }}>
              {items.length} HTTPS
            </span>
            <button
              type="button"
              onClick={() => {
                setMobileRightOpen(false);
                if (typeof window !== "undefined" && window.innerWidth >= 1280) setRightOpen(false);
              }}
              aria-label="Close evidence panel"
              className="press-btn p-0.5 cursor-pointer"
              style={{ color: "var(--fg-muted)" }}
            >
              <IconClose size={13} />
            </button>
          </div>
        </div>

        {items.length > 0 ? (
          <>
            <div className="grid grid-cols-3 border-b font-mono-data text-[10px]" style={{ borderColor: "var(--rule)" }}>
              {(
                [
                  ["all", `All (${items.length})`],
                  ["recent", `News (${recent.length})`],
                  ["reference", `Ref (${ref.length})`],
                ] as const
              ).map(([id, label], idx) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSourceFilter(id)}
                  className={`py-2 cursor-pointer transition-colors ${idx > 0 ? "border-l" : ""}`}
                  style={{
                    borderColor: "var(--rule)",
                    backgroundColor: sourceFilter === id ? "var(--surface)" : "transparent",
                    color: sourceFilter === id ? "var(--fg)" : "var(--fg-muted)",
                    fontWeight: sourceFilter === id ? 600 : 400,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto rail-scroll">
              {visible.length === 0 ? (
                <p className="px-4 py-6 font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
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
                          if (el) evidenceRefs.current.set(k, el);
                          else evidenceRefs.current.delete(k);
                        }}
                        data-highlighted={highlighted}
                        onMouseEnter={() => {
                          if (inspectedTurn) {
                            setSelectedTurnId(inspectedTurn.id);
                            setActiveCitation(citNum);
                          }
                        }}
                        className="evidence-row border-b px-3.5 py-3 space-y-1.5"
                        style={{ borderBottomColor: "var(--rule)" }}
                      >
                        <div className="flex items-center justify-between gap-2 font-mono-data text-[10px]">
                          <span className="font-semibold" style={{ color: highlighted ? "var(--data-teal-text)" : "var(--action-text)" }}>
                            [{citNum}]
                          </span>
                          <span className="truncate flex-1" style={{ color: "var(--fg-muted)" }}>
                            {w.source}
                          </span>
                          <span className="shrink-0 uppercase tracking-wider text-[9px]" style={{ color: tierColor(w.safety_tier) }}>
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
                          <p className="font-mono-data text-[9.5px]" style={{ color: "var(--data-purple-text)" }}>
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
          <div className="p-4 space-y-5 text-xs">
            <div className="space-y-1.5">
              <p className="font-mono-data text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--data-teal-text)" }}>
                Verification Protocol
              </p>
              <p className="leading-relaxed text-[12px]" style={{ color: "var(--fg-muted)" }}>
                Every web response populates this live ledger with ranked HTTPS-only sources. Hover or click any inline{" "}
                <span className="cite-chip">1</span> marker to highlight its exact origin here.
              </p>
            </div>
            <dl className="space-y-2.5 border-t pt-3 font-mono-data text-[10.5px]" style={{ borderColor: "var(--rule)" }}>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--fg-muted)" }}>Search</dt>
                <dd style={{ color: "var(--fg)" }}>{engineLabel}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--fg-muted)" }}>Transport</dt>
                <dd style={{ color: "var(--data-teal-text)" }}>HTTPS verified</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--fg-muted)" }}>Math solver</dt>
                <dd style={{ color: "var(--data-purple-text)" }}>Zero-eval exact</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt style={{ color: "var(--fg-muted)" }}>Escaping</dt>
                <dd style={{ color: "var(--fg)" }}>Pure React DOM</dd>
              </div>
            </dl>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="h-dvh flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg)" }}>
      <SiteHeader active="assistant" fluid />

      <div className="flex-1 min-h-0 flex relative">
        {/* Desktop Left Session Ledger */}
        {leftOpen ? (
          <aside
            aria-label="Research session ledger"
            className="hidden lg:block w-[252px] shrink-0 border-r h-full"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
          >
            {renderLedgerContent()}
          </aside>
        ) : null}

        {/* Mobile Left Slide-over Ledger */}
        {mobileLeftOpen ? (
          <div
            className="fixed inset-0 z-40 flex lg:hidden"
            style={{ backgroundColor: "rgba(23, 20, 38, 0.45)" }}
            onClick={() => setMobileLeftOpen(false)}
          >
            <aside
              className="drawer-left w-[272px] max-w-[82vw] h-full border-r"
              style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface-rail)" }}
              onClick={(e) => e.stopPropagation()}
            >
              {renderLedgerContent()}
            </aside>
          </div>
        ) : null}

        {/* Center Reading Monograph & Composer */}
        <div className="flex-1 min-w-0 flex flex-col h-full">
          {/* Workbench Control Bar */}
          <div
            className="h-10 shrink-0 border-b px-3 sm:px-4 flex items-center justify-between gap-2"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.innerWidth >= 1024) setLeftOpen((v) => !v);
                  else setMobileLeftOpen((v) => !v);
                }}
                aria-label="Toggle session ledger"
                title="Toggle session ledger"
                className="tool-btn !px-2 !py-1 cursor-pointer shrink-0"
                data-active={leftOpen}
              >
                <IconPanelLeft size={13} />
              </button>
              <span className="font-mono-data text-[11px] truncate" style={{ color: "var(--fg-muted)" }}>
                {activeSession ? activeSession.title : "New research ledger"}
              </span>
              {turns.length > 0 ? (
                <span className="hidden sm:inline font-mono-data text-[10px] shrink-0" style={{ color: "var(--data-teal-text)" }}>
                  §01–§{String(turns.length).padStart(2, "0")}
                </span>
              ) : null}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {turns.length > 0 ? (
                <button
                  type="button"
                  onClick={exportMarkdown}
                  title="Export ledger as Markdown"
                  className="tool-btn cursor-pointer"
                >
                  <IconDownload size={12} />
                  <span className="hidden sm:inline">Export</span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setShowSettings((v) => !v);
                  setShowAttach(false);
                }}
                aria-expanded={showSettings}
                className="tool-btn cursor-pointer"
                data-active={showSettings}
              >
                <IconSliders size={12} />
                <span className="hidden sm:inline">Model</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== "undefined" && window.innerWidth >= 1280) setRightOpen((v) => !v);
                  else setMobileRightOpen((v) => !v);
                }}
                aria-label="Toggle evidence panel"
                title="Toggle evidence panel"
                className="tool-btn cursor-pointer"
                data-active={rightOpen}
              >
                <IconPanelRight size={13} />
                <span className="font-mono-data text-[10px]" style={{ color: (inspectedTurn?.webResults.length ?? 0) > 0 ? "var(--data-teal-text)" : undefined }}>
                  {inspectedTurn?.webResults.length ?? 0}
                </span>
              </button>
            </div>
          </div>

          {/* Collapsible Provider & Model Drawer */}
          {showSettings ? (
            <div className="border-b shrink-0" style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)" }}>
              <div className="panel-reveal mx-auto max-w-3xl px-4 sm:px-6 py-4 space-y-4 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono-data text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--fg-muted)" }}>
                    Provider &amp; Synthesis Parameters
                  </span>
                  <span className="font-mono-data text-[10px]" style={{ color: "var(--data-teal-text)" }}>
                    {provider?.label ?? "Connecting..."}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label htmlFor="provider-select" className="block font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                      Provider
                    </label>
                    <select
                      id="provider-select"
                      value={selectedProvider}
                      onChange={(e) => {
                        setSelectedProvider(e.target.value);
                        setCustomModel("");
                      }}
                      className="w-full border px-2.5 py-1.5 text-xs"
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
                    <label htmlFor="model-input" className="block font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                      Model ID
                    </label>
                    <input
                      id="model-input"
                      type="text"
                      value={customModel}
                      onChange={(e) => setCustomModel(e.target.value)}
                      placeholder={activeCatItem?.default_model || "Default model"}
                      className="w-full border px-2.5 py-1.5 text-xs font-mono-data"
                      style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                    />
                  </div>
                </div>

                {activeCatItem && activeCatItem.presets.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                        Presets
                      </span>
                      {selectedProvider === "openrouter" ? (
                        <button
                          type="button"
                          onClick={handleLoadOpenRouterModels}
                          disabled={loadingOr}
                          className="press-btn font-mono-data text-[10px] uppercase tracking-wider underline underline-offset-2 cursor-pointer"
                          style={{ color: "var(--action-text)" }}
                        >
                          {loadingOr ? "Loading..." : "Fetch OpenRouter catalog"}
                        </button>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeCatItem.presets.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setCustomModel(m.id)}
                          className="tool-btn cursor-pointer"
                          data-active={customModel === m.id}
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
                    className="w-full border px-2.5 py-1.5 text-xs font-mono-data"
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
                    <label htmlFor="session-key" className="block font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                      Session API key (RAM only — never saved)
                    </label>
                    <input
                      id="session-key"
                      type="password"
                      autoComplete="off"
                      value={sessionApiKey}
                      onChange={(e) => setSessionApiKey(e.target.value)}
                      placeholder={`Enter ${activeCatItem?.env_key || "key"}`}
                      className="w-full border px-2.5 py-1.5 text-xs font-mono-data"
                      style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                    />
                  </div>
                ) : null}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex justify-between font-mono-data text-[10px]">
                      <label htmlFor="ast-temp" style={{ color: "var(--fg-muted)" }}>TEMPERATURE</label>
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
                    <div className="flex justify-between font-mono-data text-[10px]">
                      <label htmlFor="ast-maxtok" style={{ color: "var(--fg-muted)" }}>MAX TOKENS</label>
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
              </div>
            </div>
          ) : null}

          {/* Scrollable Reading Monograph */}
          <main className="flex-1 min-h-0 overflow-y-auto rail-scroll">
            <div className="mx-auto w-full max-w-3xl px-4 sm:px-8 py-5 sm:py-7 space-y-8">
              {toast ? (
                <p
                  className="panel-reveal font-mono-data text-[11px] border-l-2 pl-3 py-1"
                  style={{ borderColor: "var(--data-teal-bar)", color: "var(--data-teal-text)", backgroundColor: "var(--surface)" }}
                >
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

              {/* Asymmetric Swiss Editorial Empty State (all 4 briefs visible at 1280x800) */}
              {turns.length === 0 && !pendingQuestion ? (
                <section className="page-settle space-y-6 pt-1 sm:pt-3">
                  <div className="space-y-3">
                    <p className="font-mono-data text-[10px] uppercase tracking-[0.18em]" style={{ color: "var(--data-teal-text)" }}>
                      Research &amp; STEM Workbench · Dual-mode showcase
                    </p>
                    <h1
                      className="text-4xl sm:text-[48px] font-semibold tracking-[-0.035em] leading-[1.0]"
                      style={{ color: "var(--fg)" }}
                    >
                      Ask. Verify. Cite.
                    </h1>
                    <p className="text-[14.5px] leading-relaxed max-w-lg" style={{ color: "var(--fg-muted)" }}>
                      Grounded answers rendered as numbered research plates with live HTTPS evidence cross-linking, exact zero-eval math and chemistry, and persistent local notebooks.
                    </p>
                  </div>

                  {/* Calibrated runtime telemetry strip */}
                  <div
                    className="grid grid-cols-2 sm:grid-cols-4 border-t border-b font-mono-data text-[10.5px]"
                    style={{ borderColor: "var(--rule)" }}
                  >
                    <div className="py-3 pr-3 space-y-0.5">
                      <span className="block text-[9.5px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>Model</span>
                      <span className="block truncate" style={{ color: "var(--fg)" }}>
                        {provider?.mode === "workers_ai" ? "Llama 3.3 70B" : provider?.label?.split("·")[0]?.trim() || "Auto"}
                      </span>
                    </div>
                    <div className="py-3 sm:pl-4 sm:border-l space-y-0.5" style={{ borderColor: "var(--rule)" }}>
                      <span className="block text-[9.5px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>Search</span>
                      <span className="block" style={{ color: searchEngine === "tavily" ? "var(--data-teal-text)" : "var(--fg)" }}>
                        {engineShort}
                      </span>
                    </div>
                    <div className="py-3 pr-3 sm:pl-4 border-t sm:border-t-0 sm:border-l space-y-0.5" style={{ borderColor: "var(--rule)" }}>
                      <span className="block text-[9.5px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>Verifier</span>
                      <span className="block" style={{ color: "var(--data-purple-text)" }}>Zero-eval STEM</span>
                    </div>
                    <div className="py-3 sm:pl-4 border-t sm:border-t-0 sm:border-l space-y-0.5" style={{ borderColor: "var(--rule)" }}>
                      <span className="block text-[9.5px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>Storage</span>
                      <span className="block" style={{ color: "var(--fg)" }}>Local browser</span>
                    </div>
                  </div>

                  {/* Ruled Editorial Research Brief Index */}
                  <div className="space-y-1">
                    <p className="font-mono-data text-[10px] uppercase tracking-[0.14em] pb-2" style={{ color: "var(--fg-muted)" }}>
                      Start from a research brief
                    </p>
                    <div className="border-t" style={{ borderColor: "var(--rule-strong)" }}>
                      {RESEARCH_BRIEFS.map((b) => (
                        <button
                          key={b.index}
                          type="button"
                          onClick={() => void runQuery(b.query, { web: b.useWeb, stem: b.useStem })}
                          className="index-row w-full text-left border-b py-2.5 px-1.5 -mx-1.5 flex items-center justify-between gap-3 cursor-pointer"
                          style={{ borderColor: "var(--rule)" }}
                        >
                          <div className="flex items-baseline gap-3 sm:gap-4 min-w-0">
                            <span className="font-mono-data text-[11px] shrink-0" style={{ color: "var(--fg-muted)" }}>
                              {b.index}
                            </span>
                            <span
                              className="font-mono-data text-[10px] uppercase tracking-wider w-14 shrink-0 hidden sm:inline"
                              style={{ color: b.useStem ? "var(--data-purple-text)" : "var(--data-teal-text)" }}
                            >
                              {b.domain}
                            </span>
                            <span className="text-sm font-medium truncate" style={{ color: "var(--fg)" }}>
                              {b.query}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 font-mono-data text-[10.5px]" style={{ color: "var(--fg-muted)" }}>
                            <span className="hidden sm:inline">{b.pipeline}</span>
                            <span style={{ color: "var(--action-text)" }}>
                              <IconArrowRight size={13} />
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                </section>
              ) : null}

              {/* Numbered Research Plates */}
              {turns.map((turn, idx) => {
                const isInspected = inspectedTurn?.id === turn.id;
                const plateLabel = `§${String(idx + 1).padStart(2, "0")}`;
                return (
                  <article
                    key={turn.id}
                    onClick={() => setSelectedTurnId(turn.id)}
                    className="panel-reveal space-y-5 border-b pb-10"
                    style={{ borderColor: "var(--rule)" }}
                  >
                    {/* Plate header */}
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-mono-data text-[10px] uppercase tracking-wider">
                        <div className="flex items-center gap-2">
                          <span
                            className="px-1.5 py-0.5 border font-semibold"
                            style={{
                              borderColor: isInspected ? "var(--data-teal-bar)" : "var(--rule)",
                              color: isInspected ? "var(--data-teal-text)" : "var(--fg-muted)",
                              backgroundColor: isInspected ? "var(--surface)" : "transparent",
                            }}
                          >
                            {plateLabel}
                          </span>
                          <span style={{ color: "var(--fg-muted)" }}>{turn.focusMode}</span>
                          {turn.webResults.length > 0 ? (
                            <span style={{ color: "var(--data-teal-text)" }}>· {turn.webResults.length} sources</span>
                          ) : null}
                        </div>
                        {turn.webResults.length > 0 ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTurnId(turn.id);
                              setSourceFilter("all");
                              if (typeof window !== "undefined" && window.innerWidth >= 1280) setRightOpen(true);
                              else setMobileRightOpen(true);
                            }}
                            className="press-btn xl:hidden cursor-pointer underline underline-offset-2"
                            style={{ color: "var(--action-text)" }}
                          >
                            Evidence ({turn.webResults.length})
                          </button>
                        ) : null}
                      </div>

                      <h2 className="text-xl sm:text-[25px] font-semibold tracking-[-0.02em] leading-snug" style={{ color: "var(--fg)" }}>
                        {turn.question}
                      </h2>
                    </div>

                    {/* Deterministic exact math / chemistry plate */}
                    {turn.stemResult && turn.stemResult.ok ? (
                      <div
                        className="border-l-2 pl-4 py-2.5 pr-3 space-y-1"
                        style={{ borderColor: "var(--data-purple-bar)", backgroundColor: "var(--surface)" }}
                      >
                        <p className="font-mono-data text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--data-purple-text)" }}>
                          Verified · {turn.stemResult.kind.replace(/_/g, " ")}
                        </p>
                        <p className="font-mono-data text-base font-semibold" style={{ color: "var(--fg)" }}>
                          {turn.stemResult.exact}
                        </p>
                        {turn.stemResult.steps ? (
                          <p className="font-mono-data text-[11.5px] leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                            {turn.stemResult.steps}
                          </p>
                        ) : null}
                      </div>
                    ) : null}

                    {/* Grounded answer prose + code blocks + cross-linked citations */}
                    <AnswerRenderer
                      answer={turn.answer}
                      sources={turn.webResults}
                      activeCitation={isInspected ? activeCitation : null}
                      onSelectCitation={(n) => handleSelectCitation(turn.id, n, true)}
                    />

                    {turn.webError ? (
                      <p className="font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                        Search note: {turn.webError}
                      </p>
                    ) : null}

                    {/* Attached document citations (self-hosted Python backend) */}
                    {turn.citations.length > 0 ? (
                      <div className="space-y-2 border-t pt-3" style={{ borderColor: "var(--rule)" }}>
                        <p className="font-mono-data text-[10px] uppercase tracking-[0.14em]" style={{ color: "var(--data-purple-text)" }}>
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

                    {/* Quiet action footer */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono-data text-[10.5px]">
                      <span style={{ color: "var(--fg-muted)" }}>
                        {turn.provider?.label ?? "Assistant"}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void copyTurn(turn);
                          }}
                          className="tool-btn !py-1 !px-2 cursor-pointer"
                        >
                          {copiedTurnId === turn.id ? <IconCheck size={11} /> : <IconCopy size={11} />}
                          {copiedTurnId === turn.id ? "Copied" : "Copy"}
                        </button>
                      </div>
                    </div>

                    {/* Ruled follow-up continuations */}
                    {turn.followUps.length > 0 ? (
                      <div className="border-t pt-2" style={{ borderColor: "var(--rule)" }}>
                        <p className="font-mono-data text-[9.5px] uppercase tracking-[0.14em] py-1.5" style={{ color: "var(--fg-muted)" }}>
                          Continue investigation
                        </p>
                        <div>
                          {turn.followUps.map((fq) => (
                            <button
                              key={fq}
                              type="button"
                              disabled={!!busy}
                              onClick={(e) => {
                                e.stopPropagation();
                                void runQuery(fq);
                              }}
                              className="index-row w-full text-left py-2 px-1 -mx-1 border-b flex items-start justify-between gap-3 text-[13px] leading-snug cursor-pointer"
                              style={{ borderColor: "var(--rule)", color: "var(--fg)" }}
                            >
                              <span className="min-w-0 flex-1">{fq}</span>
                              <span className="shrink-0 mt-0.5" style={{ color: "var(--action-text)" }}>
                                <IconArrowRight size={12} />
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : null}
                  </article>
                );
              })}

              {/* In-flight pending question */}
              {pendingQuestion ? (
                <section className="panel-reveal space-y-4 pb-6">
                  <span className="inline-block font-mono-data text-[10px] px-1.5 py-0.5 border" style={{ borderColor: "var(--data-teal-bar)", color: "var(--data-teal-text)" }}>
                    §{String(turns.length + 1).padStart(2, "0")}
                  </span>
                  <h2 className="text-xl sm:text-[25px] font-semibold tracking-[-0.02em]" style={{ color: "var(--fg)" }}>
                    {pendingQuestion}
                  </h2>
                  <div className="flex items-center gap-2 font-mono-data text-[11px]" style={{ color: "var(--fg-muted)" }}>
                    <span className="meter-bar" />
                    <span className="meter-bar" />
                    <span className="meter-bar" />
                    <span className="ml-1">
                      {useWebSearch ? `Querying ${engineLabel} & synthesizing plate...` : "Computing verified plate..."}
                    </span>
                  </div>
                </section>
              ) : null}

              <div ref={readingEndRef} />
            </div>
          </main>

          {/* Docked Instrument Composer */}
          <div
            className="shrink-0 border-t px-3 sm:px-6 py-3"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)" }}
          >
            <div className="mx-auto w-full max-w-3xl space-y-2">
              {showAttach ? (
                <div
                  className="panel-reveal border p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs"
                  style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)" }}
                >
                  <div className="space-y-1.5">
                    <p className="font-mono-data text-[10px] uppercase tracking-wider" style={{ color: "var(--fg-muted)" }}>
                      Attach file (max {maxUploadMb} MB · self-hosted)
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
                      className="flex items-center gap-1.5 font-mono-data text-[10px] uppercase tracking-wider"
                      style={{ color: "var(--fg-muted)" }}
                    >
                      <IconLink size={11} />
                      Index public HTTPS URL
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        id="composer-url"
                        type="url"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder="https://example.com/article"
                        className="flex-1 min-w-0 border px-2 py-1 text-xs font-mono-data"
                        style={{ borderColor: "var(--rule)", backgroundColor: "var(--bg)", color: "var(--fg)" }}
                      />
                      <button
                        type="submit"
                        disabled={!!busy || !urlInput.trim()}
                        className="press-btn border px-2.5 py-1 font-mono-data text-[11px] uppercase cursor-pointer"
                        style={{ borderColor: "var(--rule-strong)", color: "var(--action-text)" }}
                      >
                        Add
                      </button>
                    </div>
                  </form>
                  {docs.length > 0 ? (
                    <div className="sm:col-span-2 flex flex-wrap gap-1.5 border-t pt-2" style={{ borderColor: "var(--rule)" }}>
                      {docs.map((d) => (
                        <span
                          key={d.doc_id}
                          className="inline-flex items-center gap-2 font-mono-data text-[10.5px] px-2 py-0.5 border"
                          style={{ borderColor: "var(--rule)", color: "var(--fg)" }}
                        >
                          {d.filename}
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(d.doc_id)}
                            className="cursor-pointer"
                            style={{ color: "var(--action-text)" }}
                          >
                            <IconClose size={10} />
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}

              <form
                onSubmit={handleSubmit}
                className="border"
                style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface)" }}
              >
                <textarea
                  ref={inputRef}
                  rows={2}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={turns.length > 0 ? "Ask a follow-up question..." : "Enter a research query, equation, or code task..."}
                  maxLength={4000}
                  className="w-full bg-transparent text-[14.5px] leading-relaxed resize-none focus:outline-none px-3.5 pt-3 pb-2"
                  style={{ color: "var(--fg)" }}
                />

                {/* Instrument control strip */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-2 border-t"
                  style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setUseWebSearch((v) => !v)}
                      aria-pressed={useWebSearch}
                      className="tool-btn cursor-pointer"
                      data-active={useWebSearch}
                    >
                      <span
                        aria-hidden="true"
                        className="inline-block w-1.5 h-1.5"
                        style={{ backgroundColor: useWebSearch ? "var(--data-teal-bar)" : "var(--rule)" }}
                      />
                      <IconGlobe size={12} />
                      <span>Web</span>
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
                        className="inline-block w-1.5 h-1.5"
                        style={{ backgroundColor: useSympy ? "var(--data-purple-bar)" : "var(--rule)" }}
                      />
                      <IconSigma size={12} />
                      <span>STEM</span>
                    </button>

                    <div className="hidden sm:inline-flex items-center border" style={{ borderColor: "var(--rule)" }}>
                      {(["concise", "balanced", "detailed"] as const).map((m, i) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setFocusMode(m)}
                          className={`px-2 py-1 font-mono-data text-[10.5px] capitalize cursor-pointer transition-colors ${i > 0 ? "border-l" : ""}`}
                          style={{
                            borderColor: "var(--rule)",
                            backgroundColor: focusMode === m ? "var(--fg)" : "transparent",
                            color: focusMode === m ? "var(--bg)" : "var(--fg-muted)",
                          }}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowAttach((v) => !v);
                        setShowSettings(false);
                      }}
                      aria-expanded={showAttach}
                      className="tool-btn cursor-pointer"
                      data-active={showAttach}
                    >
                      <IconClip size={12} />
                      <span className="hidden sm:inline">Attach{docs.length > 0 ? ` (${docs.length})` : ""}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <kbd
                      className="hidden md:inline-block font-mono-data text-[10px] px-1.5 py-0.5 border"
                      style={{ borderColor: "var(--rule)", color: "var(--fg-muted)" }}
                    >
                      ⌘K
                    </kbd>
                    <button
                      type="submit"
                      disabled={!!busy || !question.trim()}
                      className="press-btn inline-flex items-center gap-1.5 px-3.5 py-1.5 font-mono-data text-[11px] font-medium uppercase tracking-wider cursor-pointer"
                      style={{ backgroundColor: "var(--action)", color: "var(--action-fg)" }}
                    >
                      <IconArrowUp size={12} />
                      {busy === "ask" ? "Running" : "Run"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>

        {/* Desktop Right Live Evidence Rail */}
        {rightOpen ? (
          <aside
            aria-label="Live evidence and citations"
            className="hidden xl:block w-[328px] shrink-0 border-l h-full"
            style={{ borderColor: "var(--rule)", backgroundColor: "var(--surface-rail)" }}
          >
            {renderEvidenceContent()}
          </aside>
        ) : null}

        {/* Mobile/Tablet Right Slide-over Evidence Rail */}
        {mobileRightOpen ? (
          <div
            className="fixed inset-0 z-40 flex justify-end xl:hidden"
            style={{ backgroundColor: "rgba(23, 20, 38, 0.45)" }}
            onClick={() => setMobileRightOpen(false)}
          >
            <aside
              className="drawer-right w-full max-w-sm h-full border-l"
              style={{ borderColor: "var(--rule-strong)", backgroundColor: "var(--surface-rail)" }}
              onClick={(e) => e.stopPropagation()}
            >
              {renderEvidenceContent()}
            </aside>
          </div>
        ) : null}
      </div>
    </div>
  );
}
