"""Compare three official GSoC rosters without changing curated data."""

import argparse
import json
import re
from datetime import date
from pathlib import Path

import httpx

from cycle import END

ROOT = Path(__file__).resolve().parent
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


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--through", type=int, default=END)
    end = parser.parse_args().through
    if not 2024 <= end <= date.today().year + 1:
        parser.error("Choose an end year from 2024 through next year.")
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
    temp = dest.with_suffix(".tmp")
    temp.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    temp.replace(dest)
    print(report["counts"])
    print(
        f"{report['curated_matches']} matched, {len(report['review'])} need review, "
        f"{len(report['new_candidates'])} new candidates. See .agent/{dest.name}"
    )


if __name__ == "__main__":
    main()
