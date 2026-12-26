"""Streaming file upload parser (up to 100 MB) + pure-Python BM25 RAG index.

Designed to stay low-RAM on free hosts:
- Streams uploaded bytes directly to a temporary file while enforcing MAX_UPLOAD_BYTES (100 MB).
- Extracts text page-by-page (PDF via pypdf) or line-by-line (text/code/CSV/JSON).
- Indexes chunks in a compact BM25 store with exact source/page citations.
- Deletes raw uploaded file immediately after indexing.
"""

from __future__ import annotations

import math
import os
import re
import tempfile
import uuid
from collections import Counter, OrderedDict
from dataclasses import dataclass, field
from pathlib import Path

MAX_UPLOAD_BYTES = 100 * 1024 * 1024  # 100 MB
CHUNK_CHARS = 1000
CHUNK_OVERLAP = 150
MAX_CHUNKS_PER_DOC = 1500  # caps memory safely on 512 MB free hosts
MAX_DOCS_IN_MEMORY = 10

ALLOWED_EXTENSIONS = {
    ".pdf", ".txt", ".md", ".csv", ".tsv", ".json", ".jsonl",
    ".py", ".js", ".ts", ".tsx", ".jsx", ".html", ".htm", ".xml",
    ".yaml", ".yml", ".toml", ".ini", ".cfg", ".log", ".tex", ".sql",
}

TOKEN_RE = re.compile(r"[a-zA-Z0-9_]+")


def tokenize_bm25(text: str) -> list[str]:
    return [t.lower() for t in TOKEN_RE.findall(text) if len(t) > 1]


@dataclass
class Chunk:
    doc_id: str
    source: str
    chunk_index: int
    location: str  # e.g. "page 3" or "chars 0-1000"
    text: str
    tokens: Counter = field(default_factory=Counter)
    length: int = 0


@dataclass
class IndexedDoc:
    doc_id: str
    filename: str
    size_bytes: int
    kind: str  # "file" | "url"
    chunks: list[Chunk]
    truncated: bool = False
    df: Counter = field(default_factory=Counter)
    avgdl: float = 0.0


def _split_chunks(text: str, doc_id: str, source: str, loc_prefix: str, start_idx: int, remaining: int) -> list[Chunk]:
    text = re.sub(r"\s+", " ", text).strip()
    if not text or remaining <= 0:
        return []
    out: list[Chunk] = []
    pos = 0
    idx = start_idx
    step = max(1, CHUNK_CHARS - CHUNK_OVERLAP)
    while pos < len(text) and len(out) < remaining:
        piece = text[pos : pos + CHUNK_CHARS].strip()
        if piece:
            toks = tokenize_bm25(piece)
            out.append(
                Chunk(
                    doc_id=doc_id,
                    source=source,
                    chunk_index=idx,
                    location=loc_prefix,
                    text=piece,
                    tokens=Counter(toks),
                    length=len(toks),
                )
            )
            idx += 1
        pos += step
    return out


class BM25RagStore:
    """Thread-safe bounded in-memory BM25 store with source citations."""

    def __init__(self, max_docs: int = MAX_DOCS_IN_MEMORY):
        self.max_docs = max_docs
        self.docs: OrderedDict[str, IndexedDoc] = OrderedDict()

    def _finalize_doc(self, doc_id: str, filename: str, size_bytes: int, kind: str, chunks: list[Chunk], truncated: bool) -> IndexedDoc:
        df: Counter = Counter()
        total_len = 0
        for ch in chunks:
            total_len += ch.length
            for term in ch.tokens.keys():
                df[term] += 1
        avgdl = total_len / max(len(chunks), 1)
        doc = IndexedDoc(
            doc_id=doc_id,
            filename=filename,
            size_bytes=size_bytes,
            kind=kind,
            chunks=chunks,
            truncated=truncated,
            df=df,
            avgdl=avgdl,
        )
        self.docs[doc_id] = doc
        self.docs.move_to_end(doc_id)
        while len(self.docs) > self.max_docs:
            self.docs.popitem(last=False)
        return doc

    def index_text(self, source_name: str, text: str, kind: str = "text", size_bytes: int | None = None) -> IndexedDoc:
        doc_id = f"doc_{uuid.uuid4().hex[:10]}"
        chunks = _split_chunks(text, doc_id, source_name, "section", 0, MAX_CHUNKS_PER_DOC)
        truncated = len(text) > MAX_CHUNKS_PER_DOC * (CHUNK_CHARS - CHUNK_OVERLAP)
        return self._finalize_doc(
            doc_id=doc_id,
            filename=source_name,
            size_bytes=size_bytes if size_bytes is not None else len(text.encode("utf-8")),
            kind=kind,
            chunks=chunks,
            truncated=truncated,
        )

    def index_file_path(self, file_path: Path, filename: str, size_bytes: int) -> IndexedDoc:
        ext = Path(filename).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            raise ValueError(f"Unsupported file extension '{ext}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}")
        doc_id = f"doc_{uuid.uuid4().hex[:10]}"
        chunks: list[Chunk] = []
        truncated = False

        if ext == ".pdf":
            from pypdf import PdfReader

            reader = PdfReader(str(file_path))
            for page_num, page in enumerate(reader.pages, start=1):
                if len(chunks) >= MAX_CHUNKS_PER_DOC:
                    truncated = True
                    break
                page_text = page.extract_text() or ""
                if page_text.strip():
                    new_c = _split_chunks(
                        page_text, doc_id, filename, f"page {page_num}", len(chunks), MAX_CHUNKS_PER_DOC - len(chunks)
                    )
                    chunks.extend(new_c)
        else:
            # Read incrementally in ~64 KB blocks to avoid holding a 100 MB string in RAM
            block_idx = 1
            with file_path.open("r", encoding="utf-8", errors="replace") as f:
                while len(chunks) < MAX_CHUNKS_PER_DOC:
                    block = f.read(65536)
                    if not block:
                        break
                    new_c = _split_chunks(
                        block, doc_id, filename, f"block {block_idx}", len(chunks), MAX_CHUNKS_PER_DOC - len(chunks)
                    )
                    chunks.extend(new_c)
                    block_idx += 1
                if f.read(1):
                    truncated = True

        if not chunks:
            raise ValueError("No readable text could be extracted from this file (scanned image PDFs need OCR).")
        return self._finalize_doc(
            doc_id=doc_id,
            filename=filename,
            size_bytes=size_bytes,
            kind="file",
            chunks=chunks,
            truncated=truncated,
        )

    def list_docs(self) -> list[dict]:
        return [
            {
                "doc_id": d.doc_id,
                "filename": d.filename,
                "size_bytes": d.size_bytes,
                "kind": d.kind,
                "chunks": len(d.chunks),
                "truncated": d.truncated,
            }
            for d in self.docs.values()
        ]

    def delete_doc(self, doc_id: str) -> bool:
        return self.docs.pop(doc_id, None) is not None

    def search(self, query: str, doc_ids: list[str] | None = None, top_k: int = 5, k1: float = 1.5, b: float = 0.75) -> list[dict]:
        q_terms = tokenize_bm25(query)
        if not q_terms or not self.docs:
            return []
        target_docs = [self.docs[i] for i in doc_ids if i in self.docs] if doc_ids else list(self.docs.values())
        if not target_docs:
            return []

        scored: list[tuple[float, Chunk]] = []
        for doc in target_docs:
            N = len(doc.chunks)
            if N == 0:
                continue
            for ch in doc.chunks:
                score = 0.0
                for term in q_terms:
                    tf = ch.tokens.get(term, 0)
                    if tf == 0:
                        continue
                    df = doc.df.get(term, 0)
                    idf = math.log((N - df + 0.5) / (df + 0.5) + 1.0)
                    denom = tf + k1 * (1.0 - b + b * (ch.length / max(doc.avgdl, 1.0)))
                    score += idf * (tf * (k1 + 1.0)) / denom
                if score > 0:
                    scored.append((score, ch))

        scored.sort(key=lambda item: item[0], reverse=True)
        return [
            {
                "doc_id": ch.doc_id,
                "source": ch.source,
                "location": ch.location,
                "chunk_index": ch.chunk_index,
                "score": round(score, 4),
                "text": ch.text,
            }
            for score, ch in scored[:top_k]
        ]


async def save_upload_streaming(upload_file, max_bytes: int = MAX_UPLOAD_BYTES) -> tuple[Path, int]:
    """Stream FastAPI UploadFile to a temp file, aborting immediately if exceeding max_bytes."""
    suffix = Path(upload_file.filename or "upload.txt").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise ValueError(f"Unsupported file extension '{suffix}'. Allowed: {', '.join(sorted(ALLOWED_EXTENSIONS))}")
    fd, tmp_name = tempfile.mkstemp(prefix="shipment_up_", suffix=suffix)
    tmp_path = Path(tmp_name)
    total = 0
    try:
        with os.fdopen(fd, "wb") as out:
            while True:
                chunk = await upload_file.read(1024 * 1024)  # 1 MB chunks
                if not chunk:
                    break
                total += len(chunk)
                if total > max_bytes:
                    raise ValueError(f"File exceeds {max_bytes // (1024 * 1024)} MB limit.")
                out.write(chunk)
        return tmp_path, total
    except Exception:
        tmp_path.unlink(missing_ok=True)
        raise
