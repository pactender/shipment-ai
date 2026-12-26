"""SSRF-hardened URL fetcher & text extractor for Assistant Mode.

Security controls:
- Only http:// and https:// schemes allowed.
- Resolves DNS and rejects loopback, private (RFC1918), link-local (169.254.x metadata),
  multicast, unspecified, and reserved IP addresses on initial URL and every redirect hop.
- Strict byte cap (5 MB) and timeout (10 s).
- Strips script/style/noscript tags and returns clean plain text.
"""

from __future__ import annotations

import ipaddress
import re
import socket
from urllib.parse import urljoin, urlparse

import httpx
from bs4 import BeautifulSoup

MAX_URL_BYTES = 5 * 1024 * 1024  # 5 MB HTML/text cap
URL_TIMEOUT_S = 10.0
MAX_REDIRECTS = 3


def validate_public_url(url: str) -> str:
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https"):
        raise ValueError("Only http:// and https:// URLs are allowed.")
    host = parsed.hostname
    if not host:
        raise ValueError("URL must include a valid hostname.")
    if host.lower() in {"localhost", "localhost.localdomain"}:
        raise ValueError("Localhost URLs are blocked for security.")

    # Resolve all IPs and verify every address is globally routable (public)
    try:
        infos = socket.getaddrinfo(host, parsed.port or (443 if parsed.scheme == "https" else 80), type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError(f"Could not resolve hostname '{host}': {exc}") from exc

    if not infos:
        raise ValueError(f"No IP addresses found for '{host}'.")

    for info in infos:
        ip_str = info[4][0]
        ip = ipaddress.ip_address(ip_str)
        if not ip.is_global or ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_reserved:
            raise ValueError(f"Blocked non-public IP address ({ip_str}) for SSRF protection.")
    return parsed.geturl()


def extract_readable_text(raw_html: str, content_type: str) -> str:
    if "html" not in content_type.lower():
        return re.sub(r"\s+", " ", raw_html).strip()
    soup = BeautifulSoup(raw_html, "html.parser")
    for tag in soup(["script", "style", "noscript", "svg", "iframe", "nav", "footer"]):
        tag.decompose()
    text = soup.get_text(separator=" ")
    return re.sub(r"\s+", " ", text).strip()


async def fetch_url_text(url: str) -> dict:
    current = validate_public_url(url)
    async with httpx.AsyncClient(timeout=URL_TIMEOUT_S, follow_redirects=False) as client:
        for _ in range(MAX_REDIRECTS + 1):
            async with client.stream(
                "GET",
                current,
                headers={"User-Agent": "ShipmentAI-Assistant/0.1 (portfolio demo; safe URL reader)"},
            ) as resp:
                if resp.status_code in (301, 302, 303, 307, 308):
                    loc = resp.headers.get("location")
                    if not loc:
                        raise ValueError("Redirect without Location header.")
                    current = validate_public_url(urljoin(current, loc))
                    continue
                if resp.status_code >= 400:
                    raise ValueError(f"URL returned HTTP {resp.status_code}.")
                content_type = resp.headers.get("content-type", "text/plain")
                if not any(t in content_type.lower() for t in ("text/", "html", "json", "xml")):
                    raise ValueError(f"Unsupported URL content-type: {content_type}")
                buf = bytearray()
                async for chunk in resp.aiter_bytes():
                    buf.extend(chunk)
                    if len(buf) > MAX_URL_BYTES:
                        break
                decoded = bytes(buf).decode("utf-8", errors="replace")
                text = extract_readable_text(decoded, content_type)
                if not text:
                    raise ValueError("No readable text extracted from URL.")
                return {
                    "url": current,
                    "content_type": content_type,
                    "bytes_read": len(buf),
                    "text": text,
                }
    raise ValueError("Too many redirects.")
