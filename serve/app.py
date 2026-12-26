"""FastAPI Glass Box streaming endpoint for Shipment AI (Phase 5).

Features:
- SSE streaming (`POST /v1/chat/stream`) returning every token with top-5 probs & exact branching prefix
- Bounded queue (`MAX_QUEUE_DEPTH`) emitting live `queued` position events
- Per-IP sliding-window rate limiter (`RATE_LIMIT_PER_MIN`) returning 429 + Retry-After
- Server-enforced token cap (`MAX_NEW_TOKENS`), request timeout (`REQUEST_TIMEOUT_S`), disconnect cancellation
- Strict security headers + env-configured CORS origins; zero secrets hardcoded
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import threading
import time
from collections import defaultdict, deque
from contextlib import asynccontextmanager
from typing import AsyncIterator

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

load_dotenv()  # Auto-load .env if present (never commit .env!)

from serve.schemas import ChatStreamRequest
from serve.tools.assistant_llm import (
    active_provider_info,
    fetch_openrouter_models,
    generate_assistant_reply,
    list_provider_catalog,
)
from serve.tools.rag_store import BM25RagStore, MAX_UPLOAD_BYTES, save_upload_streaming
from serve.tools.stem_solver import detect_and_solve, solve_expression
from serve.tools.url_reader import fetch_url_text
from serve.tools.web_search import search_web_ddg

MAX_QUEUE_DEPTH = int(os.environ.get("SHIPMENT_MAX_QUEUE", "12"))
MAX_NEW_TOKENS_CAP = int(os.environ.get("SHIPMENT_MAX_NEW_TOKENS", "160"))
REQUEST_TIMEOUT_S = float(os.environ.get("SHIPMENT_REQUEST_TIMEOUT_S", "30.0"))
RATE_LIMIT_PER_MIN = int(os.environ.get("SHIPMENT_RATE_LIMIT_PER_MIN", "30"))
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get("SHIPMENT_CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")
    if o.strip()
]

state: dict = {
    "engine": None,
    "active": False,
    "queue": [],            # list of ticket dicts
    "queue_lock": None,
    "rate_hits": defaultdict(deque),
    "rag": BM25RagStore(),
}


def _sanitize_error(msg: str) -> str:
    """Strip local filesystem paths and user directories before returning errors to clients."""
    cleaned = re.sub(r"[A-Za-z]:\\[^\s'\"]+", "[path]", msg)
    cleaned = re.sub(r"/(?:Users|home|root|workspace|app)/[^\s'\"]+", "[path]", cleaned)
    return cleaned[:300]


def _sse(event: str, payload: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _check_rate_limit(client_ip: str) -> None:
    now = time.monotonic()
    window = 60.0
    hits: deque = state["rate_hits"][client_ip]
    while hits and (now - hits[0]) > window:
        hits.popleft()
    if len(hits) >= RATE_LIMIT_PER_MIN:
        retry_after = max(1, int(window - (now - hits[0])))
        raise HTTPException(
            status_code=429,
            detail="Rate limit exceeded. Please wait before sending another prompt.",
            headers={"Retry-After": str(retry_after)},
        )
    hits.append(now)


@asynccontextmanager
async def lifespan(app: FastAPI):
    state["queue_lock"] = asyncio.Lock()
    enable_local = os.environ.get("SHIPMENT_ENABLE_LOCAL_MODEL", "1") == "1"
    if state.get("engine") is None and enable_local and os.environ.get("SHIPMENT_SKIP_LOAD") != "1":
        from serve.engine_adapter import GlassBoxEngine

        model_tag = os.environ.get("SHIPMENT_MODEL_TAG") or None
        source = os.environ.get("SHIPMENT_MODEL_SOURCE", "sft")
        step_env = os.environ.get("SHIPMENT_MODEL_STEP")
        step = int(step_env) if step_env else None
        state["engine"] = GlassBoxEngine(source=source, model_tag=model_tag, step=step)
    yield
    state["queue"].clear()


app = FastAPI(title="Shipment AI Glass Box API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-Provider-Api-Key"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    resp.headers["Cache-Control"] = "no-store"
    return resp


@app.get("/healthz")
async def healthz():
    engine = state.get("engine")
    return {
        "status": "ok",
        "lab_model_loaded": engine is not None,
        "model_tag": engine.model_tag if engine else None,
        "model_step": engine.model_step if engine else None,
        "checkpoint_sha256": engine.checkpoint_sha256 if engine else None,
        "max_seq_len": engine.max_seq_len if engine else None,
        "queue_depth": len(state["queue"]),
        "busy": state["active"],
        "assistant_provider": active_provider_info(),
        "indexed_docs": len(state["rag"].docs),
    }


@app.get("/v1/meta")
async def meta():
    engine = state.get("engine")
    if engine is None:
        return {
            "name": "Shipment AI",
            "is_logistics_product": False,
            "notice": "Shipment AI is NOT a logistics product.",
            "lab_model_loaded": False,
            "assistant_provider": active_provider_info(),
            "third_party_model_used": active_provider_info()["external_api"],
            "model_tag": "cloud-assistant-only",
            "model_step": 0,
            "checkpoint_sha256": "N/A (local PyTorch model disabled on 512 MB cloud host)",
            "param_count": 0,
            "vocab_size": 0,
            "max_seq_len": 0,
            "compute_dtype": "N/A",
            "device": "CPU (Assistant Mode)",
            "val_bpb": None,
            "limits": [
                "Local nanochat Lab model is disabled on this lightweight host (set SHIPMENT_ENABLE_LOCAL_MODEL=1 locally with GPU/RAM).",
                "Assistant Mode clearly badges any external free-tier API (Gemini/Groq) when configured.",
                "Uploaded files are processed in bounded chunks and cleared when the container restarts.",
            ],
            "datasets": [
                {"name": "karpathy/fineweb-edu-100b-shuffle", "license": "ODC-By 1.0", "role": "pretrain (Lab Mode)"},
                {"name": "HuggingFaceTB/smol-smoltalk", "license": "Apache 2.0 (synthetic subsets)", "role": "sft (Lab Mode)"},
            ],
        }
    return engine.metadata()


# ---------------------------------------------------------------------------
# Assistant Mode endpoints (SymPy STEM + 100 MB RAG + SSRF-safe URL + BYO free API)
# ---------------------------------------------------------------------------

class UrlIngestRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2048)


class SolveRequest(BaseModel):
    expression: str = Field(..., min_length=1, max_length=300)


class AssistantChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=4000)
    doc_ids: list[str] | None = Field(default=None, max_length=10)
    use_sympy: bool = True
    use_web_search: bool = True
    web_max_results: int = Field(default=5, ge=1, le=8)
    top_k: int = Field(default=4, ge=1, le=8)
    provider: str = Field(default="auto", max_length=32)
    model: str | None = Field(default=None, max_length=128)
    temperature: float = Field(default=0.4, ge=0.0, le=2.0)
    max_tokens: int = Field(default=1024, ge=64, le=4096)


@app.get("/v1/assistant/status")
async def assistant_status():
    return {
        "provider": active_provider_info(),
        "providers": list_provider_catalog(),
        "max_upload_mb": MAX_UPLOAD_BYTES // (1024 * 1024),
        "docs": state["rag"].list_docs(),
    }


@app.get("/v1/assistant/openrouter-models")
async def assistant_openrouter_models():
    try:
        models = await fetch_openrouter_models(limit=120)
        return {"ok": True, "models": models}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Could not fetch OpenRouter model list: {exc}") from exc


@app.post("/v1/assistant/upload")
async def assistant_upload(request: Request, file: UploadFile = File(...)):
    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(client_ip)
    tmp_path = None
    try:
        tmp_path, size_bytes = await save_upload_streaming(file, max_bytes=MAX_UPLOAD_BYTES)
        doc = state["rag"].index_file_path(tmp_path, filename=file.filename or "upload.txt", size_bytes=size_bytes)
        return {
            "ok": True,
            "doc_id": doc.doc_id,
            "filename": doc.filename,
            "size_bytes": doc.size_bytes,
            "chunks": len(doc.chunks),
            "truncated": doc.truncated,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    finally:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)


@app.post("/v1/assistant/url")
async def assistant_url(req: UrlIngestRequest, request: Request):
    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(client_ip)
    try:
        fetched = await fetch_url_text(req.url)
        doc = state["rag"].index_text(
            source_name=fetched["url"],
            text=fetched["text"],
            kind="url",
            size_bytes=fetched["bytes_read"],
        )
        return {
            "ok": True,
            "doc_id": doc.doc_id,
            "url": doc.filename,
            "bytes_read": doc.size_bytes,
            "chunks": len(doc.chunks),
            "truncated": doc.truncated,
        }
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=_sanitize_error(str(exc))) from exc
    except Exception:
        raise HTTPException(status_code=502, detail="Could not fetch URL safely.")


@app.delete("/v1/assistant/docs/{doc_id}")
async def assistant_delete_doc(doc_id: str):
    if not state["rag"].delete_doc(doc_id):
        raise HTTPException(status_code=404, detail="Document not found")
    return {"ok": True, "doc_id": doc_id}


@app.post("/v1/assistant/solve")
async def assistant_solve(req: SolveRequest, request: Request):
    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(client_ip)
    res = solve_expression(req.expression)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("error", "Invalid expression"))
    return res


@app.post("/v1/assistant/chat")
async def assistant_chat(req: AssistantChatRequest, request: Request):
    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(client_ip)
    # Optional per-request BYO key in header — in-memory only, NEVER logged or saved
    session_key = (request.headers.get("x-provider-api-key") or "").strip() or None
    stem_result = detect_and_solve(req.question) if req.use_sympy else None
    citations = state["rag"].search(req.question, doc_ids=req.doc_ids, top_k=req.top_k)

    web_results: list[dict] = []
    web_error: str | None = None
    if req.use_web_search:
        w = await search_web_ddg(req.question, max_results=req.web_max_results)
        if w.get("ok"):
            web_results = w.get("results", [])
        else:
            web_error = w.get("error")

    try:
        out = await generate_assistant_reply(
            req.question,
            citations=citations,
            web_results=web_results,
            stem_result=stem_result,
            requested_provider=req.provider,
            requested_model=req.model,
            session_api_key=session_key,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=_sanitize_error(str(exc))) from exc
    except Exception as exc:
        raise HTTPException(status_code=502, detail=_sanitize_error(str(exc))) from exc

    return {
        "answer": out["answer"],
        "provider": out["provider"],
        "stem_result": stem_result,
        "citations": citations,
        "web_results": web_results,
        "web_error": web_error,
    }


@app.post("/v1/chat/stream")
async def chat_stream(req: ChatStreamRequest, request: Request):
    engine: GlassBoxEngine | None = state.get("engine")
    if engine is None:
        raise HTTPException(status_code=503, detail="Model not loaded yet")

    client_ip = request.client.host if request.client else "unknown"
    _check_rate_limit(client_ip)

    if not req.prefix_token_ids and not req.messages:
        raise HTTPException(status_code=400, detail="Provide either messages or prefix_token_ids.")

    # Validate token IDs if branching from an explicit token prefix
    if req.prefix_token_ids is not None:
        bad = [tid for tid in req.prefix_token_ids if tid < 0 or tid >= engine.vocab_size]
        if bad:
            raise HTTPException(status_code=400, detail=f"Token ID out of range: {bad[0]}")
        prompt_tokens = list(req.prefix_token_ids)
    else:
        prompt_tokens = engine.encode_messages([m.model_dump() for m in req.messages])

    max_new = min(req.max_new_tokens, MAX_NEW_TOKENS_CAP)
    queue_lock: asyncio.Lock = state["queue_lock"]

    async with queue_lock:
        if len(state["queue"]) >= MAX_QUEUE_DEPTH:
            raise HTTPException(
                status_code=503,
                detail="Queue is full. Please retry shortly.",
                headers={"Retry-After": "3"},
            )
        ticket = {"event": asyncio.Event(), "cancelled": False}
        if state["active"]:
            state["queue"].append(ticket)
            initial_pos = len(state["queue"])
        else:
            state["active"] = True
            ticket["event"].set()
            initial_pos = 0

    async def event_stream() -> AsyncIterator[str]:
        cancel_event = threading.Event()
        worker_done = False
        try:
            # Wait for our turn in the bounded FIFO queue
            last_pos = -1
            while not ticket["event"].is_set():
                if await request.is_disconnected():
                    ticket["cancelled"] = True
                    return
                async with queue_lock:
                    if ticket not in state["queue"]:
                        break
                    pos = state["queue"].index(ticket) + 1
                if pos != last_pos:
                    last_pos = pos
                    yield _sse("queued", {"position": pos, "eta_s": round(pos * 1.5, 1)})
                try:
                    await asyncio.wait_for(ticket["event"].wait(), timeout=0.25)
                except asyncio.TimeoutError:
                    continue

            if ticket["cancelled"] or await request.is_disconnected():
                return

            loop = asyncio.get_running_loop()
            out_q: asyncio.Queue = asyncio.Queue(maxsize=64)

            def producer():
                try:
                    for item in engine.stream_generate(
                        prompt_tokens=prompt_tokens,
                        temperature=req.temperature,
                        top_k=req.top_k,
                        max_new_tokens=max_new,
                        seed=req.seed,
                        cancel_event=cancel_event,
                        timeout_s=REQUEST_TIMEOUT_S,
                    ):
                        if cancel_event.is_set():
                            break
                        fut = asyncio.run_coroutine_threadsafe(out_q.put(item), loop)
                        fut.result(timeout=5.0)
                except Exception as exc:
                    asyncio.run_coroutine_threadsafe(
                        out_q.put({"event": "error", "data": {"code": "generation_error", "message": _sanitize_error(str(exc))}}),
                        loop,
                    ).result(timeout=5.0)
                finally:
                    asyncio.run_coroutine_threadsafe(out_q.put(None), loop).result(timeout=5.0)

            thread = threading.Thread(target=producer, daemon=True)
            thread.start()

            while True:
                if await request.is_disconnected():
                    cancel_event.set()
                    break
                try:
                    item = await asyncio.wait_for(out_q.get(), timeout=0.2)
                except asyncio.TimeoutError:
                    continue
                if item is None:
                    worker_done = True
                    break
                yield _sse(item["event"], item["data"])

            cancel_event.set()
            thread.join(timeout=2.0)
            if not worker_done and not await request.is_disconnected():
                yield _sse("done", {"finish_reason": "cancelled"})
        finally:
            cancel_event.set()
            async with queue_lock:
                if ticket in state["queue"]:
                    state["queue"].remove(ticket)
                elif state["active"]:
                    # Hand off active slot to next non-cancelled waiter
                    next_ticket = None
                    while state["queue"]:
                        cand = state["queue"].pop(0)
                        if not cand["cancelled"]:
                            next_ticket = cand
                            break
                    if next_ticket is not None:
                        next_ticket["event"].set()
                    else:
                        state["active"] = False

    headers = {
        "X-Accel-Buffering": "no",
        "Cache-Control": "no-cache, no-store",
        "X-Initial-Queue-Position": str(initial_pos),
    }
    return StreamingResponse(event_stream(), media_type="text/event-stream", headers=headers)
