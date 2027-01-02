"""Single definition of the reviewed comparison period."""

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
END = 2026
CURRENT = END + 1
YEARS = tuple(range(END - 2, END + 1))
PREVIOUS = YEARS[0] - 1
CYCLE = dict(end=END, current=CURRENT, previous=PREVIOUS, years=[PREVIOUS, *YEARS])


def read(name):
    return json.loads((ROOT / "data" / f"{name}.json").read_text(encoding="utf-8-sig"))
