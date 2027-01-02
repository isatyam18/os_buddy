"""Collect rolling samples or reproduce 7/30-day aggregates from public event records."""

import argparse
import asyncio
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

from osbuddy.activity import Activity, activity
from osbuddy.cycle import ROOT


def aggregate(rows, start, end, observed):
    if not start < end or observed < end + timedelta(days=30):
        raise ValueError("Require a full 30-day follow-up")
    seen = set()
    totals = dict(PRs=0, reviews7d=0, merged30d=0)
    for row in rows:
        key = (row["repo"].casefold(), int(row["number"]))
        if key in seen:
            raise ValueError("Duplicate PR")
        seen.add(key)
        opened = datetime.fromisoformat(row["created_at"])
        if not start <= opened < end or row["bot"]:
            continue
        totals["PRs"] += 1
        for field, out, days in (("first_peer_review", "reviews7d", 7), ("merged_at", "merged30d", 30)):
            if row[field]:
                delta = datetime.fromisoformat(row[field]) - opened
                if delta < timedelta():
                    raise ValueError("Event predates opening")
                totals[out] += delta <= timedelta(days=days)
    return totals


async def rolling(repo, days, folder: Path):
    result = await activity(Activity(target=repo, days=days))
    target = folder / repo.replace("/", "_") / str(days)
    target.mkdir(parents=True, exist_ok=True)
    previous = sorted(target.glob("*.json"))
    if previous:
        old = json.loads(previous[-1].read_text(encoding="utf8"))
        if old["repo"] == repo:
            result = {**result, "previous": {k: old[k] for k in ("checked", "total", "rate", "hours")}}
    output = {**result, "repo": repo}
    (target / datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f.json")).write_text(
        json.dumps(output, indent=2), encoding="utf8"
    )
    return output


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("repo")
    cli.add_argument("--days", choices=[30, 90, 180], type=int, default=90)
    cli.add_argument("--events", type=Path)
    cli.add_argument("--period", nargs=3, metavar=("START", "END", "OBSERVED"))
    args = cli.parse_args()
    if args.events:
        if not args.period:
            cli.error("Supply UTC dates for the sample and follow-up")
        rows = json.loads(args.events.read_text(encoding="utf8"))
        if not rows or any(r["repo"] != args.repo for r in rows):
            cli.error("Provide one nonempty repository sample")
        dates = []
        for value in args.period:
            instant = datetime.fromisoformat(value)
            dates.append(instant.astimezone(UTC) if instant.tzinfo else instant.replace(tzinfo=UTC))
        print(json.dumps(aggregate(rows, *dates)))
    else:
        print(json.dumps(asyncio.run(rolling(args.repo, args.days, ROOT / ".agent" / "activity"))))


if __name__ == "__main__":
    main()
