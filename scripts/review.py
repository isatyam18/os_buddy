"""Preview and approve individual public changes, with recoverable local history."""

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path

from app import context, templates
from osbuddy.cycle import ROOT
from osbuddy.maintenance import atomic, writer

FILE = ROOT / "data/reviewed.json"
ARCHIVE = ROOT / ".agent/reviews"


def execute(command, rows, target=FILE, archive=ARCHIVE):
    if command == "preview":
        return _execute(command, rows, target, archive)
    if command not in {"rollback", "apply"}:
        raise ValueError("Unknown command")
    with writer(archive.parent):
        marker = archive.parent / "pending-review.json"
        if marker.exists():
            # The reviewed JSON is authoritative after an interrupted update.
            import hashlib

            current = target.read_text(encoding="utf8")
            digest = hashlib.sha256(current.encode()).hexdigest()
            if digest not in json.loads(marker.read_text(encoding="utf8")):
                raise ValueError("Unexpected changes during recovery. Review pending-review.json.")
            page = templates.get_template("index.html").render(**context(json.loads(current)))
            atomic(target.parent.parent / "index.html", page)
            marker.unlink()
        return _execute(command, rows, target, archive)


def _execute(command, rows, target, archive):
    previous = target.read_text(encoding="utf8")
    original = json.loads(previous)
    proposed = rows if command == "rollback" else original + rows
    if not isinstance(proposed, list):
        raise ValueError("Expected a list of changes")
    before, after = context(original), context(proposed)
    html = templates.get_template("index.html").render(**after)

    def scores(state):
        return {
            (r["id"], r["name"]): (r["rank"], r["priority"], r["funded"])
            for r in state["browser"]["choices"]
        }

    old, new = scores(before), scores(after)
    for key in sorted(set(old) | set(new)):
        if old.get(key) != new.get(key):
            print(ascii(key), old.get(key), "->", new.get(key))
    if before["browser"]["programEvents"] != after["browser"]["programEvents"]:
        print("Calendar changed")
    if command == "preview" or original == proposed:
        return
    archive.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%S%f")
    if target.read_text(encoding="utf8") != previous:
        raise ValueError("Review changed during validation")
    atomic(archive / (stamp + ".json"), previous)
    import hashlib

    marker = archive.parent / "pending-review.json"
    new_text = json.dumps(proposed, ensure_ascii=False, indent=2) + "\n"
    atomic(marker, json.dumps([hashlib.sha256(v.encode()).hexdigest() for v in (previous, new_text)]))
    atomic(target, new_text)
    try:
        atomic(target.parent.parent / "index.html", html)
    except OSError:
        atomic(target, previous)
        raise
    marker.unlink()
    print("Saved. Previous review:", stamp)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("command", choices=["preview", "apply", "rollback"])
    cli.add_argument("path", type=Path)
    cli.add_argument("--item", type=int, help="One-based row number")
    args = cli.parse_args()
    if args.command == "rollback" and (args.path.resolve().parent != ARCHIVE.resolve() or args.item):
        cli.error("Select a complete saved review from .agent/reviews")
    rows = json.loads(args.path.read_text(encoding="utf-8-sig"))
    if not isinstance(rows, list) or (args.item is not None and not 1 <= args.item <= len(rows)):
        cli.error("Expected a list and a valid row number")
    execute(args.command, rows if args.item is None else [rows[args.item - 1]])
