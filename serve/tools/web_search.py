"""Safe DuckDuckGo web search adapter via the renamed `ddgs` package (no API key required).

Safety filtering & ranking:
- Strictly allows `https://` URLs only (rejects `http://`, `javascript:`, `data:`, `file:`, etc.).
- Blocks raw IP hostnames, punycode/IDN homograph (`xn--`) domains, known URL shorteners,
  and commonly abused free/disposable TLDs.
- Ranks verified high-trust reference/official/academic domains first and assigns a clear,
  transparent `safety_tier` badge (`official`, `reference`, `https_verified`).
- Handles transient network/rate-limit errors gracefully so Assistant Mode never crashes.
"""

from __future__ import annotations

import asyncio
import ipaddress
from urllib.parse import urlparse

SHORTENER_DOMAINS = {
    "bit.ly", "tinyurl.com", "t.co", "goo.gl", "ow.ly", "is.gd", "rb.gy",
    "cutt.ly", "buff.ly", "shorturl.at", "tiny.cc", "rebrand.ly", "bl.ink",
}

RISKY_TLDS = {
    ".zip", ".mov", ".tk", ".ml", ".ga", ".cf", ".gq", ".top", ".click", ".xyz", ".loan", ".work",
}

OFFICIAL_EXACT_OR_SUFFIX = (
    ".gov", ".edu", ".int", ".ac.uk", ".ac.in", ".edu.au",
    "arxiv.org", "nature.com", "science.org", "ieee.org", "acm.org",
    "nih.gov", "ncbi.nlm.nih.gov", "pubmed.ncbi.nlm.nih.gov",
    "nasa.gov", "nist.gov", "noaa.gov", "cern.ch", "esa.int",
    "ocw.mit.edu", "openstax.org", "khanacademy.org", "chemguide.co.uk",
)

REFERENCE_EXACT_OR_SUFFIX = (
    "wikipedia.org", "britannica.com", "wolframalpha.com", "mathworld.wolfram.com",
    "developer.mozilla.org", "docs.python.org", "pytorch.org", "sympy.org",
    "scipy.org", "numpy.org", "github.com", "huggingface.co", "stackoverflow.com",
    "physicsclassroom.com", "hyperphysics.phy-astr.gsu.edu", "libretexts.org",
    "britannica.com", "biography.com", "reuters.com", "apnews.com", "bbc.com", "bbc.co.uk",
)


def classify_safe_url(url: str) -> tuple[bool, str, str]:
    """Return (is_safe, safety_tier, domain)."""
    try:
        p = urlparse(url.strip())
    except Exception:
        return False, "", ""

    if p.scheme != "https":
        return False, "", ""
    host = (p.hostname or "").lower().rstrip(".")
    if not host or "." not in host:
        return False, "", ""
    if host.startswith("xn--") or ".xn--" in host:
        return False, "", ""
    # Reject raw IP addresses
    try:
        ipaddress.ip_address(host)
        return False, "", ""
    except ValueError:
        pass
    if host in SHORTENER_DOMAINS or any(host.endswith("." + s) for s in SHORTENER_DOMAINS):
        return False, "", ""
    if any(host.endswith(tld) for tld in RISKY_TLDS):
        return False, "", ""

    if any(host == d or host.endswith(d if d.startswith(".") else "." + d) for d in OFFICIAL_EXACT_OR_SUFFIX):
        return True, "official", host
    if any(host == d or host.endswith("." + d) for d in REFERENCE_EXACT_OR_SUFFIX):
        return True, "reference", host
    return True, "https_verified", host


TIER_RANK = {"official": 0, "reference": 1, "https_verified": 2}
TIER_LABEL = {
    "official": "Official / Academic",
    "reference": "Trusted Reference",
    "https_verified": "HTTPS Checked",
}


def _search_sync(query: str, max_results: int = 5) -> dict:
    try:
        from ddgs import DDGS
    except ImportError as exc:
        return {"ok": False, "error": f"ddgs package not installed: {exc}", "results": []}

    # Over-fetch slightly so after filtering unsafe/http/shortener links we still fill max_results
    fetch_n = min(15, max(max_results * 2, 8))
    try:
        raw = list(DDGS().text(query, max_results=fetch_n, backend="duckduckgo", safesearch="on"))
    except Exception:
        try:
            raw = list(DDGS().text(query, max_results=fetch_n, safesearch="on"))
        except Exception as exc:
            return {"ok": False, "error": f"Web search temporarily unavailable: {exc}", "results": []}

    candidates: list[tuple[int, int, dict]] = []
    seen_urls: set[str] = set()
    for pos, item in enumerate(raw):
        href = str(item.get("href") or item.get("url") or "").strip()
        if not href or href in seen_urls:
            continue
        is_safe, tier, domain = classify_safe_url(href)
        if not is_safe:
            continue
        seen_urls.add(href)
        title = str(item.get("title") or domain).strip()
        snippet = str(item.get("body") or item.get("snippet") or "").strip()
        candidates.append(
            (
                TIER_RANK[tier],
                pos,
                {
                    "source": domain,
                    "location": title[:100],
                    "url": href,
                    "text": snippet[:600],
                    "safety_tier": tier,
                    "safety_label": TIER_LABEL[tier],
                    "kind": "web",
                },
            )
        )

    candidates.sort(key=lambda t: (t[0], t[1]))
    results = [item[2] for item in candidates[:max_results]]
    return {"ok": True, "results": results, "error": None}


async def search_web_ddg(query: str, max_results: int = 5) -> dict:
    q = query.strip()
    if not q:
        return {"ok": False, "error": "Empty search query.", "results": []}
    return await asyncio.to_thread(_search_sync, q, max(1, min(max_results, 8)))
