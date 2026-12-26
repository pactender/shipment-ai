"""Unit & API tests for Shipment AI FastAPI Glass Box server (Phase 5)."""

from __future__ import annotations

import json
import math
import os
import threading

import pytest
from fastapi.testclient import TestClient

os.environ["SHIPMENT_SKIP_LOAD"] = "1"
from serve import app as srv  # noqa: E402


class FakeGlassBoxEngine:
    """Deterministic stub ONLY for API unit tests (never used in product)."""

    def __init__(self):
        self.model_tag = "unit-stub"
        self.model_step = 1
        self.checkpoint_sha256 = "0" * 64
        self.max_seq_len = 512
        self.vocab_size = 100

    def encode_messages(self, messages):
        return [1, 2, 3]

    def metadata(self):
        return {"name": "Shipment AI", "is_logistics_product": False, "third_party_model_used": False}

    def stream_generate(
        self,
        prompt_tokens,
        temperature=0.7,
        top_k=40,
        max_new_tokens=96,
        seed=42,
        cancel_event: threading.Event | None = None,
        timeout_s=30.0,
    ):
        prefix = list(prompt_tokens)
        for i in range(min(max_new_tokens, 4)):
            if cancel_event and cancel_event.is_set():
                yield {"event": "done", "data": {"finish_reason": "cancelled"}}
                return
            # Include an XSS string token on step 1 to verify plain JSON passthrough
            txt = "<script>alert(1)</script>" if i == 1 else f" tok{i}"
            tid = 10 + i
            prefix.append(tid)
            top5 = [
                {"token_id": tid, "text": txt, "prob": 0.5 if temperature > 0 else 1.0, "raw_prob": 0.5, "logprob": round(math.log(0.5), 4)},
                {"token_id": 20 + i, "text": " alt1", "prob": 0.25 if temperature > 0 else 0.0, "raw_prob": 0.25, "logprob": round(math.log(0.25), 4)},
                {"token_id": 30 + i, "text": " alt2", "prob": 0.15 if temperature > 0 else 0.0, "raw_prob": 0.15, "logprob": round(math.log(0.15), 4)},
                {"token_id": 40 + i, "text": " alt3", "prob": 0.06 if temperature > 0 else 0.0, "raw_prob": 0.06, "logprob": round(math.log(0.06), 4)},
                {"token_id": 50 + i, "text": " alt4", "prob": 0.04 if temperature > 0 else 0.0, "raw_prob": 0.04, "logprob": round(math.log(0.04), 4)},
            ]
            yield {
                "event": "token",
                "data": {
                    "index": i,
                    "token_id": tid,
                    "text": txt,
                    "prob": top5[0]["prob"],
                    "raw_prob": top5[0]["raw_prob"],
                    "logprob": top5[0]["logprob"],
                    "entropy": 1.78,
                    "top5": top5,
                    "prefix_token_ids": list(prefix),
                },
            }
        yield {"event": "done", "data": {"finish_reason": "stop", "completion_tokens": min(max_new_tokens, 4)}}


def _parse_sse(raw: str) -> list[tuple[str, dict]]:
    out = []
    ev = None
    for line in raw.splitlines():
        if line.startswith("event: "):
            ev = line[7:].strip()
        elif line.startswith("data: ") and ev:
            out.append((ev, json.loads(line[6:])))
            ev = None
    return out


def test_health_meta_and_headers():
    srv.state["engine"] = FakeGlassBoxEngine()
    srv.state["rate_hits"].clear()
    with TestClient(srv.app) as client:
        h = client.get("/healthz")
        assert h.status_code == 200
        assert h.headers["x-content-type-options"] == "nosniff"
        assert h.headers["x-frame-options"] == "DENY"
        m = client.get("/v1/meta")
        assert m.status_code == 200
        assert m.json()["is_logistics_product"] is False
        assert m.json()["third_party_model_used"] is False


def test_stream_top5_and_branch_prefix():
    srv.state["engine"] = FakeGlassBoxEngine()
    srv.state["rate_hits"].clear()
    with TestClient(srv.app) as client:
        r = client.post(
            "/v1/chat/stream",
            json={"messages": [{"role": "user", "content": "hi"}], "temperature": 0.0, "max_new_tokens": 4},
        )
        assert r.status_code == 200
        events = _parse_sse(r.text)
        toks = [d for e, d in events if e == "token"]
        assert len(toks) == 4
        assert toks[0]["prob"] == 1.0  # greedy temp=0
        assert sum(c["raw_prob"] for c in toks[0]["top5"]) <= 1.0001
        assert toks[1]["text"] == "<script>alert(1)</script>"

        # Branch from token 0's first alternative (token_id 20)
        branch_prefix = [1, 2, 3, 20]
        r2 = client.post(
            "/v1/chat/stream",
            json={"prefix_token_ids": branch_prefix, "temperature": 0.7, "max_new_tokens": 2},
        )
        assert r2.status_code == 200
        toks2 = [d for e, d in _parse_sse(r2.text) if e == "token"]
        assert toks2[0]["prefix_token_ids"][:4] == branch_prefix


def test_validation_and_rate_limit(monkeypatch):
    srv.state["engine"] = FakeGlassBoxEngine()
    srv.state["rate_hits"].clear()
    monkeypatch.setattr(srv, "RATE_LIMIT_PER_MIN", 2)
    with TestClient(srv.app) as client:
        # Missing both messages and prefix_token_ids -> 400
        bad = client.post("/v1/chat/stream", json={"messages": []})
        assert bad.status_code == 400
        # Out-of-range token id -> 400
        bad2 = client.post("/v1/chat/stream", json={"prefix_token_ids": [9999]})
        assert bad2.status_code == 400
        # 3rd request within window -> 429
        r3 = client.post("/v1/chat/stream", json={"messages": [{"role": "user", "content": "x"}]})
        assert r3.status_code == 429
        assert "retry-after" in r3.headers


def test_assistant_sympy_solver_and_safety():
    srv.state["rate_hits"].clear()
    with TestClient(srv.app) as client:
        r = client.post("/v1/assistant/solve", json={"expression": "3*x^2 - 12 = 0"})
        assert r.status_code == 200
        assert r.json()["exact"] == "-2, 2"

        r_chem = client.post("/v1/assistant/solve", json={"expression": "molar mass H2SO4"})
        assert r_chem.status_code == 200
        assert "98.07" in r_chem.json()["exact"]

        r_bad = client.post("/v1/assistant/solve", json={"expression": "__import__('os').system('id')"})
        assert r_bad.status_code == 400


def test_assistant_upload_rag_and_ssrf_block():
    srv.state["rate_hits"].clear()
    srv.state["rag"].docs.clear()
    with TestClient(srv.app) as client:
        # Upload a small text file
        up = client.post(
            "/v1/assistant/upload",
            files={"file": ("physics_notes.txt", b"Newton second law states force equals mass times acceleration F = ma.", "text/plain")},
        )
        assert up.status_code == 200
        doc_id = up.json()["doc_id"]

        # Ask question and verify BM25 citation + zero-key local response (web search off for deterministic unit test)
        chat = client.post(
            "/v1/assistant/chat",
            json={"question": "What does Newton second law state?", "use_web_search": False},
        )
        assert chat.status_code == 200
        body = chat.json()
        assert body["provider"]["mode"] == "zero_key_local"
        assert len(body["citations"]) >= 1
        assert body["citations"][0]["source"] == "physics_notes.txt"

        # Missing API key for explicitly requested provider returns clean 400 (never crashes)
        missing = client.post(
            "/v1/assistant/chat",
            json={"question": "hi", "provider": "openrouter", "use_web_search": False},
        )
        assert missing.status_code == 400
        assert "OPENROUTER_API_KEY" in missing.json()["detail"]

        # Provider catalog exposes OpenRouter (Nemotron/Qwen/DeepSeek), Gemini, Groq, DeepSeek, Qwen, NVIDIA NIM
        st = client.get("/v1/assistant/status").json()
        pids = {p["id"] for p in st["providers"]}
        assert {"zero_key_local", "openrouter", "gemini", "groq", "deepseek", "qwen", "nvidia"} <= pids

        # SSRF blocks loopback, metadata, and file://
        for bad_url in ["http://127.0.0.1:8000/healthz", "http://169.254.169.254/latest/meta-data/", "file:///etc/passwd"]:
            resp = client.post("/v1/assistant/url", json={"url": bad_url})
            assert resp.status_code == 400

        # Delete works
        assert client.delete(f"/v1/assistant/docs/{doc_id}").status_code == 200


def test_web_search_url_safety_classifier():
    from serve.tools.web_search import classify_safe_url

    ok, tier, dom = classify_safe_url("https://en.wikipedia.org/wiki/Isaac_Newton")
    assert ok and tier == "reference" and dom == "en.wikipedia.org"

    ok2, tier2, _ = classify_safe_url("https://arxiv.org/abs/1706.03762")
    assert ok2 and tier2 == "official"

    ok3, tier3, _ = classify_safe_url("https://www.nasa.gov/missions/")
    assert ok3 and tier3 == "official"

    for unsafe in [
        "http://example.com/plain-http",
        "https://bit.ly/3abc123",
        "https://127.0.0.1/admin",
        "https://xn--pple-43d.com/login",
        "https://free-download.xyz/file",
        "javascript:alert(1)",
    ]:
        ok_u, _, _ = classify_safe_url(unsafe)
        assert not ok_u, f"Expected unsafe URL to be blocked: {unsafe}"


def test_error_sanitizer_strips_local_paths():
    assert "[path]" in srv._sanitize_error(r"File not found: C:\Users\alice\secret\notes.txt")
    assert "alice" not in srv._sanitize_error(r"File not found: C:\Users\alice\secret\notes.txt")
    assert "bob" not in srv._sanitize_error("Failed reading /home/bob/private/key.pem")
    assert "carol" not in srv._sanitize_error("Error at /Users/carol/Desktop/file.pdf")
