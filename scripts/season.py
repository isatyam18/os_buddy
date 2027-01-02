"""Prepare a separate review packet for the next comparison year."""

import argparse
import json
import shutil
from datetime import UTC, datetime
from pathlib import Path

from osbuddy.cycle import END, ROOT, read
from osbuddy.evidence import apply_review, public_url


def packet(year: int, report: dict, write=False, folder: Path = ROOT / ".agent"):
    if year != END + 1 or report.get("year") != year:
        raise ValueError("Supply the next annual roster report")
    history = read("historyData")
    apply_review(history, read("routes"), read("events"), read("reviewed"))
    output = {}
    for key, rows in history.items():
        group = report["programs"][key]
        if not group.get("complete") or not group.get("sources"):
            raise ValueError(f"Incomplete {key} roster")
        matches = []
        for row in rows:
            names = {n.casefold() for n in (row["name"], row.get("match")) if n}
            links = [
                public_url(url)
                for url, entries in group["sources"].items()
                if any(n.casefold() in names for n in entries.values())
            ]
            refs = {y: v for y, v in row["refs"].items() if int(y) >= year - 3}
            if links:
                refs[str(year)] = links
            matches.append(dict(name=row["name"], refs=refs, review="verify" if links else "unmatched"))
        output[key] = dict(previous=matches, candidates=group.get("candidates", []))
    if write:
        target = folder / "seasons" / datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f")
        target.mkdir(parents=True)
        snapshot = target / str(END)
        snapshot.mkdir()
        for path in sorted((ROOT / "data").glob("*.json")):
            shutil.copyfile(path, snapshot / path.name)
        (target / f"{year}-review.json").write_text(json.dumps(output, indent=2), encoding="utf8")
    return output


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("year", type=int)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    path = ROOT / ".agent" / "rosters" / f"{args.year}.json"
    if not path.exists():
        parser.error("Run python -m scripts.updates --year for the new period first")
    result = packet(args.year, json.loads(path.read_text(encoding="utf8")), args.write)
    for program, group in result.items():
        print(program, sum(r["review"] == "verify" for r in group["previous"]), "possible matches")
