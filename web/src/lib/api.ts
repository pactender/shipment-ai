import type { ModelMeta, StreamToken } from "./types";

// Empty string => same-origin on deployed Cloudflare Workers; localhost fallback for local dev
export const API_URL =
  process.env.NEXT_PUBLIC_API_URL !== undefined
    ? process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "")
    : typeof window !== "undefined" &&
        (window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost")
      ? "http://127.0.0.1:8000"
      : "";

export async function fetchMeta(signal?: AbortSignal): Promise<ModelMeta> {
  const res = await fetch(`${API_URL}/v1/meta`, { signal, cache: "no-store" });
  if (!res.ok) {
    throw new Error(`API returned ${res.status}`);
  }
  return res.json() as Promise<ModelMeta>;
}

export interface StreamHandlers {
  onQueued?: (position: number, etaS: number) => void;
  onToken: (tok: StreamToken) => void;
  onDone: (info: { finish_reason: string; elapsed_s?: number; tok_per_s?: number }) => void;
  onError: (message: string) => void;
}

export interface StreamParams {
  messages?: { role: "user" | "assistant"; content: string }[];
  prefixTokenIds?: number[];
  temperature: number;
  topK: number;
  maxNewTokens: number;
  seed: number;
}

export async function streamChat(
  params: StreamParams,
  handlers: StreamHandlers,
  signal: AbortSignal,
): Promise<void> {
  const body = {
    messages: params.messages ?? [],
    prefix_token_ids: params.prefixTokenIds ?? null,
    temperature: params.temperature,
    top_k: params.topK,
    max_new_tokens: params.maxNewTokens,
    seed: params.seed,
  };

  const res = await fetch(`${API_URL}/v1/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errJson = (await res.json()) as { detail?: string };
      if (errJson.detail) detail = errJson.detail;
    } catch {
      // keep generic detail
    }
    throw new Error(detail);
  }
  if (!res.body) {
    throw new Error("Response stream is empty");
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let currentEvent = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (line.startsWith("event: ")) {
        currentEvent = line.slice(7).trim();
      } else if (line.startsWith("data: ")) {
        const payload = JSON.parse(line.slice(6));
        if (currentEvent === "queued") {
          handlers.onQueued?.(payload.position ?? 1, payload.eta_s ?? 1.5);
        } else if (currentEvent === "token") {
          handlers.onToken(payload as StreamToken);
        } else if (currentEvent === "done") {
          handlers.onDone(payload);
        } else if (currentEvent === "error") {
          handlers.onError(payload.message || "Generation failed");
        }
        currentEvent = "";
      }
    }
  }
}

/**
 * Client-side preview of how changing temperature rescales the top-5 raw logprobs
 * (normalized over the displayed top-5 for visual comparison).
 */
export function previewTempRescale(
  candidates: { logprob: number }[],
  temperature: number,
): number[] {
  if (candidates.length === 0) return [];
  if (temperature <= 0.001) {
    const maxLp = Math.max(...candidates.map((c) => c.logprob));
    const idx = candidates.findIndex((c) => c.logprob === maxLp);
    return candidates.map((_, i) => (i === idx ? 1 : 0));
  }
  const scaled = candidates.map((c) => c.logprob / temperature);
  const m = Math.max(...scaled);
  const exps = scaled.map((s) => Math.exp(s - m));
  const sum = exps.reduce((a, b) => a + b, 0) || 1;
  return exps.map((e) => e / sum);
}

/** Render whitespace/control characters visibly inside inspector badges (never HTML). */
export function formatTokenLabel(text: string): string {
  if (text === "") return "<empty>";
  return text
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/^ /, "·");
}
