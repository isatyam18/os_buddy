"""Compare public funding and deadline evidence without publishing changes."""

import hashlib
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime
from html import unescape
from pathlib import Path

import httpx

from osbuddy.cycle import CURRENT, END, read
from osbuddy.evidence import apply_review, public_url
from osbuddy.maintenance import fetch_page

# Watch noncash benefits and program context separately from payment language.
CONTEXT = {
    "kde": r"\b(?:certificates?|merchandise|swag)\b",
    "oct": rf"\b(?:hacktoberfest {END}|rewards?|t-shirts?|stickers?)\b",
    "haskell": r"\b(?:google summer of code|gsoc)\b",
    "django": rf"\b(?:group mentoring program|{CURRENT} session \d+)\b",
    "hack": r"\bprizes?\b",
}


def signals(text, kind, program=""):
    text = re.sub(r"(?is)<(script|style)\b[^>]*>.*?</\1>", " ", text)
    text = unescape(re.sub(r"<[^>]*>", " ", text))
    text = " ".join(text.split()).casefold()
    pattern = (
        r"\b(?:stipends?|unpaid|compensation|funding|scholarship|remuneration|paid)\b|[$€₹]\s*\d"
        if kind == "funding"
        else r"\b(?:applications?|deadline|announced|coding starts|work starts)\b|\d{4}-\d\d-\d\d"
    )
    if kind == "funding" and program in CONTEXT:
        pattern += "|" + CONTEXT[program]
    parts = [text[max(m.start() - 25, 0) : m.end() + 80] for m in re.finditer(pattern, text)]
    if not parts:
        raise ValueError("No matching evidence")
    return hashlib.sha256("\n".join(parts).encode()).hexdigest()


def monitor(client, folder: Path):
    events = read("events")
    apply_review(read("historyData"), read("routes"), events, read("reviewed"))
    sources = {(e["program"], "event", e["source"]) for e in events}
    sources.update((k, "funding", v["source"]) for k, v in read("fundingChecks").items())
    path = folder / "monitor.json"
    previous = read("monitorBaseline")
    if path.exists():
        previous.update(json.loads(path.read_text(encoding="utf8")))

    def check(item):
        key, kind, url = item
        uid = key + "|" + kind + "|" + url
        prior = previous.get(uid, {}).get("digest")
        record = dict(
            program=key, kind=kind, source=url, digest=prior, checked=datetime.now(UTC).isoformat()
        )
        try:
            response = fetch_page(client, public_url(url))
            response.raise_for_status()
            value = signals(response.text, kind, key)
            record.update(
                digest=value,
                status="baseline" if not prior else "unchanged" if prior == value else "review",
            )
        except (httpx.HTTPError, ValueError):
            record.update(status="unverified")
        return uid, record

    with ThreadPoolExecutor(max_workers=4) as pool:
        report = dict(pool.map(check, sorted(sources)))
    folder.mkdir(parents=True, exist_ok=True)
    blob = json.dumps(report, indent=2)
    (folder / ("monitor-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f") + ".json")).write_text(
        blob, encoding="utf8"
    )
    tmp = path.with_suffix(".tmp")
    tmp.write_text(blob, encoding="utf8")
    tmp.replace(path)
    return list(report.values())
