"""Read-only public GitHub search. No user-controlled hosts, credentials or raw queries."""

import re
from datetime import date, timedelta
from typing import Literal

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field, model_validator

router = APIRouter()
URL = "https://api.github.com/search/issues"
OWNER = r"[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?"
REPO = rf"{OWNER}/[A-Za-z0-9_.-]{{1,100}}"


class Search(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    kind: Literal["prs", "issues"]
    target: str = Field(min_length=1, max_length=140)
    label: Literal["good first issue", "help wanted", "documentation", "any"] = "good first issue"
    days: Literal[0, 7, 30, 90] = 30
    available: bool = True
    page: int = Field(default=1, ge=1, le=50)

    @model_validator(mode="after")
    def validate_target(self):
        pattern = OWNER if self.kind == "prs" else REPO
        if not re.fullmatch(pattern, self.target) or self.target.split("/")[-1] in {".", ".."}:
            raise ValueError("Expected a GitHub username or owner/repository")
        return self

    def query(self):
        if self.kind == "prs":
            return f"is:public is:pr author:{self.target}"
        terms = ["is:public", "is:issue", "is:open", f"repo:{self.target}"]
        if self.label != "any":
            terms.append(f'label:"{self.label}"')
        if self.available:
            terms.extend(["no:assignee", "-linked:pr"])
        if self.days:
            terms.append(f"updated:>={date.today() - timedelta(days=self.days)}")
        return " ".join(terms)


def normalize(item, search):
    repo = item["repository_url"].removeprefix("https://api.github.com/repos/")
    if not re.fullmatch(REPO, repo) or repo.split("/")[-1] in {".", ".."}:
        raise ValueError("Unexpected project")
    number = int(item["number"])
    if number <= 0 or not isinstance(item["title"], str) or not item["title"].strip():
        raise ValueError("Unexpected record")
    for key in ("created_at", "updated_at"):
        date.fromisoformat(item[key][:10])
    result = dict(
        title=item["title"],
        org=repo,
        opened=item["created_at"][:10],
        last=item["updated_at"][:10],
        comments=int(item.get("comments", 0)),
    )
    if search.kind == "prs":
        if item["state"] not in {"open", "closed"}:
            raise ValueError("Unexpected PR state")
        pr = item["pull_request"]
        merged = pr["merged_at"] if item["state"] == "closed" else pr.get("merged_at")
        if item["user"]["login"].casefold() != search.target.casefold():
            raise ValueError("Unexpected author")
        if merged:
            stage = "Merged"
        elif item["state"] == "closed":
            stage = "Closed"
        else:
            stage = "Draft PR" if item.get("draft") else "In review"
        result.update(stage=stage, pr=f"https://github.com/{repo}/pull/{number}")
    else:
        if repo.lower() != search.target.lower() or "pull_request" in item or item["state"] != "open":
            raise ValueError("Unexpected issue")
        result.update(
            issue=f"https://github.com/{repo}/issues/{number}",
            assigned=bool(item.get("assignees")),
            stage="Investigating",
            labels=[label["name"] for label in item.get("labels", [])][:5],
        )
    return result


async def fetch_page(params):
    async with httpx.AsyncClient(timeout=12, follow_redirects=False, trust_env=False) as client:
        return await client.get(URL, params=params, headers={"Accept": "application/vnd.github+json"})


@router.post("/api/github")
async def search_public(search: Search):
    try:
        response = await fetch_page(
            {
                "q": search.query(),
                "page": search.page,
                "per_page": 20,
                "sort": "updated",
                "order": "desc",
            }
        )
        if response.status_code in {403, 429}:
            raise HTTPException(429, "GitHub limited this search. Wait a minute and try again.")
        if response.status_code in {404, 422}:
            raise HTTPException(
                422, "Check the spelling and public visibility of the account or repository."
            )
        response.raise_for_status()
        page = response.json()
        return {
            "total": int(page["total_count"]),
            "partial": bool(page["incomplete_results"]),
            "items": [normalize(item, search) for item in page["items"]],
        }
    except (httpx.HTTPError, KeyError, ValueError, TypeError, AttributeError):
        raise HTTPException(
            502, "GitHub search is unavailable or returned incomplete data. Try again later."
        ) from None
