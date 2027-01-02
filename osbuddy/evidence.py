"""Apply reviewed public evidence to a fresh in-memory dataset only."""

import re
from datetime import date, datetime, timedelta
from urllib.parse import urlsplit

from osbuddy.cycle import END, YEARS
from osbuddy.ranking import CATEGORIES


def public_url(value):
    if not isinstance(value, str) or any(c.isspace() or c in '<>"\\' for c in value):
        raise ValueError("Expected a public HTTPS source")
    url = urlsplit(value)
    if url.scheme != "https" or not url.hostname or url.username is not None or url.query:
        raise ValueError("Use a public HTTPS source without login details or query parameters")
    return value


def apply_review(history, routes, events, changes):
    for change in changes:
        if set(change) != {"kind", "program", "name", "year", "value", "source", "checked"}:
            raise ValueError("Unexpected review fields")
        key, name, year = change["program"], change["name"], change["year"]
        value, kind = change["value"], change["kind"]
        if (
            key not in routes
            or not isinstance(name, str)
            or not name.strip()
            or len(name) > 160
            or type(year) is not int
        ):
            raise ValueError("Invalid program, year or name")
        source = public_url(change["source"])
        checked = date.fromisoformat(change["checked"]).isoformat()
        if kind == "event":
            if (
                not re.fullmatch(r"\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\dZ)?", value)
                or datetime.fromisoformat(value).year != year
            ):
                raise ValueError("Invalid event date")
            prior = next(
                (
                    e["when"]
                    for e in events
                    if (e["program"], e["title"], int(e["when"][:4])) == (key, name, year)
                ),
                None,
            )
            events[:] = [
                e for e in events if (e["program"], e["title"], int(e["when"][:4])) != (key, name, year)
            ]
            events.append(
                dict(
                    program=key,
                    title=name,
                    when=value,
                    source=source,
                    checked=checked,
                    previous=prior,
                    status="Confirmed",
                    timezone="UTC" if "T" in value else "Date only",
                )
            )
            continue
        if year != END or key not in history:
            raise ValueError("Only edit the active comparison year")
        row = next((r for r in history[key] if r["name"] == name), None)
        if kind == "community":
            if row or set(value) != {"topic", "url", "refs"} or not isinstance(value["topic"], str):
                raise ValueError("Expected a new community with topic, URL and yearly evidence")
            public_url(value["url"])
            if set(value["refs"]) != {str(y) for y in YEARS}:
                raise ValueError("Provide all three years")
            for urls in value["refs"].values():
                if not isinstance(urls, list) or not urls:
                    raise ValueError("Missing annual evidence")
                for link in urls:
                    public_url(link)
            history[key].append(dict(value, name=name, match=name))
        elif row is None:
            raise ValueError("Unknown organization")
        elif kind == "activity":
            if not isinstance(value, dict) or set(value) != {
                "PRs",
                "reviews7d",
                "merged30d",
                "start",
                "end",
                "sampleRepo",
            }:
                raise ValueError("Invalid activity")
            if date.fromisoformat(value["end"]) - date.fromisoformat(value["start"]) != timedelta(
                days=90
            ) or date.fromisoformat(checked) - date.fromisoformat(value["end"]) < timedelta(days=30):
                raise ValueError("Require a 90-day cohort and complete follow-up")
            public_url(value["sampleRepo"])
            if any(
                type(value[k]) is not int or not 0 <= value[k] <= value["PRs"]
                for k in ("PRs", "reviews7d", "merged30d")
            ):
                raise ValueError("Invalid counts")
            row["activity"] = dict(value, checked=checked, source=source)
        elif kind == "capacity" and type(value) is int and 0 <= value <= 10000:
            row["capacity"] = value
            row["capacitySource"] = source
        elif kind == "funding" and value in CATEGORIES:
            row["funding"] = dict(status=value, year=year, source=source, checked=checked)
        elif kind == "retire" and value is True:
            history[key].remove(row)
        else:
            raise ValueError("Invalid review action")
