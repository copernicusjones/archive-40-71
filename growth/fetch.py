#!/usr/bin/env python3
"""fetch.py - fetch a page and pull out the things the discovery network needs.

Handles gzip/brotli, redirects, non-UTF8 bytes. Prints text, and extracts:
  - mailto addresses
  - links that look like submission / contact / open-call routes
  - dollar amounts (submission fees)
  - deadline-ish dates

Usage:
  python growth/fetch.py <url> [--text N] [--json]
  python growth/fetch.py --batch urls.txt [--json]
"""
import argparse
import gzip
import html
import io
import json
import re
import sys
import urllib.error
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

EMAIL_RE = re.compile(r"[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}")
SUBMIT_WORDS = ("submit", "submission", "contact", "open call", "opencall",
                "call for", "guidelines", "pitch", "feature", "about")
FEE_RE = re.compile(r"\$\s?\d[\d,]*(?:\.\d{2})?")
DATE_RE = re.compile(
    r"\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{1,2}"
    r"(?:,?\s+\d{4})?\b|\b\d{4}-\d{2}-\d{2}\b")
JUNK_EMAIL = ("example.com", "sentry.io", "wixpress.com", "@2x", "yourdomain")


def get(url, timeout=30):
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Accept-Encoding": "gzip, deflate",
    })
    with urllib.request.urlopen(req, timeout=timeout) as r:
        raw = r.read()
        enc = (r.headers.get("Content-Encoding") or "").lower()
        final = r.geturl()
        code = r.status
        ctype = (r.headers.get("Content-Type") or "").lower()
    if enc == "gzip":
        try:
            raw = gzip.decompress(raw)
        except OSError:
            pass
    if raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    return raw, final, code, ctype


def to_text(raw):
    t = raw.decode("utf-8", errors="replace")
    # kill scripts/styles so their noise does not become "evidence"
    t = re.sub(r"<(script|style|noscript)[^>]*>.*?</\1>", " ", t, flags=re.S | re.I)
    links = re.findall(r'href=["\']([^"\']+)["\']', t, flags=re.I)
    t = re.sub(r"<br\s*/?>|</p>|</div>|</li>|</h[1-6]>", "\n", t, flags=re.I)
    t = re.sub(r"<[^>]+>", " ", t)
    t = html.unescape(t)
    t = re.sub(r"[ \t\xa0]+", " ", t)
    t = re.sub(r"\n\s*\n+", "\n", t)
    return t.strip(), links


def analyze(url, want_text=None):
    out = {"url": url}
    try:
        raw, final, code, ctype = get(url)
    except urllib.error.HTTPError as e:
        return {"url": url, "error": f"HTTP {e.code}", "final_url": e.geturl()}
    except Exception as e:  # noqa: BLE001
        return {"url": url, "error": f"{type(e).__name__}: {e}"}
    out.update(final_url=final, status=code, bytes=len(raw), content_type=ctype)
    if "html" not in ctype and "xml" not in ctype and "text" not in ctype:
        out["error"] = f"not html ({ctype}) - likely a redirect stub or asset"
        return out
    text, links = to_text(raw)
    out["title"] = (text.split("\n")[0][:160] if text else "")
    emails = sorted({e.lower() for e in EMAIL_RE.findall(text)
                     if not any(j in e.lower() for j in JUNK_EMAIL)})
    out["emails"] = emails
    routes = sorted({l for l in links
                     if any(w in l.lower() for w in SUBMIT_WORDS)
                     and not l.lower().startswith(("javascript:", "#"))})
    out["routes"] = routes[:40]
    fees = sorted(set(FEE_RE.findall(text)))
    out["fees"] = fees[:20]
    out["dates"] = sorted(set(DATE_RE.findall(text)))[:20]
    if want_text:
        i = 0
        low = text.lower()
        for w in ("submission", "submit", "guidelines", "open call", "pitch"):
            i = low.find(w)
            if i >= 0:
                break
        out["excerpt"] = text[max(0, i - 200): i + want_text]
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("url", nargs="?")
    ap.add_argument("--batch")
    ap.add_argument("--text", type=int, default=0)
    ap.add_argument("--json", action="store_true")
    a = ap.parse_args()
    urls = [a.url] if a.url else []
    if a.batch:
        with open(a.batch) as fh:
            urls += [l.strip() for l in fh if l.strip() and not l.startswith("#")]
    if not urls:
        ap.error("give a url or --batch file")
    results = [analyze(u, a.text) for u in urls]
    if a.json:
        json.dump(results, sys.stdout, indent=1)
    else:
        for r in results:
            print("=" * 70)
            print(r.get("url"), "->", r.get("status", r.get("error")))
            if r.get("title"):
                print("title:", r["title"][:120])
            for k in ("emails", "fees", "dates"):
                if r.get(k):
                    print(f"{k}: {r[k]}")
            if r.get("routes"):
                print("routes:")
                for x in r["routes"][:12]:
                    print("   ", x[:120])
            if r.get("excerpt"):
                print("excerpt:", r["excerpt"][:a.text])
    return 0


if __name__ == "__main__":
    sys.exit(main())
