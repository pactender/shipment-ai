"""Multi-provider BYO-key LLM adapter for Assistant Mode (clearly badged; never used in Lab Mode!).

Supports:
- zero_key_local : Honest local-only mode (DuckDuckGo web search + SymPy + BM25 RAG excerpts)
- openrouter     : OpenRouter (Qwen, DeepSeek, NVIDIA Nemotron, free `:free` AND paid models)
- gemini         : Google AI Studio Gemini API (free & paid tiers)
- groq           : Groq LPU API (free & paid tiers)
- deepseek       : DeepSeek direct API
- qwen           : Alibaba DashScope OpenAI-compatible Qwen API (intl/cn/us)
- nvidia         : NVIDIA NIM hosted API (NVIDIA Nemotron & open-weights models)

Secrets are read from server env vars (`.env`) OR an optional per-request header
`X-Provider-Api-Key` passed in memory only — NEVER logged and NEVER persisted to disk.
"""

from __future__ import annotations

import os
from typing import Any

import httpx

SYSTEM_PROMPT = (
    "You are Shipment AI Assistant Mode (clearly separate from Lab Mode's from-scratch nanochat model). "
    "Answer clearly, directly, and uniquely—concise, sharp, well-structured. "
    "For physics, math, or chemistry, verify steps against any provided SymPy result. "
    "When web search snippets or uploaded file/URL excerpts are supplied, cite them inline like [source]. "
    "Never invent URLs, numbers, or fake citations."
)

PROVIDERS: dict[str, dict[str, Any]] = {
    "openrouter": {
        "label": "OpenRouter",
        "env_key": "OPENROUTER_API_KEY",
        "env_model": "OPENROUTER_MODEL",
        "base_url": "https://openrouter.ai/api/v1/chat/completions",
        "default_model": "openrouter/free",
        "presets": [
            {"id": "openrouter/free", "label": "Auto Free Router (:free)"},
            {"id": "nvidia/nemotron-3-ultra-550b-a55b:free", "label": "NVIDIA Nemotron 3 Ultra 550B (free)"},
            {"id": "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", "label": "NVIDIA Nemotron 3 Nano 30B Reasoning (free)"},
            {"id": "nvidia/nemotron-3.5-lightning:free", "label": "NVIDIA Nemotron 3.5 Lightning (free)"},
            {"id": "nvidia/nemotron-3.5-super-vl:free", "label": "NVIDIA Nemotron 3.5 Super VL (free)"},
            {"id": "qwen/qwen3.8-27b:free", "label": "Qwen 3.8 27B (free)"},
            {"id": "deepseek/deepseek-v4-flash:free", "label": "DeepSeek V4 Flash (free)"},
        ],
    },
    "gemini": {
        "label": "Google Gemini",
        "env_key": "GEMINI_API_KEY",
        "env_model": "GEMINI_MODEL",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/models",
        "default_model": "gemini-2.5-flash",
        "presets": [
            {"id": "gemini-2.5-flash", "label": "Gemini 2.5 Flash"},
            {"id": "gemini-2.5-pro", "label": "Gemini 2.5 Pro (paid/tier)"},
            {"id": "gemini-2.0-flash", "label": "Gemini 2.0 Flash"},
        ],
    },
    "groq": {
        "label": "Groq",
        "env_key": "GROQ_API_KEY",
        "env_model": "GROQ_MODEL",
        "base_url": "https://api.groq.com/openai/v1/chat/completions",
        "default_model": "llama-3.3-70b-versatile",
        "presets": [
            {"id": "llama-3.3-70b-versatile", "label": "Llama 3.3 70B Versatile"},
            {"id": "qwen/qwen3-32b", "label": "Qwen 3 32B"},
        ],
    },
    "deepseek": {
        "label": "DeepSeek",
        "env_key": "DEEPSEEK_API_KEY",
        "env_model": "DEEPSEEK_MODEL",
        "base_url": "https://api.deepseek.com/chat/completions",
        "default_model": "deepseek-chat",
        "presets": [
            {"id": "deepseek-chat", "label": "DeepSeek Chat"},
            {"id": "deepseek-reasoner", "label": "DeepSeek Reasoner"},
        ],
    },
    "qwen": {
        "label": "Qwen (DashScope)",
        "env_key": "DASHSCOPE_API_KEY",
        "env_model": "QWEN_MODEL",
        "base_url": os.environ.get(
            "DASHSCOPE_BASE_URL",
            "https://dashscope-intl.aliyuncs.com/compatible-mode/v1/chat/completions",
        ),
        "default_model": "qwen-plus",
        "presets": [
            {"id": "qwen-plus", "label": "Qwen Plus"},
            {"id": "qwen3.8-max", "label": "Qwen 3.8 Max"},
            {"id": "qwen-max", "label": "Qwen Max"},
        ],
    },
    "nvidia": {
        "label": "NVIDIA NIM",
        "env_key": "NVIDIA_API_KEY",
        "env_model": "NVIDIA_MODEL",
        "base_url": "https://integrate.api.nvidia.com/v1/chat/completions",
        "default_model": "deepseek-ai/deepseek-r1",
        "presets": [
            {"id": "deepseek-ai/deepseek-r1", "label": "DeepSeek R1 (NIM)"},
            {"id": "nvidia/llama-3.1-nemotron-70b-instruct", "label": "Nemotron 70B Instruct (NIM)"},
            {"id": "nvidia/llama-3.3-nemotron-super-49b-v1", "label": "Nemotron Super 49B (NIM)"},
        ],
    },
}

AUTO_PRIORITY = ("openrouter", "gemini", "groq", "deepseek", "qwen", "nvidia")


def list_provider_catalog() -> list[dict[str, Any]]:
    out = [
        {
            "id": "zero_key_local",
            "label": "Zero-key local (DuckDuckGo + SymPy + RAG)",
            "env_key": None,
            "env_configured": True,
            "default_model": "local-tools",
            "presets": [],
        }
    ]
    for pid, spec in PROVIDERS.items():
        out.append(
            {
                "id": pid,
                "label": spec["label"],
                "env_key": spec["env_key"],
                "env_configured": bool(os.environ.get(spec["env_key"])),
                "default_model": os.environ.get(spec["env_model"]) or spec["default_model"],
                "presets": spec["presets"],
            }
        )
    return out


def active_provider_info(
    requested_provider: str | None = None,
    requested_model: str | None = None,
    session_api_key: str | None = None,
) -> dict[str, Any]:
    req = (requested_provider or "auto").strip().lower()
    if req == "zero_key_local":
        return {
            "mode": "zero_key_local",
            "label": "Zero-key local (DuckDuckGo + SymPy + RAG)",
            "model": "local-tools",
            "external_api": False,
            "configured": True,
            "key_source": "none",
        }

    if req in PROVIDERS:
        spec = PROVIDERS[req]
        env_k = os.environ.get(spec["env_key"])
        if session_api_key or env_k:
            model = (requested_model or "").strip() or os.environ.get(spec["env_model"]) or spec["default_model"]
            return {
                "mode": req,
                "label": f"{spec['label']} ({model})",
                "model": model,
                "external_api": True,
                "configured": True,
                "key_source": "session" if session_api_key else "env",
            }
        return {
            "mode": req,
            "label": f"{spec['label']} (missing API key)",
            "model": (requested_model or "").strip() or spec["default_model"],
            "external_api": True,
            "configured": False,
            "key_source": "missing",
        }

    # Auto-pick first provider configured in server env
    for pid in AUTO_PRIORITY:
        spec = PROVIDERS[pid]
        if os.environ.get(spec["env_key"]):
            model = (requested_model or "").strip() or os.environ.get(spec["env_model"]) or spec["default_model"]
            return {
                "mode": pid,
                "label": f"{spec['label']} ({model})",
                "model": model,
                "external_api": True,
                "configured": True,
                "key_source": "env",
            }

    return {
        "mode": "zero_key_local",
        "label": "Zero-key local (DuckDuckGo + SymPy + RAG)",
        "model": "local-tools",
        "external_api": False,
        "configured": True,
        "key_source": "none",
    }


def _build_augmented_prompt(
    question: str,
    citations: list[dict],
    web_results: list[dict],
    stem_result: dict | None,
) -> str:
    parts = []
    if stem_result and stem_result.get("ok"):
        parts.append(
            f"VERIFIED SYMPY RESULT ({stem_result['kind']}): input=`{stem_result['input']}` -> exact=`{stem_result['exact']}`"
            + (f", numeric=`{stem_result['numeric']}`" if stem_result.get("numeric") else "")
        )
    if citations:
        ctx = [f"[{c['source']} · {c['location']}] {c['text']}" for c in citations]
        parts.append("UPLOADED FILE / URL EXCERPTS:\n" + "\n\n".join(ctx))
    if web_results:
        w = [f"[{r['source']} | {r['location']}] ({r['url']}) {r['text']}" for r in web_results]
        parts.append("LIVE DUCKDUCKGO WEB RESULTS:\n" + "\n\n".join(w))
    parts.append(f"USER QUESTION:\n{question}")
    return "\n\n".join(parts)


async def fetch_openrouter_models(limit: int = 120) -> list[dict[str, Any]]:
    """Fetch live model IDs from OpenRouter (free endpoint, no key required)."""
    async with httpx.AsyncClient(timeout=12.0) as client:
        resp = await client.get("https://openrouter.ai/api/v1/models")
        resp.raise_for_status()
        data = resp.json().get("data", [])
    out = []
    for item in data:
        mid = str(item.get("id") or "")
        pricing = item.get("pricing") or {}
        is_free = (
            mid.endswith(":free")
            or mid == "openrouter/free"
            or (str(pricing.get("prompt", "1")) == "0" and str(pricing.get("completion", "1")) == "0")
        )
        # Prioritize free models + popular Qwen/DeepSeek/Nemotron/Gemini/Claude families
        keep = is_free or any(k in mid.lower() for k in ("nemotron", "qwen", "deepseek", "gemini", "claude"))
        if not keep:
            continue
        out.append(
            {
                "id": mid,
                "name": str(item.get("name") or mid),
                "free": is_free,
                "context_length": item.get("context_length"),
            }
        )
    # Sort free first, then alphabetical
    out.sort(key=lambda x: (not x["free"], x["id"]))
    return out[:limit]


async def generate_assistant_reply(
    question: str,
    citations: list[dict],
    web_results: list[dict],
    stem_result: dict | None,
    requested_provider: str | None = None,
    requested_model: str | None = None,
    session_api_key: str | None = None,
    temperature: float = 0.4,
    max_tokens: int = 1024,
) -> dict[str, Any]:
    prov = active_provider_info(requested_provider, requested_model, session_api_key)
    if prov["external_api"] and not prov["configured"]:
        spec = PROVIDERS[prov["mode"]]
        raise ValueError(
            f"{spec['label']} requires an API key. Set {spec['env_key']} in .env or enter a session key in Advanced Settings."
        )

    aug_prompt = _build_augmented_prompt(question, citations, web_results, stem_result)

    if prov["mode"] == "gemini":
        api_key = session_api_key or os.environ["GEMINI_API_KEY"]
        model = prov["model"]
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                url,
                headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
                json={
                    "systemInstruction": {"parts": [{"text": SYSTEM_PROMPT}]},
                    "contents": [{"role": "user", "parts": [{"text": aug_prompt}]}],
                    "generationConfig": {"temperature": temperature, "maxOutputTokens": max_tokens},
                },
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"Gemini API returned HTTP {resp.status_code}.")
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            return {"answer": text, "provider": prov}

    if prov["mode"] in PROVIDERS:
        spec = PROVIDERS[prov["mode"]]
        api_key = session_api_key or os.environ[spec["env_key"]]
        headers = {"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"}
        if prov["mode"] == "openrouter":
            headers["HTTP-Referer"] = os.environ.get("OPENROUTER_SITE_URL", "http://localhost:3000")
            headers["X-Title"] = "Shipment AI"
        async with httpx.AsyncClient(timeout=45.0) as client:
            resp = await client.post(
                spec["base_url"],
                headers=headers,
                json={
                    "model": prov["model"],
                    "messages": [
                        {"role": "system", "content": SYSTEM_PROMPT},
                        {"role": "user", "content": aug_prompt},
                    ],
                    "temperature": temperature,
                    "max_tokens": max_tokens,
                },
            )
            if resp.status_code >= 400:
                raise RuntimeError(f"{spec['label']} returned HTTP {resp.status_code} (check key & model ID '{prov['model']}').")
            data = resp.json()
            text = data["choices"][0]["message"]["content"]
            return {"answer": text, "provider": prov}

    # Zero-key honest local mode: SymPy + BM25 cited excerpts + live DuckDuckGo summaries!
    lines: list[str] = []
    if stem_result and stem_result.get("ok"):
        lines.append(f"SymPy verified answer ({stem_result['kind']}): {stem_result['exact']}")
        if stem_result.get("numeric") is not None and str(stem_result["numeric"]) != str(stem_result["exact"]):
            lines.append(f"Numeric value: {stem_result['numeric']}")
        if stem_result.get("steps"):
            lines.append(f"Steps: {stem_result['steps']}")
    if citations:
        lines.append(f"Retrieved {len(citations)} excerpt(s) from your uploaded files/URLs below.")
    if web_results:
        lines.append("Top DuckDuckGo web results (zero-key mode — no LLM synthesis yet):")
        for i, r in enumerate(web_results[:4], start=1):
            lines.append(f"{i}. {r['location']} ({r['source']}): {r['text']}")
    if not lines:
        lines.append(
            "Zero-key local mode is active. Turn on DuckDuckGo Search, enter a math/physics/chemistry expression, "
            "or attach a file (up to 100 MB) / URL. For full AI synthesis, open Advanced Settings and connect "
            "OpenRouter (free Qwen/DeepSeek/Nemotron + paid models), Gemini, Groq, DeepSeek, Qwen, or NVIDIA NIM."
        )
    else:
        lines.append(
            "Connect a key in Advanced Settings (or .env) — e.g. OpenRouter free tier, Gemini, Groq, DeepSeek, Qwen, or NVIDIA NIM — to synthesize a full custom answer from these results."
        )
    return {"answer": "\n\n".join(lines), "provider": prov}
