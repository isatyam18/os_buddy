"""Program-level comparisons. Change the weights here, then refresh the page."""

from math import floor
from statistics import mean

from osbuddy.cycle import END, read

WEIGHTS = {"funding": 0, "competition": 20, "response": 25, "merge": 30, "capacity": 25}
LABELS = {
    "funding": "Funding",
    "competition": "Lower public mention count",
    "response": "Peer review or reply",
    "merge": "Merges",
    "capacity": "Capacity",
}
# Funding is an eligibility filter. Project-specific evidence overrides the program.
CATEGORIES = {
    "Stipend": 100,
    "Varies by listing": 50,
    "Historical unpaid": 0,
    "Unpaid": 0,
    "No stipend advertised": 0,
    "Unknown": None,
    "Historical": None,
}


def funding_map(routes, terms):
    return {key: CATEGORIES.get(terms[row[1]][0]) for key, row in routes.items()}


FUNDING = funding_map(read("routes"), read("funding"))


def funding_for(program, row, funding=FUNDING):
    proof = row.get("funding")
    if proof and proof["year"] == END:
        return CATEGORIES[proof["status"]]
    return funding[program]


def metrics_for(program, row, archive, samples, listings):
    """Keep GSoC evidence separate from other programs' activity."""
    gsoc = program == "gs"
    sample = archive.get(row.get("match"), {}) if gsoc else samples.get(row["name"], {})
    if row.get("activity"):
        sample = {**sample, **row["activity"], "subproject": True}
    count = sample.get("PRs") or 0
    threads = sample.get("threads") if gsoc else None
    terms = listings.get(program, {}).get(row["name"])
    volume = sample.get(f"projects{END}") if gsoc else sum(terms) if terms else None
    return {
        "years": len(row["refs"]),
        "count": count,
        "period": sample["start"] + " to " + sample["end"] if "start" in sample else "Jan–Mar 2026",
        "accounts": sample.get("gsocAccounts" if gsoc else "mentions") or None,
        "threads": threads,
        "replied": sample.get("replies7d") if threads else None,
        "reviewed": sample.get("reviews7d") if count else None,
        "merged": sample.get("merged30d") if count else None,
        "repo": sample.get("sampleRepo") or "",
        "subproject": bool(sample.get("subproject")),
        "volume": row.get("capacity", volume),
    }


def percentile(value, pool):
    """Ties use the average position. Missing observations never become zeros."""
    observed = [item for item in pool if item is not None]
    if value is None or len(observed) < 2:
        return None
    lower = sum(item < value for item in observed)
    ties = observed.count(value)
    return 100 * (lower + (ties - 1) / 2) / (len(observed) - 1)


def adjust(score, size, prior, subproject):
    if score is None:
        return None
    return 50 + (score - 50) * size / (size + prior) * (0.6 if subproject else 1)


def rank_program(program, rows, archive, samples, listings, funding=FUNDING):
    if set(WEIGHTS) != set(LABELS) or sum(WEIGHTS.values()) != 100 or min(WEIGHTS.values()) < 0:
        raise ValueError("Provide five non-negative weights totaling 100.")
    metrics = [metrics_for(program, row, archive, samples, listings) for row in rows]
    interest = [m["accounts"] for m in metrics]
    capacity = [m["volume"] for m in metrics]

    def rates(field, denominator):
        return [m[field] / m[denominator] if m[denominator] else None for m in metrics]

    reviews = rates("reviewed", "count")
    merges = rates("merged", "count")
    replies = rates("replied", "threads")
    results = []
    for i, m in enumerate(metrics):

        def signal(pool, size, prior, reverse=False, i=i, m=m):
            score = percentile(pool[i], pool)
            if reverse and score is not None:
                score = 100 - score
            return adjust(score, size, prior, m["subproject"])

        response = [signal(reviews, m["count"], 30), signal(replies, m["threads"], 5)]
        response = [value for value in response if value is not None]
        factors = {
            "funding": funding_for(program, rows[i], funding),
            "competition": signal(interest, m["accounts"], 4, reverse=True),
            "response": mean(response) if response else None,
            "merge": signal(merges, m["count"], 30),
            "capacity": percentile(capacity[i], capacity),
        }
        known = sum(value is not None for value in factors.values())
        points = sum((50 if value is None else value) * WEIGHTS[key] for key, value in factors.items())
        # Match the original planner's half-up rounding before assigning ties.
        total = floor(points / 10 + 0.5) / 10 if known > 1 else None
        confidence = (
            "Limited"
            if known < 4 or m["count"] < 20
            else "Strong"
            if known == 5 and m["count"] >= 50 and not m["subproject"]
            else "Moderate"
        )
        if confidence == "Limited":
            total = None
        results.append(
            dict(index=i, metrics=m, factors=factors, known=known, total=total, confidence=confidence)
        )

    for result in results:
        m = result["metrics"]
        details = [
            (
                f"{m['reviewed']} reviews and {m['merged']} merges on {m['count']} PRs."
                if m["count"]
                else "No comparable PR sample."
            ),
            (
                f"{m['accounts']} accounts mentioned the program."
                if m["accounts"]
                else "No comparable mention count."
            ),
        ]
        if m["threads"]:
            details.append(f"{m['replied']} of {m['threads']} threads received replies.")
        if m["volume"] is not None:
            details.append(f"{m['volume']} listings in {END}.")
        result["explanation"] = " ".join(details)

    totals = [r["total"] for r in results if r["total"] is not None]
    for result in results:
        total = result["total"]
        result["rank"] = None if total is None else 1 + sum(t > total for t in totals)
    return results


def shared_paid(history, funding=FUNDING):
    """Only an exact identity or an explicit match may join two program lists."""
    groups: dict[str, dict[str, int]] = {}
    for program, rows in history.items():
        for index, row in enumerate(rows):
            if funding_for(program, row, funding) != 100:
                continue
            name = row.get("canonical") or row.get("match") or row["name"]
            groups.setdefault(name, {})[program] = index
    pairs = [(name, entries) for name, entries in groups.items() if len(entries) > 1]
    return sorted(pairs, key=lambda pair: (-len(pair[1]), pair[0].casefold()))
