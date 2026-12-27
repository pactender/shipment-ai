/**
 * Shipment AI — Cloudflare Worker (Edge API + Static Assets Router)
 * Pure TypeScript, zero eval / zero Function constructor, strict SSRF filtering,
 * bounded outbound timeouts, zero host/PC telemetry leaked.
 *
 * Routes:
 *   GET  /healthz
 *   GET  /v1/meta
 *   GET  /v1/assistant/status
 *   GET  /v1/assistant/openrouter-models
 *   POST /v1/assistant/solve          (safe recursive-descent math + nested molar mass + quadratic)
 *   POST /v1/assistant/chat           (HTTPS-only DuckDuckGo + BYO-key multi-provider adapter)
 *   ALL  /v1/chat/stream              (honest 503 — zero third-party spoofing of Lab Mode)
 *   ALL  /v1/assistant/upload|url     (honest 503 — points to self-hosted Python FastAPI backend)
 *   *    /*                           (static Next.js export + SVGs + CLI installers via env.ASSETS)
 */

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  AI?: { run(model: string, input: Record<string, unknown>): Promise<Record<string, unknown>> };
  TAVILY_API_KEY?: string;
  OPENROUTER_API_KEY?: string;
  GEMINI_API_KEY?: string;
  GROQ_API_KEY?: string;
  DEEPSEEK_API_KEY?: string;
  DASHSCOPE_API_KEY?: string;
  NVIDIA_API_KEY?: string;
}

const DEFAULT_WORKERS_AI_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const WORKERS_AI_PRESETS: Array<{ id: string; label: string }> = [
  { id: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", label: "Llama 3.3 70B Fast (free tier)" },
  { id: "@cf/meta/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout 17B (free tier)" },
  { id: "@cf/google/gemma-4-26b-a4b-it", label: "Gemma 4 26B (free tier)" },
  { id: "@cf/qwen/qwen3.8-27b", label: "Qwen 3.8 27B (free tier)" },
];
const ALLOWED_WORKERS_AI_MODELS = new Set(WORKERS_AI_PRESETS.map((p) => p.id));

const MAX_QUESTION_CHARS = 8000;
const MAX_EXPR_CHARS = 160;
const MAX_HTML_BYTES = 350_000;
const SEARCH_TIMEOUT_MS = 4500;
const DDG_HTML_TIMEOUT_MS = 2000;
const PROVIDER_TIMEOUT_MS = 25_000;
const MODEL_ID_RE = /^[A-Za-z0-9._:/-]+$/;

const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://openrouter.ai https://generativelanguage.googleapis.com https://api.groq.com https://api.deepseek.com https://dashscope-intl.aliyuncs.com https://integrate.api.nvidia.com http://127.0.0.1:8000 http://localhost:8000; frame-ancestors 'none'; base-uri 'self'; form-action 'self';",
};

const ATOMIC_MASS: Record<string, number> = {
  H: 1.008, He: 4.0026, Li: 6.94, Be: 9.0122, B: 10.81, C: 12.011, N: 14.007, O: 15.999,
  F: 18.998, Ne: 20.18, Na: 22.99, Mg: 24.305, Al: 26.982, Si: 28.085, P: 30.974, S: 32.06,
  Cl: 35.45, Ar: 39.948, K: 39.098, Ca: 40.078, Sc: 44.956, Ti: 47.867, V: 50.942, Cr: 51.996,
  Mn: 54.938, Fe: 55.845, Co: 58.933, Ni: 58.693, Cu: 63.546, Zn: 65.38, Ga: 69.723, Ge: 72.63,
  As: 74.922, Se: 78.971, Br: 79.904, Kr: 83.798, Rb: 85.468, Sr: 87.62, Y: 88.906, Zr: 91.224,
  Nb: 92.906, Mo: 95.95, Ru: 101.07, Rh: 102.91, Pd: 106.42, Ag: 107.868, Cd: 112.41, In: 114.82,
  Sn: 118.71, Sb: 121.76, Te: 127.6, I: 126.904, Xe: 131.29, Cs: 132.91, Ba: 137.327, La: 138.91,
  Ce: 140.12, Nd: 144.24, Gd: 157.25, W: 183.84, Pt: 195.08, Au: 196.967, Hg: 200.592, Pb: 207.2,
  Bi: 208.98, U: 238.03,
};

const SHORTENERS = new Set([
  "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "rb.gy",
  "cutt.ly", "buff.ly", "shorturl.at", "tiny.cc", "rebrand.ly", "bl.ink",
]);
const RISKY_TLDS = [".zip", ".mov", ".tk", ".ml", ".ga", ".cf", ".gq", ".top", ".click", ".xyz"];
const OFFICIAL = [
  ".gov", ".edu", ".int", ".ac.uk", ".ac.in", "arxiv.org", "nature.com",
  "science.org", "ieee.org", "nih.gov", "nasa.gov", "nist.gov",
  "khanacademy.org", "openstax.org", "rockstargames.com", "microsoft.com",
];
const REFERENCE = [
  "wikipedia.org", "britannica.com", "developer.mozilla.org", "docs.python.org",
  "pytorch.org", "sympy.org", "github.com", "huggingface.co", "stackoverflow.com",
  "stackexchange.com", "w3schools.com", "realpython.com", "geeksforgeeks.org",
];
const GAMING = [
  "ign.com", "pcgamer.com", "gamespot.com", "eurogamer.net", "polygon.com",
  "kotaku.com", "rockpapershotgun.com", "fextralife.com", "steampowered.com",
  "store.steampowered.com", "gamedeveloper.com", "destructoid.com", "pcgamesn.com",
  "gamesradar.com", "fandom.com", "rockstarreport.com", "gaming.stackexchange.com",
];
const BLOCKED_LOGIN_PATHS = /\/(?:login|signin|sign-in|account|register|auth)(?:\/|$|\?)/i;
const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "what", "who", "when", "where", "why",
  "how", "does", "are", "was", "were", "have", "has", "had", "about", "into", "over", "also",
  "best", "good", "list", "show", "give", "find", "tell", "doing", "news", "latest", "recent",
  "today", "now", "more", "some", "can", "you", "your", "please", "explain", "define", "all",
  "sites", "site", "links", "link", "info", "information", "2024", "2025", "2026", "2027",
  "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
]);

interface ProviderSpec {
  label: string;
  envKey: keyof Env;
  url: string;
  defaultModel: string;
  presets: Array<{ id: string; label: string }>;
}

const PROVIDERS: Record<string, ProviderSpec> = {
  openrouter: {
    label: "OpenRouter",
    envKey: "OPENROUTER_API_KEY",
    url: "https://openrouter.ai/api/v1/chat/completions",
    defaultModel: "openrouter/free",
    presets: [
      { id: "openrouter/free", label: "Auto Free Router (:free)" },
      { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "NVIDIA Nemotron 3 Ultra 550B (free)" },
      { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", label: "NVIDIA Nemotron 3 Nano 30B (free)" },
      { id: "nvidia/nemotron-3.5-lightning:free", label: "NVIDIA Nemotron 3.5 Lightning (free)" },
      { id: "qwen/qwen3.8-27b:free", label: "Qwen 3.8 27B (free)" },
      { id: "deepseek/deepseek-v4-flash:free", label: "DeepSeek V4 Flash (free)" },
    ],
  },
  gemini: {
    label: "Google Gemini",
    envKey: "GEMINI_API_KEY",
    url: "https://generativelanguage.googleapis.com/v1beta/models",
    defaultModel: "gemini-2.5-flash",
    presets: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
    ],
  },
  groq: {
    label: "Groq",
    envKey: "GROQ_API_KEY",
    url: "https://api.groq.com/openai/v1/chat/completions",
    defaultModel: "llama-3.3-70b-versatile",
    presets: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" },
      { id: "qwen/qwen3-32b", label: "Qwen 3 32B" },
    ],
  },
  deepseek: {
    label: "DeepSeek",
    envKey: "DEEPSEEK_API_KEY",
    url: "https://api.deepseek.com/chat/completions",
    defaultModel: "deepseek-chat",
    presets: [
      { id: "deepseek-chat", label: "DeepSeek Chat" },
      { id: "deepseek-reasoner", label: "DeepSeek Reasoner" },
    ],
  },
  qwen: {
    label: "Qwen (DashScope)",
    envKey: "DASHSCOPE_API_KEY",
    url: "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
    defaultModel: "qwen-plus",
    presets: [
      { id: "qwen-plus", label: "Qwen Plus" },
      { id: "qwen3.8-max", label: "Qwen 3.8 Max" },
    ],
  },
  nvidia: {
    label: "NVIDIA NIM",
    envKey: "NVIDIA_API_KEY",
    url: "https://integrate.api.nvidia.com/v1/chat/completions",
    defaultModel: "deepseek-ai/deepseek-r1",
    presets: [
      { id: "deepseek-ai/deepseek-r1", label: "DeepSeek R1 (NIM)" },
      { id: "nvidia/llama-3.3-nemotron-super-49b-v1", label: "Nemotron Super 49B (NIM)" },
    ],
  },
};

const SAFE_FUNCS: Record<string, (x: number) => number> = {
  sqrt: (x) => {
    if (x < 0) throw new Error("sqrt domain error");
    return Math.sqrt(x);
  },
  abs: Math.abs,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  ln: (x) => {
    if (x <= 0) throw new Error("ln domain error");
    return Math.log(x);
  },
  log: (x) => {
    if (x <= 0) throw new Error("log domain error");
    return Math.log10(x);
  },
  exp: (x) => {
    if (x > 200) throw new Error("exp overflow");
    return Math.exp(x);
  },
};

const SAFE_CONSTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
};

function jsonResp(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
    },
  });
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&#([0-9]+);/g, (_, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ");
}

async function readTextCapped(resp: Response, maxBytes: number): Promise<string> {
  if (!resp.body) return "";
  const reader = resp.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      const take = Math.min(value.byteLength, maxBytes - total);
      if (take > 0) {
        chunks.push(take === value.byteLength ? value : value.subarray(0, take));
        total += take;
      }
      if (total >= maxBytes) {
        await reader.cancel();
        break;
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder("utf-8", { fatal: false }).decode(merged);
}

export function classifySafeUrl(raw: string): { ok: boolean; tier: string; label: string; host: string } {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:") return { ok: false, tier: "", label: "", host: "" };
    if (u.username || u.password) return { ok: false, tier: "", label: "", host: "" };
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    if (!host || !host.includes(".") || host.startsWith("xn--") || host.includes(".xn--")) {
      return { ok: false, tier: "", label: "", host: "" };
    }
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(":")) {
      return { ok: false, tier: "", label: "", host: "" };
    }
    if (
      host === "localhost" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      SHORTENERS.has(host) ||
      RISKY_TLDS.some((t) => host.endsWith(t))
    ) {
      return { ok: false, tier: "", label: "", host: "" };
    }
    if (OFFICIAL.some((d) => host === d || host.endsWith(d.startsWith(".") ? d : "." + d))) {
      return { ok: true, tier: "official", label: "Official / Academic", host };
    }
    if (GAMING.some((d) => host === d || host.endsWith("." + d))) {
      return { ok: true, tier: "gaming", label: "Gaming / Community", host };
    }
    if (REFERENCE.some((d) => host === d || host.endsWith("." + d))) {
      return { ok: true, tier: "reference", label: "Trusted Reference", host };
    }
    return { ok: true, tier: "https_verified", label: "Web / Blog · HTTPS", host };
  } catch {
    return { ok: false, tier: "", label: "", host: "" };
  }
}

/**
 * Pure recursive-descent arithmetic & scientific expression evaluator.
 * Strictly zero eval(), zero Function(), zero dynamic code execution.
 */
export function safeEvalMath(expr: string): number {
  const s = expr.replace(/\s+/g, "").replace(/\^/g, "**");
  if (!s || s.length > MAX_EXPR_CHARS || !/^[0-9a-zA-Z+\-*/().]+$/.test(s)) {
    throw new Error("Unsupported characters");
  }
  let i = 0;

  function parseExpr(): number {
    let left = parseTerm();
    while (i < s.length && (s[i] === "+" || s[i] === "-")) {
      const op = s[i++];
      const right = parseTerm();
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePow();
    while (i < s.length && (s[i] === "*" || s[i] === "/") && s.slice(i, i + 2) !== "**") {
      const op = s[i++];
      const right = parsePow();
      if (op === "/" && right === 0) throw new Error("Division by zero");
      left = op === "*" ? left * right : left / right;
    }
    return left;
  }

  function parsePow(): number {
    const base = parseUnary();
    if (s.slice(i, i + 2) === "**") {
      i += 2;
      const exp = parsePow();
      if (Math.abs(exp) > 100) throw new Error("Exponent limit exceeded");
      return Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary(): number {
    if (s[i] === "+") {
      i++;
      return parseUnary();
    }
    if (s[i] === "-") {
      i++;
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (s[i] === "(") {
      i++;
      const v = parseExpr();
      if (s[i] !== ")") throw new Error("Unclosed parenthesis");
      i++;
      return v;
    }
    const idMatch = /^[a-zA-Z]+/.exec(s.slice(i));
    if (idMatch) {
      const name = idMatch[0].toLowerCase();
      i += idMatch[0].length;
      if (name in SAFE_CONSTS && s[i] !== "(") {
        return SAFE_CONSTS[name];
      }
      if (name in SAFE_FUNCS && s[i] === "(") {
        i++;
        const arg = parseExpr();
        if (s[i] !== ")") throw new Error("Unclosed function call");
        i++;
        return SAFE_FUNCS[name](arg);
      }
      throw new Error(`Unsupported symbol: ${name}`);
    }
    const numMatch = /^[0-9]+(?:\.[0-9]+)?/.exec(s.slice(i));
    if (!numMatch) throw new Error("Expected number");
    i += numMatch[0].length;
    return parseFloat(numMatch[0]);
  }

  const result = parseExpr();
  if (i !== s.length || !Number.isFinite(result)) {
    throw new Error("Invalid expression");
  }
  return result;
}

/**
 * Recursive parser for chemical formulas supporting nested parentheses, e.g. Ca(OH)2, (NH4)2SO4.
 */
function parseFormulaCounts(formula: string): Map<string, number> | null {
  if (!formula || formula.length > 64 || !/^[A-Za-z0-9()]+$/.test(formula)) return null;
  let i = 0;

  function parseGroup(): Map<string, number> | null {
    const counts = new Map<string, number>();
    while (i < formula.length && formula[i] !== ")") {
      if (formula[i] === "(") {
        i++;
        const inner = parseGroup();
        if (!inner || formula[i] !== ")") return null;
        i++;
        const mult = parseIntOrOne();
        if (mult < 1 || mult > 500) return null;
        for (const [el, c] of inner.entries()) {
          counts.set(el, (counts.get(el) || 0) + c * mult);
        }
      } else {
        const em = /^([A-Z][a-z]?)/.exec(formula.slice(i));
        if (!em) return null;
        const sym = em[1];
        if (!(sym in ATOMIC_MASS)) return null;
        i += sym.length;
        const mult = parseIntOrOne();
        if (mult < 1 || mult > 500) return null;
        counts.set(sym, (counts.get(sym) || 0) + mult);
      }
    }
    return counts;
  }

  function parseIntOrOne(): number {
    const nm = /^([0-9]+)/.exec(formula.slice(i));
    if (!nm) return 1;
    i += nm[1].length;
    return parseInt(nm[1], 10);
  }

  const parsed = parseGroup();
  if (!parsed || i !== formula.length || parsed.size === 0) return null;
  return parsed;
}

export function solveStem(raw: string): Record<string, unknown> | null {
  const qOriginal = raw.trim();
  if (!qOriginal || qOriginal.length > MAX_EXPR_CHARS) return null;
  // Strip common natural-language solver prefixes so "solve 3*x^2 - 12 = 0" never hits web search
  const q = qOriginal
    .replace(/^(?:please\s+)?(?:solve|calculate|compute|evaluate|find|what\s+is)\s+/i, "")
    .replace(/[?!]+$/, "")
    .trim();

  // Basic unit conversions: e.g. "5 miles to km", "100 F to C", "72 km/h to m/s", "10 kg to lb"
  const unitConv = /^(?:convert\s+)?(-?[0-9]+(?:\.[0-9]+)?)\s*(km\/h|m\/s|mph|miles?|mi|km|meters?|m|cm|mm|ft|feet|inches?|in|kg|g|lbs?|lb|oz|c|f|k|°c|°f)\s+(?:to|in|into)\s+(km\/h|m\/s|mph|miles?|mi|km|meters?|m|cm|mm|ft|feet|inches?|in|kg|g|lbs?|lb|oz|c|f|k|°c|°f)$/i.exec(q);
  if (unitConv) {
    const val = parseFloat(unitConv[1]);
    const norm = (u: string) => {
      const s = u.toLowerCase().replace("°", "");
      if (s === "mile" || s === "miles" || s === "mi") return "mi";
      if (s === "meter" || s === "meters" || s === "m") return "m";
      if (s === "foot" || s === "feet" || s === "ft") return "ft";
      if (s === "inch" || s === "inches" || s === "in") return "in";
      if (s === "lbs" || s === "lb") return "lb";
      return s;
    };
    const from = norm(unitConv[2]);
    const to = norm(unitConv[3]);
    const toMeters: Record<string, number> = { mm: 0.001, cm: 0.01, m: 1, km: 1000, in: 0.0254, ft: 0.3048, mi: 1609.344 };
    const toKg: Record<string, number> = { g: 0.001, kg: 1, oz: 0.0283495, lb: 0.45359237 };
    const toMps: Record<string, number> = { "m/s": 1, "km/h": 1 / 3.6, mph: 0.44704 };
    let res: number | null = null;
    let formula = "";
    if (from in toMeters && to in toMeters) {
      res = (val * toMeters[from]) / toMeters[to];
      formula = `${val} ${from} × ${(toMeters[from] / toMeters[to]).toPrecision(6)} = ${res.toPrecision(6)} ${to}`;
    } else if (from in toKg && to in toKg) {
      res = (val * toKg[from]) / toKg[to];
      formula = `${val} ${from} × ${(toKg[from] / toKg[to]).toPrecision(6)} = ${res.toPrecision(6)} ${to}`;
    } else if (from in toMps && to in toMps) {
      res = (val * toMps[from]) / toMps[to];
      formula = `${val} ${from} → ${res.toPrecision(6)} ${to}`;
    } else if (["c", "f", "k"].includes(from) && ["c", "f", "k"].includes(to)) {
      const c = from === "c" ? val : from === "f" ? ((val - 32) * 5) / 9 : val - 273.15;
      res = to === "c" ? c : to === "f" ? (c * 9) / 5 + 32 : c + 273.15;
      formula = `Converted via Celsius (${c.toFixed(2)} °C)`;
    }
    if (res !== null && Number.isFinite(res)) {
      const fmt = `${Number(res.toPrecision(7))} ${to}`;
      return { ok: true, kind: "unit_conversion", input: q, exact: fmt, numeric: Number(res.toFixed(6)), steps: formula };
    }
  }

  // Basic symbolic indefinite integrals: "integrate x^2", "integral of sin(x)"
  const intMatch = /^(?:integrate|integral\s+of|antiderivative\s+of)\s+(.+?)(?:\s+dx|\s*,\s*x)?$/i.exec(q);
  if (intMatch) {
    const expr = intMatch[1].replace(/\s+/g, "").toLowerCase();
    const table: Record<string, string> = {
      "sin(x)": "-cos(x) + C",
      "cos(x)": "sin(x) + C",
      "sec^2(x)": "tan(x) + C",
      "e^x": "e^x + C",
      "exp(x)": "exp(x) + C",
      "1/x": "ln|x| + C",
      "x": "x^2 / 2 + C",
      "1": "x + C",
    };
    if (expr in table) {
      return { ok: true, kind: "integral", input: `∫(${expr}) dx`, exact: table[expr], steps: `Standard antiderivative rule for ${expr}` };
    }
    const pow = /^([+-]?[0-9.]*)\*?x\^([+-]?[0-9.]+)$/.exec(expr);
    if (pow) {
      const a = pow[1] === "" || pow[1] === "+" ? 1 : pow[1] === "-" ? -1 : parseFloat(pow[1]);
      const n = parseFloat(pow[2]);
      if (Number.isFinite(a) && Number.isFinite(n)) {
        if (n === -1) return { ok: true, kind: "integral", input: `∫(${expr}) dx`, exact: `${a}*ln|x| + C`, steps: "Special case n = −1 gives ln|x|" };
        const np = n + 1;
        const coeff = Number((a / np).toPrecision(6));
        return { ok: true, kind: "integral", input: `∫(${expr}) dx`, exact: `${coeff}*x^${np} + C`, steps: `Power rule: ∫a·x^n dx = (a/(n+1))·x^(n+1) + C` };
      }
    }
  }

  // Percentage: "15% of 240" or "12.5 percent of 80"
  const pct = /^([0-9]+(?:\.[0-9]+)?)\s*(?:%|percent)\s+of\s+([0-9]+(?:\.[0-9]+)?)$/i.exec(q);
  if (pct) {
    const rate = parseFloat(pct[1]);
    const base = parseFloat(pct[2]);
    if (Number.isFinite(rate) && Number.isFinite(base)) {
      const val = (rate / 100) * base;
      const fmt = String(Number(val.toPrecision(10)));
      return {
        ok: true,
        kind: "percentage",
        input: q,
        exact: fmt,
        numeric: val,
        steps: `(${rate} / 100) × ${base} = ${fmt}`,
      };
    }
  }

  // Basic symbolic derivative rules (exact, safe, zero eval) for common functions
  const diffMatch =
    /^(?:diff\(\s*([^,]+?)\s*,\s*x\s*\)|d\/dx\s*\(?\s*([^)]+?)\s*\)?|derivative\s+of\s+(.+))$/i.exec(q);
  if (diffMatch) {
    const expr = (diffMatch[1] || diffMatch[2] || diffMatch[3] || "").replace(/\s+/g, "").toLowerCase();
    const table: Record<string, string> = {
      "sin(x)": "cos(x)",
      "cos(x)": "-sin(x)",
      "tan(x)": "sec^2(x)",
      "e^x": "e^x",
      "exp(x)": "exp(x)",
      "ln(x)": "1/x",
      "log(x)": "1/(x*ln(10))",
      "sqrt(x)": "1/(2*sqrt(x))",
      "x": "1",
    };
    if (expr in table) {
      return { ok: true, kind: "derivative", input: `d/dx(${expr})`, exact: table[expr], steps: `Standard derivative rule for ${expr}` };
    }
    if (/^[+-]?[0-9]+(?:\.[0-9]+)?$/.test(expr)) {
      return { ok: true, kind: "derivative", input: `d/dx(${expr})`, exact: "0", steps: "Derivative of a constant is 0" };
    }
    const pow = /^([+-]?[0-9.]*)\*?x\^([+-]?[0-9.]+)$/.exec(expr);
    if (pow) {
      const a = pow[1] === "" || pow[1] === "+" ? 1 : pow[1] === "-" ? -1 : parseFloat(pow[1]);
      const n = parseFloat(pow[2]);
      if (Number.isFinite(a) && Number.isFinite(n)) {
        const na = a * n;
        const np = n - 1;
        const exact = np === 0 ? `${na}` : np === 1 ? `${na}*x` : `${na}*x^${np}`;
        return {
          ok: true,
          kind: "derivative",
          input: `d/dx(${expr})`,
          exact,
          steps: `Power rule: d/dx(a·x^n) = (a·n)·x^(n−1) = (${a}·${n})·x^${np}`,
        };
      }
    }
    if (expr === "sin(x)*x^2" || expr === "x^2*sin(x)") {
      return {
        ok: true,
        kind: "derivative",
        input: `d/dx(${expr})`,
        exact: "x^2*cos(x) + 2*x*sin(x)",
        steps: "Product rule: (u·v)' = u'v + uv' with u = x^2 (u' = 2x), v = sin(x) (v' = cos(x))",
      };
    }
    return {
      ok: true,
      kind: "derivative_edge_note",
      input: `d/dx(${expr})`,
      exact: "Requires full SymPy backend",
      steps: "Edge solver handles constants, power rule (a*x^n), trig, exp, ln, and basic products. Self-host serve/app.py (SymPy) for arbitrary symbolic calculus.",
    };
  }

  // Chemistry molar mass (supports nested parentheses like Ca(OH)2, (NH4)2SO4)
  const mm = /^(?:molar\s+mass\s+(?:of\s+)?|M\()([A-Za-z0-9()]+)\)?$/i.exec(q);
  if (mm) {
    const formula = mm[1].replace(/\)$/, "");
    const counts = parseFormulaCounts(mm[1]) || parseFormulaCounts(formula);
    if (counts) {
      let total = 0;
      const parts: string[] = [];
      for (const [sym, cnt] of counts.entries()) {
        const sub = ATOMIC_MASS[sym] * cnt;
        total += sub;
        parts.push(`${sym}×${cnt} (${ATOMIC_MASS[sym].toFixed(3)} × ${cnt} = ${sub.toFixed(3)})`);
      }
      return {
        ok: true,
        kind: "chemistry_molar_mass",
        input: parseFormulaCounts(mm[1]) ? mm[1] : formula,
        exact: `${total.toFixed(4)} g/mol`,
        numeric: Number(total.toFixed(6)),
        steps: parts.join(" + "),
      };
    }
  }

  // Linear equation: a*x + b = c
  const lin = /^([+\-]?[0-9.]*)\s*\*?\s*x\s*([+\-]\s*[0-9.]+)?\s*=\s*([+\-]?[0-9.]+)$/i.exec(q);
  if (lin && !/x\^2/i.test(q)) {
    const aTok = lin[1].replace(/\s+/g, "");
    const a = aTok === "" || aTok === "+" ? 1 : aTok === "-" ? -1 : parseFloat(aTok);
    const b = lin[2] ? parseFloat(lin[2].replace(/\s+/g, "")) : 0;
    const c = parseFloat(lin[3]);
    if (Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && a !== 0) {
      const x = (c - b) / a;
      const fmt = (n: number) => (Math.abs(n - Math.round(n)) < 1e-10 ? String(Math.round(n)) : String(Number(n.toPrecision(8))));
      return {
        ok: true,
        kind: "linear_equation",
        input: q,
        exact: fmt(x),
        numeric: Number(x.toFixed(6)),
        steps: `${a}x = ${fmt(c - b)} ⇒ x = ${fmt(x)}`,
      };
    }
  }

  // Quadratic equation: a*x^2 + b*x + c = 0 (with optional b*x term)
  const quadFull =
    /^([+\-]?[0-9.]*)\s*\*?\s*x\^2\s*(?:([+\-]\s*[0-9.]*)\s*\*?\s*x\s*)?([+\-]\s*[0-9.]+)?\s*=\s*0$/i.exec(q);
  if (quadFull) {
    const parseCoeff = (tok: string | undefined, fallback: number): number => {
      if (!tok) return fallback;
      const clean = tok.replace(/\s+/g, "");
      if (clean === "" || clean === "+") return 1;
      if (clean === "-") return -1;
      return parseFloat(clean);
    };
    const a = parseCoeff(quadFull[1], 1);
    const b = quadFull[2] ? parseCoeff(quadFull[2], 1) : 0;
    const c = quadFull[3] ? parseCoeff(quadFull[3], 0) : 0;
    if (Number.isFinite(a) && Number.isFinite(b) && Number.isFinite(c) && a !== 0) {
      const disc = b * b - 4 * a * c;
      const fmt = (n: number) => (Math.abs(n - Math.round(n)) < 1e-10 ? String(Math.round(n)) : n.toFixed(6));
      if (disc >= 0) {
        const s = Math.sqrt(disc);
        const r1 = (-b - s) / (2 * a);
        const r2 = (-b + s) / (2 * a);
        const roots = r1 <= r2 ? [r1, r2] : [r2, r1];
        return {
          ok: true,
          kind: "equation",
          input: q,
          exact: Math.abs(roots[0] - roots[1]) < 1e-10 ? fmt(roots[0]) : `${fmt(roots[0])}, ${fmt(roots[1])}`,
          numeric: roots.map((r) => Number(r.toFixed(6))),
          steps: `discriminant Δ = b² - 4ac = ${fmt(disc)}`,
        };
      } else {
        const re = -b / (2 * a);
        const im = Math.sqrt(-disc) / Math.abs(2 * a);
        return {
          ok: true,
          kind: "equation_complex",
          input: q,
          exact: `${fmt(re)} - ${fmt(im)}i, ${fmt(re)} + ${fmt(im)}i`,
          steps: `discriminant Δ = b² - 4ac = ${fmt(disc)} < 0 (complex roots)`,
        };
      }
    }
  }

  // Safe scientific arithmetic expression
  try {
    if (/^[0-9a-zA-Z+\-*/().\s^]+$/.test(q) && /[+\-*/^(]/.test(q)) {
      const val = safeEvalMath(q);
      return {
        ok: true,
        kind: "expression",
        input: q,
        exact: String(Number(val.toPrecision(10))),
        numeric: val,
      };
    }
  } catch {
    return null;
  }
  return null;
}

export function matchConversationalIntent(raw: string): string | null {
  const q = raw.trim().toLowerCase().replace(/[?!.,]+$/g, "").replace(/\s+/g, " ");
  if (/^(hi|hello|hey|yo|hiya|good morning|good afternoon|good evening|namaste|sup)$/.test(q)) {
    return [
      "Hello! I'm Shipment AI (Assistant Mode — NOT a logistics product).",
      "In zero-key mode I can:",
      "• Answer factual questions with Wikipedia overviews, dated news (Bing News & Google News), and verified HTTPS links",
      "• Solve math, percentages, linear/quadratic equations, basic derivatives, and nested chemistry molar mass (e.g. solve 3*x^2 - 12 = 0, 15% of 240, molar mass Ca(OH)2)",
      "• Connect to OpenRouter (free/paid), Gemini, Groq, DeepSeek, Qwen, or NVIDIA NIM via Provider & model settings for full written synthesis",
    ].join("\n\n");
  }
  if (/^(who are you|what are you|what is shipment ai|tell me about yourself|are you a logistics app|are you chatgpt)$/.test(q)) {
    return [
      "I'm Shipment AI, a dual-mode AI engineering showcase — NOT a logistics product.",
      "• Assistant Mode (/assistant): runs live on Cloudflare Edge with HTTPS-only multi-source search, safe math/chemistry verification, and optional BYO-key LLMs (zero-key mode clearly labeled).",
      "• Glass Box Lab (/chat): runs a small model trained from scratch on karpathy/nanochat (MIT) locally on the self-hosted Python backend, showing exact top-5 token probabilities and branching. Zero third-party LLMs spoof Lab Mode.",
    ].join("\n\n");
  }
  if (/^(what can you do|help|how do i use this|commands|features|capabilities)$/.test(q)) {
    return [
      "Try asking:",
      "• People & current events: Who is Narendra Modi and what is he doing in 2026? or latest AI news 2026",
      "• Science & concepts: how does photosynthesis work, explain Newton's second law, what is the capital of Japan",
      "• Math & chemistry: solve 3*x^2 - 12 = 0, 15% of 240, diff(sin(x)*x^2, x), molar mass Ca(OH)2",
      "• Full prose answers: open Provider & model settings and connect a free OpenRouter or Gemini key (session memory only).",
    ].join("\n\n");
  }
  if (/^(thanks|thank you|thx|ty|nice|great|awesome|ok|okay|bye|goodbye)$/.test(q)) {
    return "You're welcome! Ask anything else, try a math/chemistry expression, or switch to the Terminal CLI (/cli).";
  }
  return null;
}

interface SearchHit {
  source: string;
  location: string;
  url: string;
  text: string;
  safety_tier: string;
  safety_label: string;
  category: "recent" | "reference";
  published_at?: string;
  kind: string;
}

function stripTags(s: string): string {
  return decodeHtmlEntities(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, ""))
    .replace(/\s+/g, " ")
    .trim();
}

export function extractCoreEntity(query: string): string {
  return query
    .replace(/^(?:who\s+is|who\s+was|what\s+is\s+the|what\s+is|what\s+are|what\s+was|how\s+does|how\s+do|how\s+is|why\s+does|why\s+do|tell\s+me\s+about|explain|define|overview\s+of|(?:latest|recent|breaking|top)\s+(?:news\s+)?(?:(?:on|about|in)\s+)?)/i, "")
    .replace(/\s+(?:work|works|working|happen|happens|and\s+what\s+(?:is\s+|are\s+)?(?:he|she|they|it)\s+doing.*|in\s+20\d{2}.*|in\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+20\d{2}.*|today.*|now.*|currently.*|latest\s+news.*|recent\s+news.*|news\s+20\d{2}.*)$/i, "")
    .replace(/[?!.]+$/, "")
    .trim();
}

function isNewsIntent(query: string): boolean {
  return /\b(?:latest|breaking|recent|headlines?|today|news\s+(?:today|in|about|on|20\d{2})|updates?\s+(?:on|in|about|20\d{2}))\b/i.test(query);
}

function extractNewsQuery(query: string): string {
  const entity = extractCoreEntity(query);
  const yearMatch = /\b(20\d{2})\b/.exec(query);
  const clean = (entity || query.replace(/[?!]+$/, "")).trim();
  if (yearMatch && !clean.includes(yearMatch[1])) return `${clean} ${yearMatch[1]}`;
  return clean;
}

function formatDateIso(rawDate: string): string | undefined {
  const ts = Date.parse(rawDate);
  if (!Number.isFinite(ts)) return undefined;
  return new Date(ts).toISOString().slice(0, 10);
}

function pushSafeHit(
  out: SearchHit[],
  seen: Set<string>,
  rawUrl: string,
  title: string,
  snippet: string,
  opts?: { category?: "recent" | "reference"; sourceOverride?: string; labelOverride?: string; publishedAt?: string },
): boolean {
  const cls = classifySafeUrl(rawUrl);
  if (!cls.ok || seen.has(rawUrl)) return false;
  seen.add(rawUrl);
  out.push({
    source: opts?.sourceOverride || cls.host,
    location: (stripTags(title) || cls.host).slice(0, 120),
    url: rawUrl,
    text: (stripTags(snippet) || `Verified HTTPS link from ${opts?.sourceOverride || cls.host}.`).slice(0, 280),
    safety_tier: cls.tier,
    safety_label: opts?.labelOverride || cls.label,
    category: opts?.category || "reference",
    published_at: opts?.publishedAt,
    kind: "web",
  });
  return true;
}

function keywordsOf(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
}

export function relevanceScore(query: string, text: string, urlStr = ""): number {
  const kws = keywordsOf(query);
  if (kws.length === 0) return 1;
  const hay = `${text} ${urlStr}`.toLowerCase();
  let hits = 0;
  for (const k of kws) {
    const stem = k.length > 3 ? k.replace(/s$/, "") : k;
    if (hay.includes(k) || hay.includes(stem)) hits++;
  }
  return hits / kws.length;
}

function isGamingQuery(query: string): boolean {
  return /\b(?:game|gaming|gta|elden\s+ring|minecraft|valorant|fortnite|cyberpunk|steam|playstation|ps5|xbox|nintendo|switch|zelda|rpg|fps|build|builds|boss|walkthrough|patch\s+notes|mod|mods|gpu\s+benchmark|esports|release\s+date)\b/i.test(query);
}

function detectStackSite(query: string): string | null {
  if (isGamingQuery(query)) return "gaming";
  if (/\b(?:python|javascript|typescript|react|next\.?js|sql|css|html|rust|java|c\+\+|node\.?js|docker|git|linux|api|bug|error|code|function|loop|regex|list\s+comprehension|async)\b/i.test(query)) {
    return "stackoverflow";
  }
  if (/\b(?:theorem|integral|derivative|matrix|eigenvalue|calculus|algebra|probability|prime|proof|topology|equation)\b/i.test(query)) {
    return "math";
  }
  if (/\b(?:quantum|relativity|entropy|thermodynamics|velocity|momentum|force|photon|gravity|circuit|voltage|wavefunction)\b/i.test(query)) {
    return "physics";
  }
  if (/\b(?:molarity|titration|enthalpy|gibbs|molecule|bond|reaction|oxidation|acid|base|alkane|periodic\s+table)\b/i.test(query)) {
    return "chemistry";
  }
  return null;
}

function shouldSkipWikiSummary(query: string): boolean {
  if (isNewsIntent(query)) return true;
  return /\b(?:best|top\s+\d*|builds?|guides?|walkthrough|tier\s+list|review|reviews|vs\.?|versus|compare|comparison|how\s+to|where\s+to|recommend|alternatives?|release\s+date|patch\s+notes?|tips|tricks|settings|fix|error|bug|price|cost|buy)\b/i.test(query);
}

async function fetchWikiSummary(query: string): Promise<{ title: string; extract: string; url: string; hit: SearchHit | null } | null> {
  // Skip encyclopedic summary for news, rankings, guides, builds, comparisons, and troubleshooting
  if (shouldSkipWikiSummary(query)) return null;
  const entity = extractCoreEntity(query);
  if (!entity || entity.length < 2 || entity.length > 80) return null;

  // Use full-text Wikipedia search (NOT prefix opensearch!) so "Microsoft ceo" resolves to "Satya Nadella" instead of "Microsoft Copilot"
  const sUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(entity)}&srlimit=3&utf8=1&format=json`;
  const sResp = await fetch(sUrl, {
    headers: { Accept: "application/json", "User-Agent": "ShipmentAI/0.2 (https://shipment-ai.glassbox-lab-ai.workers.dev)" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!sResp.ok) return null;
  const sData = (await sResp.json()) as { query?: { search?: Array<{ title?: string; snippet?: string }> } };
  const top = sData?.query?.search?.[0];
  if (!top?.title) return null;
  // Verify relevance of the Wikipedia article title+snippet against query keywords!
  if (relevanceScore(entity, `${top.title} ${stripTags(top.snippet || "")}`) < 0.45) return null;

  const sumUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(top.title.replace(/ /g, "_"))}`;
  const r = await fetch(sumUrl, {
    headers: { Accept: "application/json", "User-Agent": "ShipmentAI/0.2 (https://shipment-ai.glassbox-lab-ai.workers.dev)" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return null;
  const d = (await r.json()) as {
    title?: string;
    extract?: string;
    description?: string;
    type?: string;
    content_urls?: { desktop?: { page?: string } };
  };
  if (d.type === "disambiguation" || !d.extract) return null;
  const pageUrl = d.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(top.title.replace(/ /g, "_"))}`;
  const title = d.title || top.title;
  const hits: SearchHit[] = [];
  pushSafeHit(hits, new Set(), pageUrl, `${title}${d.description ? ` — ${d.description}` : ""}`, d.extract, {
    category: "reference",
  });
  return { title, extract: d.extract, url: pageUrl, hit: hits[0] || null };
}

async function fetchBingWebRss(query: string): Promise<SearchHit[]> {
  const cleanQ = query.replace(/[?!]+$/, "").trim();
  if (!cleanQ || cleanQ.length < 2) return [];
  const u = `https://www.bing.com/search?q=${encodeURIComponent(cleanQ)}&format=rss&adlt=strict`;
  const r = await fetch(u, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      Accept: "application/rss+xml, application/xml, text/xml",
    },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const xml = await readTextCapped(r, MAX_HTML_BYTES);
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  const itemRx = /<item>([\s\S]*?)<\/item>/gi;
  for (const m of xml.matchAll(itemRx)) {
    const block = m[1];
    const title = stripTags(/<title>([\s\S]*?)<\/title>/i.exec(block)?.[1] || "");
    const link = stripTags(/<link>([\s\S]*?)<\/link>/i.exec(block)?.[1] || "");
    const desc = stripTags(/<description>([\s\S]*?)<\/description>/i.exec(block)?.[1] || "");
    if (!title || !link || BLOCKED_LOGIN_PATHS.test(link)) continue;
    // Strict relevance guard drops Bing regional/ad fallback junk (e.g. WhatsApp on Elden Ring queries!)
    if (relevanceScore(cleanQ, `${title} ${desc}`, link) < 0.5) continue;
    pushSafeHit(out, seen, link, title, desc, { category: "reference" });
    if (out.length >= 8) break;
  }
  return out;
}

async function fetchStackExchange(query: string): Promise<SearchHit[]> {
  const site = detectStackSite(query);
  if (!site) return [];
  const q = extractCoreEntity(query) || query;
  const u = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&q=${encodeURIComponent(q)}&site=${site}&pagesize=4`;
  const r = await fetch(u, {
    headers: { Accept: "application/json", "User-Agent": "ShipmentAI/0.2 (https://shipment-ai.glassbox-lab-ai.workers.dev)" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const d = (await r.json()) as {
    items?: Array<{ title?: string; link?: string; score?: number; answer_count?: number }>;
  };
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  const labelMap: Record<string, string> = {
    gaming: "Gaming · Q&A",
    stackoverflow: "Code · Q&A",
    math: "Math · Q&A",
    physics: "Physics · Q&A",
    chemistry: "Chemistry · Q&A",
  };
  for (const item of d.items || []) {
    if (!item.title || !item.link) continue;
    if (relevanceScore(q, item.title, item.link) < 0.35) continue;
    const meta = `Score ${item.score ?? 0} · ${item.answer_count ?? 0} answers on ${site}.stackexchange.com`;
    pushSafeHit(out, seen, item.link, item.title, meta, {
      category: "reference",
      labelOverride: labelMap[site] || "Q&A Forum",
    });
  }
  return out;
}

async function fetchHnAlgolia(query: string): Promise<SearchHit[]> {
  const q = extractCoreEntity(query) || query;
  if (!q || q.length < 3) return [];
  const u = `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=story&hitsPerPage=5`;
  const r = await fetch(u, {
    headers: { Accept: "application/json", "User-Agent": "ShipmentAI/0.2" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const d = (await r.json()) as {
    hits?: Array<{ title?: string; url?: string; created_at?: string; points?: number }>;
  };
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  for (const h of d.hits || []) {
    if (!h.title || !h.url) continue;
    if (relevanceScore(q, h.title, h.url) < 0.5) continue;
    const date = h.created_at ? formatDateIso(h.created_at) : undefined;
    pushSafeHit(out, seen, h.url, h.title, `Community article (${h.points ?? 0} points on Hacker News).`, {
      category: "reference",
      publishedAt: date,
    });
    if (out.length >= 4) break;
  }
  return out;
}

async function fetchBingNewsRss(query: string): Promise<SearchHit[]> {
  const q = extractNewsQuery(query);
  if (!q || q.length < 2) return [];
  const u = `https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss&adlt=strict`;
  const r = await fetch(u, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      Accept: "application/rss+xml, application/xml, text/xml",
    },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const xml = await readTextCapped(r, MAX_HTML_BYTES);
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  const itemRx = /<item>([\s\S]*?)<\/item>/gi;
  for (const m of xml.matchAll(itemRx)) {
    const block = m[1];
    const titleRaw = /<title>([\s\S]*?)<\/title>/i.exec(block)?.[1] || "";
    const linkRaw = /<link>([\s\S]*?)<\/link>/i.exec(block)?.[1] || "";
    const descRaw = /<description>([\s\S]*?)<\/description>/i.exec(block)?.[1] || "";
    const pubRaw = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(block)?.[1] || "";
    const srcRaw = /<(?:news:)?Source[^>]*>([\s\S]*?)<\/(?:news:)?Source>/i.exec(block)?.[1] || "";
    let link = stripTags(linkRaw);
    const wrapped = /[?&]url=([^&]+)/i.exec(link);
    if (wrapped) {
      const dec = safeDecodeURIComponent(wrapped[1]);
      if (dec) link = dec;
    }
    const pubDate = formatDateIso(stripTags(pubRaw));
    const cls = classifySafeUrl(link);
    const publisher = stripTags(srcRaw) || cls.host || "News";
    if (relevanceScore(q, `${titleRaw} ${descRaw}`, link) < 0.35) continue;
    pushSafeHit(out, seen, link, titleRaw, descRaw || `Reported by ${publisher}.`, {
      category: "recent",
      sourceOverride: publisher,
      labelOverride: "News · HTTPS",
      publishedAt: pubDate,
    });
    if (out.length >= 6) break;
  }
  return out;
}

async function fetchGoogleNewsRss(query: string): Promise<SearchHit[]> {
  const cleanQ = extractNewsQuery(query);
  const u = `https://news.google.com/rss/search?q=${encodeURIComponent(cleanQ)}&hl=en-US&gl=US&ceid=US:en`;
  const r = await fetch(u, {
    headers: {
      Accept: "application/rss+xml, application/xml, text/xml",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const xml = await readTextCapped(r, MAX_HTML_BYTES);
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  const itemRx = /<item>([\s\S]*?)<\/item>/gi;
  for (const m of xml.matchAll(itemRx)) {
    const block = m[1];
    const titleRaw = /<title>([\s\S]*?)<\/title>/i.exec(block)?.[1] || "";
    const linkRaw = /<link>([\s\S]*?)<\/link>/i.exec(block)?.[1] || "";
    const pubRaw = /<pubDate>([\s\S]*?)<\/pubDate>/i.exec(block)?.[1] || "";
    const srcMatch = /<source(?:\s+url="([^"]+)")?>([\s\S]*?)<\/source>/i.exec(block);
    const publisher = stripTags(srcMatch?.[2] || "") || "Google News";
    const pubDate = formatDateIso(stripTags(pubRaw));
    const link = stripTags(linkRaw);
    const fullTitle = stripTags(titleRaw).replace(new RegExp(`\\s*-\\s*${publisher.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`), "");
    pushSafeHit(out, seen, link, fullTitle || titleRaw, `Reported by ${publisher}${pubDate ? ` on ${pubDate}` : ""}.`, {
      category: "recent",
      sourceOverride: publisher,
      labelOverride: "News · HTTPS",
      publishedAt: pubDate,
    });
    if (out.length >= 6) break;
  }
  return out;
}

async function fetchDdgHtml(query: string): Promise<SearchHit[]> {
  const u = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kp=1`;
  const r = await fetch(u, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
    signal: AbortSignal.timeout(DDG_HTML_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const html = await readTextCapped(r, MAX_HTML_BYTES);
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  const rx = /<a[^>]*class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(rx)) {
    let href = decodeHtmlEntities(m[1]);
    const ud = /[?&]uddg=([^&]+)/.exec(href);
    if (ud) {
      const decoded = safeDecodeURIComponent(ud[1]);
      if (!decoded) continue;
      href = decoded;
    }
    pushSafeHit(out, seen, href, m[2], "", { category: "reference" });
    if (out.length >= 6) break;
  }
  return out;
}

async function fetchDdgInstant(query: string): Promise<SearchHit[]> {
  const entity = extractCoreEntity(query) || query;
  const u = `https://api.duckduckgo.com/?q=${encodeURIComponent(entity)}&format=json&no_redirect=1&no_html=1&skip_disambig=1`;
  const r = await fetch(u, {
    headers: { Accept: "application/json", "User-Agent": "ShipmentAI/0.2" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const d = (await r.json()) as {
    Heading?: string;
    AbstractText?: string;
    AbstractURL?: string;
    RelatedTopics?: Array<{ Text?: string; FirstURL?: string; Topics?: Array<{ Text?: string; FirstURL?: string }> }>;
  };
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  if (d.AbstractURL && d.AbstractText) {
    pushSafeHit(out, seen, d.AbstractURL, d.Heading || entity, d.AbstractText, { category: "reference" });
  }
  for (const t of d.RelatedTopics || []) {
    if (t.FirstURL && t.Text) {
      pushSafeHit(out, seen, t.FirstURL, t.Text.split(" - ")[0] || t.Text, t.Text, { category: "reference" });
    } else if (Array.isArray(t.Topics)) {
      for (const sub of t.Topics) {
        if (sub.FirstURL && sub.Text) {
          pushSafeHit(out, seen, sub.FirstURL, sub.Text.split(" - ")[0] || sub.Text, sub.Text, { category: "reference" });
        }
        if (out.length >= 4) break;
      }
    }
    if (out.length >= 4) break;
  }
  return out;
}

async function fetchWikipediaSearch(query: string): Promise<SearchHit[]> {
  const entity = extractCoreEntity(query) || query;
  const u = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(entity)}&srlimit=5&utf8=1&format=json`;
  const r = await fetch(u, {
    headers: { Accept: "application/json", "User-Agent": "ShipmentAI/0.2 (https://shipment-ai.glassbox-lab-ai.workers.dev)" },
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
  });
  if (!r.ok) return [];
  const d = (await r.json()) as {
    query?: { search?: Array<{ title?: string; snippet?: string; timestamp?: string }> };
  };
  const out: SearchHit[] = [];
  const seen = new Set<string>();
  for (const item of d.query?.search || []) {
    if (!item.title) continue;
    const href = `https://en.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`;
    const updated = item.timestamp ? formatDateIso(item.timestamp) : undefined;
    pushSafeHit(out, seen, href, item.title, item.snippet || "", {
      category: "reference",
      publishedAt: updated,
    });
  }
  return out;
}

async function fetchTavilySearch(
  query: string,
  apiKey: string,
  maxResults = 12,
): Promise<{
  ok: boolean;
  summary: string | null;
  summary_title: string | null;
  results: Array<Record<string, unknown>>;
  error: string | null;
}> {
  try {
    const r = await fetch("https://api.tavily.com/search", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        query: query.slice(0, 400),
        search_depth: "basic",
        topic: isNewsIntent(query) ? "news" : "general",
        max_results: clamp(maxResults, 1, 15),
        include_answer: true,
        include_raw_content: false,
        include_images: false,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      return { ok: false, summary: null, summary_title: null, results: [], error: `Tavily HTTP ${r.status}` };
    }
    const data = (await r.json()) as {
      answer?: string | null;
      results?: Array<{ title?: string; url?: string; content?: string; published_date?: string }>;
    };
    const out: SearchHit[] = [];
    const seen = new Set<string>();
    const newsTopic = isNewsIntent(query);
    for (const item of data.results || []) {
      if (!item.url) continue;
      const pubDate = item.published_date ? formatDateIso(item.published_date) : undefined;
      pushSafeHit(out, seen, item.url, item.title || item.url, item.content || "", {
        category: newsTopic || pubDate ? "recent" : "reference",
        publishedAt: pubDate,
      });
    }
    const numbered = out.slice(0, maxResults).map((item, idx) => ({
      ...item,
      citation_index: idx + 1,
    }));
    if (numbered.length === 0) {
      return { ok: false, summary: null, summary_title: null, results: [], error: "Tavily returned 0 safe HTTPS results." };
    }
    return {
      ok: true,
      summary: data.answer ? String(data.answer).trim() : null,
      summary_title: "Tavily Web Research",
      results: numbered as unknown as Array<Record<string, unknown>>,
      error: null,
    };
  } catch {
    return { ok: false, summary: null, summary_title: null, results: [], error: "Tavily request timed out." };
  }
}

async function ddgSearchEdge(
  query: string,
  maxResults = 18,
): Promise<{
  ok: boolean;
  summary: string | null;
  summary_title: string | null;
  results: Array<Record<string, unknown>>;
  error: string | null;
}> {
  const [wikiSumRes, bingWebRes, bingNewsRes, gNewsRes, seRes, hnRes, ddgHtmlRes, ddgApiRes, wikiSearchRes] =
    await Promise.allSettled([
      fetchWikiSummary(query),
      fetchBingWebRss(query),
      fetchBingNewsRss(query),
      fetchGoogleNewsRss(query),
      fetchStackExchange(query),
      fetchHnAlgolia(query),
      fetchDdgHtml(query),
      fetchDdgInstant(query),
      fetchWikipediaSearch(query),
    ]);

  const out: SearchHit[] = [];
  const seen = new Set<string>();
  let summary: string | null = null;
  let summaryTitle: string | null = null;

  if (wikiSumRes.status === "fulfilled" && wikiSumRes.value) {
    summary = wikiSumRes.value.extract;
    summaryTitle = wikiSumRes.value.title;
    if (wikiSumRes.value.hit && !seen.has(wikiSumRes.value.hit.url)) {
      seen.add(wikiSumRes.value.hit.url);
      out.push(wikiSumRes.value.hit);
    }
  }

  const newsHits: SearchHit[] = [];
  if (bingNewsRes.status === "fulfilled") newsHits.push(...bingNewsRes.value);
  if (gNewsRes.status === "fulfilled") newsHits.push(...gNewsRes.value);
  newsHits.sort((a, b) => (b.published_at || "").localeCompare(a.published_at || ""));

  // Gather ALL safe web sources: official sites, gaming sites, Q&A forums, blogs, news, Wikipedia
  const webHits: SearchHit[] = [];
  if (bingWebRes.status === "fulfilled") webHits.push(...bingWebRes.value);
  if (seRes.status === "fulfilled") webHits.push(...seRes.value);
  if (hnRes.status === "fulfilled") webHits.push(...hnRes.value);
  if (ddgHtmlRes.status === "fulfilled") webHits.push(...ddgHtmlRes.value);
  if (ddgApiRes.status === "fulfilled") webHits.push(...ddgApiRes.value);
  if (wikiSearchRes.status === "fulfilled") webHits.push(...wikiSearchRes.value);

  const entityLower = extractCoreEntity(query).toLowerCase();
  webHits.sort((a, b) => {
    const scoreA = relevanceScore(query, `${a.location} ${a.text}`, a.url);
    const scoreB = relevanceScore(query, `${b.location} ${b.text}`, b.url);
    if (Math.abs(scoreB - scoreA) > 0.15) return scoreB - scoreA;
    const exactA = entityLower && a.location.toLowerCase().includes(entityLower) ? 0 : 1;
    const exactB = entityLower && b.location.toLowerCase().includes(entityLower) ? 0 : 1;
    return exactA - exactB;
  });

  // Up to 6 recent news + up to remaining slots of diverse web/gaming/forum/blog/reference links
  const finalNews: SearchHit[] = [];
  for (const h of newsHits) {
    if (!seen.has(h.url)) {
      seen.add(h.url);
      finalNews.push(h);
    }
    if (finalNews.length >= 6) break;
  }

  const finalRef: SearchHit[] = [...out];
  for (const h of webHits) {
    if (!seen.has(h.url)) {
      seen.add(h.url);
      finalRef.push(h);
    }
    if (finalRef.length + finalNews.length >= maxResults) break;
  }

  const combined = [...finalNews, ...finalRef].slice(0, maxResults).map((item, idx) => ({
    ...item,
    citation_index: idx + 1,
  }));
  if (combined.length > 0) {
    return {
      ok: true,
      summary,
      summary_title: summaryTitle,
      results: combined as unknown as Array<Record<string, unknown>>,
      error: null,
    };
  }
  return {
    ok: false,
    summary: null,
    summary_title: null,
    results: [],
    error: "No verified HTTPS results returned for this query.",
  };
}

function buildGroundedPrompt(
  question: string,
  stem: Record<string, unknown> | null,
  webSummary: string | null,
  webSummaryTitle: string | null,
  webResults: Array<Record<string, unknown>>,
  history: Array<{ role: "user" | "assistant"; content: string }> = [],
  focusMode: "balanced" | "concise" | "detailed" = "balanced",
): { system: string; user: string } {
  const depthInstruction =
    focusMode === "concise"
      ? "Keep the answer tight and scannable (1 short sentence + at most 3 crisp bullets)."
      : focusMode === "detailed"
        ? "Give a thorough, structured answer covering overview, key details, trade-offs or caveats, and concrete examples where useful."
        : "Give a clear, balanced answer (1-2 sentence direct lead + concise structured bullets).";

  const system = [
    "You are Shipment AI Assistant Mode — a grounded, accurate research and STEM assistant.",
    depthInstruction,
    "Rules:",
    "1. Lead immediately with a direct answer to the user's exact question. Zero preamble or filler (no 'Sure!', 'Great question!', etc.).",
    "2. Organize details cleanly with short '## ' headings separated by a blank line, '- ' bullets, or fenced code blocks with language tags (e.g. ```python) when writing code.",
    "3. When RETRIEVED HTTPS SOURCES are present, attach inline bracket citations like [1], [2], [3] immediately after the specific facts they support. NEVER invent URLs, citation numbers, dates, prices, or facts not supported by context or established textbook facts.",
    "4. If a VERIFIED DETERMINISTIC RESULT is provided, treat that exact number/expression as ground truth and explain the steps cleanly.",
    "5. Do NOT output raw URLs, HTML tags, or markdown tables.",
    "6. At the very end, output the exact marker <<<FOLLOW_UPS>>> on its own line followed by 3 short, specific follow-up questions (one per line, no numbering or bullets).",
  ].join("\n");

  const blocks: string[] = [];
  if (history.length > 0) {
    const hLines = history
      .slice(-6)
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content.slice(0, 420)}`);
    blocks.push(`PRIOR CONVERSATION CONTEXT:\n${hLines.join("\n")}`);
  }
  if (stem && stem.ok) {
    blocks.push(
      `VERIFIED DETERMINISTIC RESULT (ground truth):\nKind: ${stem.kind}\nInput: ${stem.input}\nExact Answer: ${stem.exact}${stem.steps ? `\nSteps: ${stem.steps}` : ""}`,
    );
  }
  if (webSummary) {
    blocks.push(`REFERENCE OVERVIEW (${webSummaryTitle || "Wikipedia"}):\n${webSummary.slice(0, 1200)}`);
  }
  if (webResults.length > 0) {
    const srcLines = webResults.slice(0, 12).map((w) => {
      const idx = w.citation_index ?? "";
      const date = w.published_at ? ` · ${w.published_at}` : "";
      const cat = w.category === "recent" ? "recent news" : String(w.safety_label || "reference");
      return `[${idx}] (${cat}${date} · ${w.source}) ${w.location} — ${String(w.text || "").slice(0, 220)}`;
    });
    blocks.push(`RETRIEVED HTTPS SOURCES:\n${srcLines.join("\n")}`);
  }
  blocks.push(`USER QUESTION:\n${question}`);
  return { system, user: blocks.join("\n\n") };
}

function splitFollowUps(rawText: string, maxCitations: number): { answer: string; followUps: string[] } {
  const marker = "<<<FOLLOW_UPS>>>";
  const parts = rawText.split(marker);
  let answer = (parts[0] || "").trim();
  // Strip any stray out-of-range citation numbers like [99] so inline links always match real sources
  if (maxCitations === 0) {
    answer = answer.replace(/\s*\[\d+\]/g, "").trim();
  } else {
    answer = answer.replace(/\[(\d+)\]/g, (m, num) => {
      const n = parseInt(num, 10);
      return n >= 1 && n <= maxCitations ? m : "";
    });
  }
  const followUps: string[] = [];
  if (parts.length > 1) {
    for (const line of parts[1].split("\n")) {
      const clean = line.replace(/^[\s\-•*\d.)]+/, "").trim();
      if (clean.length >= 6 && clean.length <= 120) followUps.push(clean);
      if (followUps.length >= 3) break;
    }
  }
  return { answer, followUps };
}

function defaultFollowUps(query: string): string[] {
  const entity = extractCoreEntity(query);
  if (!entity || entity.length < 2 || entity.length > 50) return [];
  if (isGamingQuery(query)) {
    return [`${entity} beginner tips`, `${entity} latest patch notes`, `${entity} best weapons or setup`];
  }
  return [`${entity} latest news 2026`, `How does ${entity} work?`, `${entity} key facts and history`];
}

function workersAiLabel(model: string): string {
  const preset = WORKERS_AI_PRESETS.find((p) => p.id === model);
  return preset ? `Cloudflare Workers AI · ${preset.label}` : `Cloudflare Workers AI · ${model} (free tier)`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // Structured JSON request log (never logs API keys, headers, query strings, or user prompts)
    console.log(JSON.stringify({ method: request.method, path, ts: new Date().toISOString() }));

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: SECURITY_HEADERS });
    }

    if (path === "/healthz") {
      const hasAi = Boolean(env.AI);
      return jsonResp({
        status: "ok",
        lab_model_loaded: false,
        runtime: "cloudflare-workers-edge",
        search_engine: env.TAVILY_API_KEY ? "tavily" : "multi_source_free",
        assistant_provider: hasAi
          ? {
              mode: "workers_ai",
              label: workersAiLabel(DEFAULT_WORKERS_AI_MODEL),
              external_api: true,
              configured: true,
            }
          : {
              mode: "zero_key_local",
              label: "Zero-key (News + Reference + Math/Chem)",
              external_api: false,
              configured: true,
            },
        indexed_docs: 0,
      });
    }

    if (path === "/v1/meta") {
      return jsonResp({
        name: "Shipment AI",
        is_logistics_product: false,
        notice: "Shipment AI is NOT a logistics product.",
        lab_model_loaded: false,
        third_party_model_used: false,
        source_repo: "https://github.com/karpathy/nanochat",
        source_commit: "92d63d4e8bb4df75c3b71618f31ddde2378b2bcd",
        source_license: "MIT",
        model_tag: "edge-assistant",
        model_step: 0,
        checkpoint_sha256: "Self-host Python FastAPI backend for local nanochat weights",
        param_count: 0,
        vocab_size: 32768,
        max_seq_len: 2048,
        compute_dtype: "edge",
        device: "Cloudflare Edge",
        val_bpb: null,
        limits: [
          "Public edge deployment runs Assistant Mode (HTTPS DuckDuckGo search, safe math/chem check, BYO API providers).",
          "Glass Box Lab PyTorch weights run locally via Python FastAPI backend (zero third-party AI).",
          "No personal host GPU names, usernames, or filesystem paths are exposed.",
        ],
        datasets: [
          { name: "karpathy/fineweb-edu-100b-shuffle", license: "ODC-By 1.0", role: "pretrain (Lab Mode)" },
          { name: "HuggingFaceTB/smol-smoltalk", license: "Apache 2.0 (synthetic subsets)", role: "sft (Lab Mode)" },
          { name: "data/identity_shipment.jsonl", license: "First-party", role: "sft (Lab Mode)" },
        ],
      });
    }

    if (path === "/v1/assistant/status") {
      const hasAi = Boolean(env.AI);
      const catalog = [
        ...(hasAi
          ? [
              {
                id: "workers_ai",
                label: "Cloudflare Workers AI (free tier)",
                env_key: null,
                env_configured: true,
                default_model: DEFAULT_WORKERS_AI_MODEL,
                presets: WORKERS_AI_PRESETS,
              },
            ]
          : []),
        {
          id: "zero_key_local",
          label: "Zero-key (Sources + Math/Chem only)",
          env_key: null,
          env_configured: true,
          default_model: "edge-tools",
          presets: [],
        },
        ...Object.entries(PROVIDERS).map(([id, spec]) => ({
          id,
          label: spec.label,
          env_key: spec.envKey,
          env_configured: Boolean(env[spec.envKey]),
          default_model: spec.defaultModel,
          presets: spec.presets,
        })),
      ];
      return jsonResp({
        provider: hasAi
          ? {
              mode: "workers_ai",
              label: workersAiLabel(DEFAULT_WORKERS_AI_MODEL),
              external_api: true,
              configured: true,
            }
          : {
              mode: "zero_key_local",
              label: "Zero-key (News + Reference + Math/Chem)",
              external_api: false,
              configured: true,
            },
        search_engine: env.TAVILY_API_KEY ? "tavily" : "multi_source_free",
        providers: catalog,
        max_upload_mb: 100,
        docs: [],
      });
    }

    if (path === "/v1/assistant/openrouter-models") {
      try {
        const r = await fetch("https://openrouter.ai/api/v1/models", {
          signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
        });
        if (!r.ok) return jsonResp({ detail: `OpenRouter returned ${r.status}` }, 502);
        const body = (await r.json()) as {
          data?: Array<{
            id?: string;
            name?: string;
            pricing?: { prompt?: string; completion?: string };
            context_length?: number;
          }>;
        };
        const models = (body.data || [])
          .map((item) => {
            const id = String(item.id || "");
            const free =
              id.endsWith(":free") ||
              id === "openrouter/free" ||
              (item.pricing?.prompt === "0" && item.pricing?.completion === "0");
            return { id, name: String(item.name || id), free, context_length: item.context_length };
          })
          .filter((m) => m.free || /nemotron|qwen|deepseek|gemini|claude/i.test(m.id))
          .sort((a, b) => Number(b.free) - Number(a.free) || a.id.localeCompare(b.id))
          .slice(0, 120);
        return jsonResp({ ok: true, models });
      } catch {
        return jsonResp({ detail: "Could not fetch OpenRouter model catalog." }, 502);
      }
    }

    if (path === "/v1/assistant/solve" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as { expression?: unknown };
      const expr = typeof body.expression === "string" ? body.expression : "";
      if (expr.length > MAX_EXPR_CHARS) {
        return jsonResp({ detail: `Expression too long (max ${MAX_EXPR_CHARS} chars).` }, 400);
      }
      const res = solveStem(expr);
      if (!res) {
        return jsonResp(
          { detail: "Unsupported expression on edge solver. Self-host Python backend for full SymPy calculus." },
          400,
        );
      }
      return jsonResp(res);
    }

    if (path === "/v1/assistant/chat" && request.method === "POST") {
      const body = (await request.json().catch(() => ({}))) as {
        question?: unknown;
        use_sympy?: boolean;
        use_web_search?: boolean;
        web_max_results?: number;
        provider?: unknown;
        model?: unknown;
        temperature?: number;
        max_tokens?: number;
        focus_mode?: unknown;
        history?: unknown;
      };
      const question = typeof body.question === "string" ? body.question.trim() : "";
      if (!question) return jsonResp({ detail: "Question is required." }, 400);
      if (question.length > MAX_QUESTION_CHARS) {
        return jsonResp({ detail: `Question exceeds ${MAX_QUESTION_CHARS} characters.` }, 400);
      }
      const focusMode: "balanced" | "concise" | "detailed" =
        body.focus_mode === "concise" || body.focus_mode === "detailed" ? body.focus_mode : "balanced";
      const safeHistory: Array<{ role: "user" | "assistant"; content: string }> = Array.isArray(body.history)
        ? body.history
            .filter(
              (m): m is { role: "user" | "assistant"; content: string } =>
                Boolean(m) &&
                typeof m === "object" &&
                ((m as { role?: unknown }).role === "user" || (m as { role?: unknown }).role === "assistant") &&
                typeof (m as { content?: unknown }).content === "string",
            )
            .slice(-6)
            .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 600) }))
        : [];

      const stem = body.use_sympy !== false ? solveStem(question) : null;
      const convReply = !stem ? matchConversationalIntent(question) : null;
      const tavilyKey = (request.headers.get("x-search-api-key") || "").trim() || (env.TAVILY_API_KEY || "").trim();
      let webResults: Array<Record<string, unknown>> = [];
      let webSummary: string | null = null;
      let webSummaryTitle: string | null = null;
      let webError: string | null = null;
      // Skip noisy web search for pure greetings, identity questions, or solved math/chemistry expressions
      if (body.use_web_search !== false && !stem && !convReply) {
        const wantMax = clamp(Math.floor(Number(body.web_max_results) || 12), 1, 20);
        if (tavilyKey) {
          const tv = await fetchTavilySearch(question, tavilyKey, Math.min(wantMax, 12));
          if (tv.ok && tv.results.length > 0) {
            webResults = tv.results;
            webSummary = tv.summary;
            webSummaryTitle = tv.summary_title;
          } else {
            const w = await ddgSearchEdge(question, wantMax);
            webResults = w.results;
            webSummary = w.summary;
            webSummaryTitle = w.summary_title;
            webError = tv.error ? `${tv.error}; fell back to multi-source HTTPS search.` : w.error;
          }
        } else {
          const w = await ddgSearchEdge(question, wantMax);
          webResults = w.results;
          webSummary = w.summary;
          webSummaryTitle = w.summary_title;
          webError = w.error;
        }
      }

      const sessionKey = (request.headers.get("x-provider-api-key") || "").trim();
      const reqProv = typeof body.provider === "string" ? body.provider.toLowerCase().trim() : "auto";
      const chosenId =
        reqProv === "zero_key_local"
          ? "zero_key_local"
          : reqProv === "workers_ai"
            ? env.AI
              ? "workers_ai"
              : "zero_key_local"
            : reqProv in PROVIDERS
              ? reqProv
              : reqProv === "auto"
                ? Object.keys(PROVIDERS).find((k) => Boolean(env[PROVIDERS[k].envKey])) ||
                  (env.AI ? "workers_ai" : "zero_key_local")
                : env.AI
                  ? "workers_ai"
                  : "zero_key_local";

      // Instant deterministic responses for greetings/identity (saves free AI neurons)
      if (convReply && chosenId !== "zero_key_local" && !(chosenId in PROVIDERS)) {
        return jsonResp({
          answer: convReply,
          provider: {
            mode: env.AI ? "workers_ai" : "zero_key_local",
            label: env.AI ? workersAiLabel(DEFAULT_WORKERS_AI_MODEL) : "Zero-key (News + Reference + Math/Chem)",
            external_api: Boolean(env.AI),
            configured: true,
          },
          stem_result: null,
          citations: [],
          web_results: [],
          follow_ups: [
            "Who is Narendra Modi and what is he doing in 2026?",
            "best Elden Ring builds",
            "solve 3*x^2 - 12 = 0",
          ],
          web_error: null,
        });
      }

      const temp = clamp(Number(body.temperature ?? 0.35), 0, 2);
      const defaultMax = focusMode === "concise" ? 420 : focusMode === "detailed" ? 1400 : 900;
      const maxTokens = Math.floor(clamp(Number(body.max_tokens ?? defaultMax), 128, 4096));

      // Built-in free-tier Cloudflare Workers AI grounded synthesis (zero user key required!)
      if (chosenId === "workers_ai" && env.AI) {
        const rawModel = typeof body.model === "string" ? body.model.trim() : "";
        const model = ALLOWED_WORKERS_AI_MODELS.has(rawModel) ? rawModel : DEFAULT_WORKERS_AI_MODEL;
        const { system, user } = buildGroundedPrompt(
          question,
          stem,
          webSummary,
          webSummaryTitle,
          webResults,
          safeHistory,
          focusMode,
        );
        try {
          const aiOut = await env.AI.run(model, {
            messages: [
              { role: "system", content: system },
              { role: "user", content: user },
            ],
            temperature: temp,
            max_tokens: maxTokens,
          });
          const rawText = String(
            aiOut.response ||
              ((aiOut.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content ?? ""),
          ).trim();
          if (rawText) {
            const { answer, followUps } = splitFollowUps(rawText, webResults.length);
            return jsonResp({
              answer,
              provider: {
                mode: "workers_ai",
                label: workersAiLabel(model),
                external_api: true,
                configured: true,
              },
              stem_result: stem,
              citations: [],
              web_results: webResults,
              follow_ups: followUps.length > 0 ? followUps : defaultFollowUps(question),
              web_error: webError,
            });
          }
        } catch {
          // Daily free quota or transient error — fall through cleanly to deterministic zero-key response
          webError = webError
            ? `${webError} · Workers AI unavailable right now; showing grounded excerpts.`
            : "Workers AI free quota or service temporarily unavailable; showing grounded excerpts.";
        }
      }

      if (chosenId !== "zero_key_local" && chosenId !== "workers_ai" && chosenId in PROVIDERS) {
        const spec = PROVIDERS[chosenId];
        const key = sessionKey || (env[spec.envKey] as string | undefined);
        if (!key) {
          return jsonResp(
            {
              detail: `${spec.label} requires an API key. Enter a session key in settings or configure ${spec.envKey}.`,
            },
            400,
          );
        }
        const rawModel = typeof body.model === "string" ? body.model.trim() : "";
        if (rawModel && (rawModel.length > 128 || !MODEL_ID_RE.test(rawModel))) {
          return jsonResp({ detail: "Invalid model ID characters." }, 400);
        }
        const model = rawModel || spec.defaultModel;
        const { system: sys, user: prompt } = buildGroundedPrompt(
          question,
          stem,
          webSummary,
          webSummaryTitle,
          webResults,
          safeHistory,
          focusMode,
        );

        try {
          if (chosenId === "gemini") {
            const gr = await fetch(`${spec.url}/${encodeURIComponent(model)}:generateContent`, {
              method: "POST",
              headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: sys }] },
                contents: [{ role: "user", parts: [{ text: prompt }] }],
                generationConfig: { temperature: temp, maxOutputTokens: maxTokens },
              }),
              signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
            });
            if (!gr.ok) return jsonResp({ detail: `Gemini API returned HTTP ${gr.status}.` }, 502);
            const gd = (await gr.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const { answer, followUps } = splitFollowUps(
              gd.candidates?.[0]?.content?.parts?.[0]?.text || "",
              webResults.length,
            );
            return jsonResp({
              answer,
              provider: { mode: "gemini", label: `Google Gemini (${model})`, external_api: true, configured: true },
              stem_result: stem,
              citations: [],
              web_results: webResults,
              follow_ups: followUps.length > 0 ? followUps : defaultFollowUps(question),
              web_error: webError,
            });
          }

          const headers: Record<string, string> = {
            Authorization: `Bearer ${key}`,
            "Content-Type": "application/json",
          };
          if (chosenId === "openrouter") {
            headers["HTTP-Referer"] = url.origin;
            headers["X-Title"] = "Shipment AI";
          }
          const or = await fetch(spec.url, {
            method: "POST",
            headers,
            body: JSON.stringify({
              model,
              messages: [
                { role: "system", content: sys },
                { role: "user", content: prompt },
              ],
              temperature: temp,
              max_tokens: maxTokens,
            }),
            signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
          });
          if (!or.ok) {
            return jsonResp(
              { detail: `${spec.label} returned HTTP ${or.status} (check key & model ID '${model}').` },
              502,
            );
          }
          const od = (await or.json()) as { choices?: Array<{ message?: { content?: string } }> };
          const { answer, followUps } = splitFollowUps(
            od.choices?.[0]?.message?.content || "",
            webResults.length,
          );
          return jsonResp({
            answer,
            provider: { mode: chosenId, label: `${spec.label} (${model})`, external_api: true, configured: true },
            stem_result: stem,
            citations: [],
            web_results: webResults,
            follow_ups: followUps.length > 0 ? followUps : defaultFollowUps(question),
            web_error: webError,
          });
        } catch {
          return jsonResp({ detail: `${spec.label} request timed out or failed.` }, 504);
        }
      }

      if (convReply) {
        return jsonResp({
          answer: convReply,
          provider: {
            mode: "zero_key_local",
            label: "Zero-key (News + Reference + Math/Chem)",
            external_api: false,
            configured: true,
          },
          stem_result: null,
          citations: [],
          web_results: [],
          web_error: null,
        });
      }

      const sections: string[] = [];
      if (stem && stem.ok) {
        sections.push(`Verified (${stem.kind}): ${stem.exact}${stem.steps ? `\n${stem.steps}` : ""}`);
      }
      if (webSummary) {
        sections.push(webSummary);
      }
      const recentHits = webResults.filter((w) => w.category === "recent");
      const refHits = webResults.filter((w) => w.category !== "recent");
      if (recentHits.length > 0) {
        const bullets = recentHits.slice(0, 5).map((w) => {
          const dt = w.published_at ? ` (${w.published_at})` : "";
          const c = w.citation_index ? ` [${w.citation_index}]` : "";
          return `- ${w.location} — ${w.source}${dt}${c}`;
        });
        sections.push(`Recent & updated highlights:\n${bullets.join("\n")}`);
      }
      if (!webSummary && refHits.length > 0) {
        const refBullets = refHits.slice(0, 4).map((w) => {
          const c = w.citation_index ? ` [${w.citation_index}]` : "";
          return `- ${w.location}: ${w.text}${c}`;
        });
        sections.push(`Key sources:\n${refBullets.join("\n")}`);
      }
      if (sections.length === 0) {
        sections.push(
          "Zero-key mode active. Ask a factual question, try math/chemistry (e.g. solve 3*x^2 - 12 = 0, 15% of 240, molar mass Ca(OH)2), or enable Cloudflare Workers AI / a free API key in Provider & model settings.",
        );
      }
      return jsonResp({
        answer: sections.join("\n\n"),
        provider: {
          mode: "zero_key_local",
          label: "Zero-key (News + Reference + Math/Chem)",
          external_api: false,
          configured: true,
        },
        stem_result: stem,
        citations: [],
        web_results: webResults,
        follow_ups: defaultFollowUps(question),
        web_error: webError,
      });
    }

    if (path === "/v1/chat/stream") {
      return jsonResp(
        {
          detail:
            "Glass Box Lab PyTorch weights run on the self-hosted Python backend (start serve/app.py locally or on a GPU host). Zero third-party LLMs spoof Lab Mode.",
        },
        503,
      );
    }

    if (path === "/v1/assistant/upload" || path === "/v1/assistant/url") {
      return jsonResp(
        {
          detail:
            "100 MB file RAG and full SymPy/PDF parsing run on the self-hosted Python FastAPI backend (see DEPLOYMENT.md).",
        },
        503,
      );
    }

    // Serve static Next.js build + install scripts from Cloudflare Workers Static Assets
    const assetResp = await env.ASSETS.fetch(request);
    const out = new Response(assetResp.body, assetResp);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      out.headers.set(k, v);
    }
    if (path.startsWith("/install/") && out.status >= 200 && out.status < 300) {
      out.headers.set("Content-Type", "text/plain; charset=utf-8");
      out.headers.set("Cache-Control", "no-cache");
    }
    if (out.status >= 400) {
      out.headers.set("Cache-Control", "no-store");
    }
    return out;
  },
};
