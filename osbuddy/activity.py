"""Bounded, on-demand public GitHub repository activity sample."""

import asyncio
from datetime import UTC, datetime, timedelta
from statistics import median
from time import monotonic
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator

from osbuddy.github_search import REPO

router = APIRouter()


class Activity(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Literal["issues"] = "issues"
    target: str = Field(pattern="^" + REPO + "$", max_length=140)

    @field_validator("target")
    @classmethod
    def valid_path(cls, value: str) -> str:
        if value.split("/")[-1] in {".", ".."}:
            raise ValueError("Invalid repository")
        return value

    days: Literal[30, 90, 180] = 90


cache: dict = {}
inflight: dict = {}


def summarize(pulls, reviews):
    closed = [p for p in pulls if p["state"] == "closed"]
    merged = sum(bool(p["merged_at"]) for p in closed)
    times = []
    team, changes, first, first_merged, first_closed = 0, 0, 0, 0, 0
    for pr, responses in zip(pulls, reviews, strict=True):
        if pr.get("author_association") in {"FIRST_TIMER", "FIRST_TIME_CONTRIBUTOR"}:
            first += 1
            first_closed += pr["state"] == "closed"
            first_merged += bool(pr.get("merged_at"))
        other = [
            r
            for r in responses
            if r.get("submitted_at")
            and r.get("user")
            and r["user"]["type"] == "User"
            and r["user"]["login"] != pr["user"]["login"]
        ]
        team += any(r.get("author_association") in {"OWNER", "MEMBER", "COLLABORATOR"} for r in other)
        changes += any(r.get("state") == "CHANGES_REQUESTED" for r in other)
        submitted = [datetime.fromisoformat(r["submitted_at"]) for r in other]
        if submitted:
            hours = (min(submitted) - datetime.fromisoformat(pr["created_at"])).total_seconds() / 3600
            if hours >= 0:
                times.append(hours)
    return dict(
        team=team,
        changes=changes,
        unanswered=len(pulls) - len(times),
        first=first,
        first_closed=first_closed,
        first_merged=first_merged,
        total=len(pulls),
        closed=len(closed),
        merged=merged,
        rate=round(100 * merged / len(closed)) if closed else None,
        authors=len({p["user"]["login"] for p in pulls}),
        reviewed=len(times),
        hours=round(median(times), 1) if times else None,
        checked=datetime.now(UTC).isoformat(),
    )


@router.post("/api/activity")
async def activity(query: Activity):
    if query.kind != "issues":
        raise HTTPException(422, "Enter owner/repository.")
    key = (query.target.casefold(), query.days)
    if key in cache and monotonic() - cache[key][0] < 600:
        return cache[key][1]
    flight = (asyncio.get_running_loop(), key)
    if flight not in inflight:
        task = asyncio.create_task(measure(query, key))
        inflight[flight] = task
        task.add_done_callback(lambda done: inflight.pop(flight, None))
    return await asyncio.shield(inflight[flight])


async def measure(query, key):
    remaining: list[int] = []
    base = f"https://api.github.com/repos/{query.target}/pulls"
    async with httpx.AsyncClient(timeout=10, trust_env=False) as api:

        async def read(url, **params):
            response = await api.get(url, params=params)
            if response.status_code in (403, 429):
                raise HTTPException(429, "GitHub request limit reached. Try later.")
            budget = response.headers.get("x-ratelimit-remaining", "")
            if budget.isdigit():
                remaining.append(int(budget))
            response.raise_for_status()
            rows = response.json()
            if not isinstance(rows, list):
                raise ValueError()
            return rows

        try:
            cutoff = datetime.now(UTC) - timedelta(days=query.days)
            rows = await read(base, state="all", per_page=100, sort="created", direction="desc")
            eligible = [
                p
                for p in rows
                if p.get("user")
                and p["user"]["type"] == "User"
                and datetime.fromisoformat(p["created_at"]) >= cutoff
            ]
            pulls = eligible[:24]
            reviews: list = []
            capped = False
            for i in range(0, len(pulls), 4):
                if remaining and min(remaining) == 0:
                    break
                reviews.extend(
                    await asyncio.gather(
                        *(
                            read(f"{base}/{int(p['number'])}/reviews", per_page=100)
                            for p in pulls[i : i + min(4, min(remaining) if remaining else 4)]
                        ),
                        return_exceptions=True,
                    )
                )
                if any(isinstance(v, Exception) for v in reviews) or len(reviews) < min(
                    i + 4, len(pulls)
                ):
                    break
            available = [(p, r) for p, r in zip(pulls, reviews, strict=False) if isinstance(r, list)]
            capped = any(len(r) >= 100 for _, r in available)
            summary = summarize(pulls, [[] for _ in pulls])
            sampled = summarize([p for p, _ in available], [r for _, r in available])
            for field in ("team", "changes", "unanswered", "reviewed", "hours"):
                summary[field] = sampled[field]
            summary.update(
                review_sample=len(available),
                partial=len(available) != len(pulls) or capped,
                remaining=min(remaining) if remaining else None,
            )
            summary.update(days=query.days, truncated=len(eligible) > 24 or len(rows) == 100)
            if len(cache) >= 64:
                cache.pop(next(iter(cache)))
            if not summary["partial"]:
                cache[key] = (monotonic(), summary)
            return summary
        except (httpx.HTTPError, ValueError, TypeError, AttributeError, KeyError):
            raise HTTPException(
                502, "Cannot verify this repository sample. Check its public URL."
            ) from None
