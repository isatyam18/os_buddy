"""Refresh public evidence locally. Use --watch for a daily check while running."""

import argparse
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, date, datetime
from html import unescape

import httpx

from osbuddy.cycle import END, ROOT, read
from osbuddy.evidence import apply_review
from osbuddy.maintenance import atomic, fetch_page, writer
from osbuddy.monitor import monitor
from osbuddy.program_sources import (
    COVERAGE,
    CURRENT,
    DJANGO,
    KDE,
    LFX,
    announcements,
    directory,
    extra_sources,
    normalize,
    parse,
)

DEST = ROOT / ".agent" / "updates.json"
TERMS = ("01-Mar-May", "02-Jun-Aug", "03-Sep-Nov")


SITE = "https://summerofcode.withgoogle.com"


def roster(rows):
    if not isinstance(rows, list) or not rows:
        raise ValueError("Missing roster")
    result = {}
    for row in rows:
        slug, name = row["slug"], row["name"]
        if not re.fullmatch(r"[A-Za-z0-9._-]+", slug) or slug in result or slug in {".", ".."}:
            raise ValueError("Invalid or duplicate organization")
        if not isinstance(name, str) or not name.strip():
            raise ValueError("Missing organization name")
        result[slug] = name
    return result


def compare(years, curated):
    latest = max(years)
    common = set.intersection(*(set(items) for items in years.values()))
    known, review = set(), []
    for entry in curated:
        slugs = {url.rstrip("/").split("/")[-1] for urls in entry["refs"].values() for url in urls}
        known.update(slugs)
        missing = [year for year, items in years.items() if not slugs.intersection(items)]
        if missing:
            review.append({"name": entry["name"], "unmatched_years": missing})
    candidates = [
        {
            "name": years[latest][slug],
            "sources": [f"{SITE}/programs/{year}/organizations/{slug}" for year in years],
        }
        for slug in sorted(common - known)
    ]
    return {
        "counts": {year: len(items) for year, items in years.items()},
        "curated_matches": len(curated) - len(review),
        "review": review,
        "new_candidates": candidates,
    }


def compare_gsoc(end, parser):
    years = {}
    try:
        with httpx.Client(timeout=20, trust_env=False) as client:
            for year in range(end - 2, end + 1):
                response = client.get(f"{SITE}/api/program/{year}/organizations/")
                response.raise_for_status()
                years[year] = roster(response.json())
    except (httpx.HTTPError, TypeError, KeyError, ValueError):
        parser.exit(
            1,
            f"Could not verify the {year} roster. Check connectivity and publication dates. No report written.\n",
        )
    curated = json.loads((ROOT / "data/historyData.json").read_text(encoding="utf-8"))["gs"]
    report = compare(years, curated)
    dest = ROOT / ".agent" / f"gsoc-{end}.json"
    dest.parent.mkdir(exist_ok=True)
    atomic(dest, json.dumps(report, indent=2, ensure_ascii=False) + "\n")
    print(report["counts"])
    print(
        f"{report['curated_matches']} matched, {len(report['review'])} need review, "
        f"{len(report['new_candidates'])} new candidates. See .agent/{dest.name}"
    )


def sources(year):
    yield "gs", f"{SITE}/api/program/{year}/organizations/"
    for month in ("may", "dec"):
        yield "out", f"https://www.outreachy.org/outreachy-{month}-{year}-internship-cohort/"
    for term in TERMS:
        yield (
            "cncf",
            (
                "https://raw.githubusercontent.com/cncf/mentoring/main/programs/"
                f"lfx-mentorship/{year}/{term}/README.md"
            ),
        )


def extract(program, response):
    if program == "gs":
        return roster(response.json())
    if program == "out":
        names = re.findall(r"<h[234]\b[^>]*>(.*?)</h[234]>", response.text, re.S | re.I)
        names = [unescape(re.sub("<[^>]*>", "", s)).strip() for s in names]
        names = names[names.index("Intern Payment Schedule") + 1 :]
    else:
        section = re.split(r"(?im)^## +Accepted Projects\s*$", response.text, maxsplit=1)
        if len(section) != 2:
            raise ValueError("Unrecognized term")
        body = re.split(r"(?m)^## ", section[1], maxsplit=1)[0]
        names = re.findall(r"(?m)^### +(.+)$", body)
    if not names or any(not s.strip() or len(s) > 240 for s in names):
        raise ValueError("Review roster format")
    return normalize(program, names)


def refresh(year, client, dest=DEST, minimum_ratio=0.5):
    if not 0 <= minimum_ratio <= 1:
        raise ValueError("Minimum retention ratio must be between 0 and 1")
    with writer(dest.parent):
        return _refresh(year, client, dest, minimum_ratio)


def _refresh(year, client, dest, minimum_ratio):
    history = json.loads((ROOT / "data/historyData.json").read_text(encoding="utf8"))
    apply_review(history, read("routes"), read("events"), read("reviewed"))
    snapshots = dest.parent / "rosters"
    snapshots.mkdir(parents=True, exist_ok=True)
    annual = snapshots / f"{year}.json"
    prior = annual if annual.exists() else dest
    old = json.loads(prior.read_text(encoding="utf8")) if prior.exists() else {}
    report = {"year": year, "checked": datetime.now(UTC).isoformat(), "programs": {}, "failed": []}
    report["programs"] = {key: {"sources": {}, "complete": True} for key in COVERAGE}

    def fetch(source):
        program, url = source
        records = {}
        try:
            response = fetch_page(client, url)
            response.raise_for_status()
            if url in (DJANGO + "/comms/", KDE + "/blog/"):
                for link in announcements(program, response.text, year):
                    page = fetch_page(client, link)
                    page.raise_for_status()
                    records[link] = parse(program, page, year)
            elif program in {"gs", "out", "cncf"}:
                records[url] = extract(program, response)
            else:
                records[url] = parse(program, response, year)
            return program, url, records, ""
        except httpx.HTTPStatusError as exc:
            return program, url, {}, f"HTTP {exc.response.status_code}"
        except (httpx.HTTPError, KeyError, TypeError, ValueError, AttributeError, IndexError):
            return program, url, {}, "Source unavailable or format changed"

    def fail(program, url, reason):
        group = report["programs"][program]
        group["complete"] = False
        group.setdefault("errors", []).append(reason)
        if url not in report["failed"]:
            report["failed"].append(url)

    with ThreadPoolExecutor(5) as pool:
        catalog = pool.submit(directory, client, year)
        for key, url, records, error in pool.map(fetch, [*sources(year), *extra_sources(year, history)]):
            if error:
                fail(key, url, error)
            else:
                report["programs"][key]["sources"].update(records)
        try:
            programs = catalog.result()
        except (httpx.HTTPError, KeyError, TypeError, ValueError, AttributeError, IndexError):
            programs = {}
        for key in ("lfx", "mainframe"):
            try:
                report["programs"][key]["sources"][LFX] = normalize(key, programs.get(key, []))
            except (ValueError, AttributeError):
                fail(key, LFX, "No verified term records or incomplete LFX directory")
    gs = report["programs"]["gs"]["sources"]
    if gs:
        url, names = next(iter(gs.items()))
        report["programs"]["haskell"]["sources"][url] = {
            k: v for k, v in names.items() if re.search(r"\bhaskell\b", v, re.I)
        }
    else:
        fail("haskell", next(sources(year))[1], "GSoC list unavailable")
    for key, group in report["programs"].items():
        previous = (
            old.get("programs", {}).get(key, {}) if old.get("year") == year or key in CURRENT else {}
        )
        if not group["complete"]:
            group["last_good"] = previous.get("last_good")
            continue
        current = {k: v for values in group["sources"].values() for k, v in values.items()}
        prior_good = previous.get("last_good") or {}
        baseline = len(prior_good.get("records", {}))
        if not current or (
            old.get("year") == year and baseline >= 5 and len(current) < minimum_ratio * baseline
        ):
            fail(
                key,
                next(iter(group["sources"]), key),
                "Empty or unusually small roster. Review source changes.",
            )
            group["last_good"] = prior_good or None
            continue
        group["last_good"] = {"checked": report["checked"], "records": current}
        if key == "gs":
            matches = compare({year: current}, history[key])
            group["unmatched"] = [r["name"] for r in matches["review"]]
            group["candidates"] = [r["name"] for r in matches["new_candidates"]]
        elif key == "mainframe":
            group["candidates"] = sorted(current.values())
            group["unmatched"] = [
                o["name"]
                for o in history[key]
                if not any(o["name"].casefold() in title for title in current)
            ]
        else:
            known = {o["name"].casefold(): o["name"] for o in history.get(key, [])}
            group["unmatched"] = sorted(known[n] for n in known.keys() - current.keys())
            group["candidates"] = sorted(current[n] for n in current.keys() - known.keys())
    suggestions = []
    for key in ("lfx", "mainframe"):
        group = report["programs"][key]
        if group["complete"]:
            group["funding"] = {title: programs["funding"][title] for title in programs[key]}
    if report["programs"]["mainframe"]["complete"] and year == END:
        for row in history["mainframe"]:
            statuses = {
                status
                for title, status in report["programs"]["mainframe"]["funding"].items()
                if re.search(r"\b" + re.escape(row["name"]) + r"\b", title, re.I)
            }
            if len(statuses) == 1 and "Unknown" not in statuses:
                value = statuses.pop()
                if value != row.get("funding", {}).get("status"):
                    suggestions.append(
                        dict(
                            kind="funding",
                            program="mainframe",
                            name=row["name"],
                            year=year,
                            value=value,
                            source="https://mentorship.linuxfoundation.org/programs",
                            checked=report["checked"][:10],
                        )
                    )
    report["suggestions"] = suggestions
    dest.parent.mkdir(exist_ok=True, parents=True)
    tmp = dest.with_suffix(".tmp")
    tmp.write_text(json.dumps(report, indent=2), encoding="utf8")
    content = tmp.read_bytes()
    history_file = snapshots / (
        str(year) + "-" + datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f") + ".json"
    )
    history_file.write_bytes(content)
    latest = annual.with_suffix(".tmp")
    latest.write_bytes(content)
    latest.replace(annual)
    atomic(dest.parent / "suggestions.json", json.dumps(suggestions, indent=2))
    tmp.replace(dest)
    return report


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    years = cli.add_mutually_exclusive_group()
    years.add_argument("--year", type=int, default=END)
    years.add_argument(
        "--through", type=int, metavar="YEAR", help="Compare three GSoC rosters ending in YEAR"
    )
    cli.add_argument("--monitor", action="store_true", help="Compare funding and calendar sources")
    cli.add_argument("--minimum-ratio", type=float, default=0.5)
    cli.add_argument("--watch", action="store_true")
    args = cli.parse_args()
    if args.through is not None:
        if args.watch or args.monitor or args.minimum_ratio != 0.5:
            cli.error("--through only compares GSoC rosters")
        if not 2024 <= args.through <= date.today().year + 1:
            cli.error("Choose an end year from 2024 through next year.")
        return compare_gsoc(args.through, cli)
    if not 2024 <= args.year <= date.today().year + 1:
        cli.error("Choose a year from 2024 through next year.")
    while True:
        checks = []
        with httpx.Client(timeout=20, trust_env=False) as client:
            report = refresh(args.year, client, minimum_ratio=args.minimum_ratio)
            if args.monitor or args.watch:
                with writer(DEST.parent):
                    checks = monitor(client, DEST.parent)
                for check in checks:
                    if check["status"] != "unchanged":
                        print(check["program"], check["kind"], check["status"])
        for key, group in report["programs"].items():
            print(key, len(group["last_good"]["records"]) if group["complete"] else "incomplete")
        print("Review .agent/updates.json. Curated rankings unchanged.", flush=True)
        if not args.watch:
            failed = bool(report["failed"]) or any(c["status"] == "unverified" for c in checks)
            raise SystemExit(int(failed))
        time.sleep(86400)


if __name__ == "__main__":
    main()
