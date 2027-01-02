"""Run 'python app.py' for local editing or 'python app.py build' for a static site."""

import argparse
import json
import re
from functools import lru_cache
from pathlib import Path
from urllib.parse import urlsplit

import uvicorn
from fastapi import FastAPI
from fastapi.responses import FileResponse, HTMLResponse, PlainTextResponse
from fastapi.staticfiles import StaticFiles
from jinja2 import Environment, FileSystemLoader, StrictUndefined
from starlette.middleware.gzip import GZipMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware

from osbuddy import VERSION, accounts, activity
from osbuddy.cycle import CYCLE, YEARS
from osbuddy.cycle import read as read_data
from osbuddy.discovery import SKILLS, discover
from osbuddy.evidence import apply_review
from osbuddy.github_search import router
from osbuddy.limits import RequestLimits
from osbuddy.presentation import interface
from osbuddy.program_sources import COVERAGE, CURRENT
from osbuddy.ranking import FUNDING, LABELS, WEIGHTS, funding_map, rank_program, shared_paid

ROOT = Path(__file__).resolve().parent
templates = Environment(
    loader=FileSystemLoader(ROOT / "templates"),
    autoescape=True,
    undefined=StrictUndefined,
    trim_blocks=True,
    lstrip_blocks=True,
)
# The tracker uses the declared order of tabs and form fields.
templates.policies["json.dumps_kwargs"] = {
    "sort_keys": False,
    "ensure_ascii": False,
    "separators": (",", ":"),
}
app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(router)
app.include_router(accounts.router)
app.include_router(activity.router)
app.add_middleware(RequestLimits)
app.add_middleware(GZipMiddleware, minimum_size=2048, compresslevel=5)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])


@app.middleware("http")
async def security(request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; script-src-attr 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data:; connect-src 'self' https://api.github.com; "
        "object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
    )
    if request.url.path.startswith(("/api/", "/auth/")):
        response.headers["Cache-Control"] = "no-store"
    return response


for folder in ("css", "js"):
    app.mount("/" + folder, StaticFiles(directory=ROOT / folder), name=folder)


def check_history(history, routes):
    for key in routes:
        if not re.fullmatch("[a-z][a-z0-9_]*", key):
            raise ValueError(f"Invalid program identifier: {key}")
    for key, rows in history.items():
        if key not in routes or key not in FUNDING:
            raise ValueError(f"Missing route or funding category for {key}")
        seen = set()
        for row in rows:
            if row["name"] in seen:
                raise ValueError(f"Duplicate community in {key}: {row['name']}")
            seen.add(row["name"])
            if not all(row["refs"].get(str(y)) for y in YEARS):
                raise ValueError(f"Missing annual evidence for {row['name']}")
            links = [row["url"]] + [url for group in row["refs"].values() for url in group]
            for link in links:
                parsed = urlsplit(link)
                if parsed.scheme not in ("https", "http") or not parsed.hostname or parsed.username:
                    raise ValueError(f"Invalid project or evidence link in {key}: {row['name']}")


def context(review=None):
    """Build the public page independently of any SQLite snapshot."""
    history = read_data("historyData")
    routes = read_data("routes")
    events = read_data("events")
    terms = read_data("funding")
    categories = funding_map(routes, terms)
    apply_review(history, routes, events, read_data("reviewed") if review is None else review)
    identities = read_data("identities")
    for key, rows in history.items():
        seen = set()
        for row in rows:
            uid = key + "/" + row["name"]
            canonical = identities["aliases"].get(uid, row.get("match") or row["name"])
            if canonical in seen:
                raise ValueError("Duplicate identity in program")
            seen.add(canonical)
            row["canonical"] = canonical
            if uid in identities["parents"]:
                row["parent"] = identities["parents"][uid]
    check_history(history, routes)
    archive = read_data("snapshot")
    by_name = {row["name"]: row for row in archive}
    samples = read_data("projectSamples")
    for sample in [*archive, *samples.values()]:
        repo = sample.get("sampleRepo")
        if repo and not re.fullmatch(r"https://github\.com/[\w.-]+/[\w.-]+/?", repo):
            raise ValueError("Expected a public GitHub sample repository URL")
    listings = read_data("listings")
    rankings = {
        key: rank_program(key, rows, by_name, samples, listings, categories)
        for key, rows in history.items()
    }
    browser = {
        "catalog": read_data("catalog"),
        "plan": read_data("plan"),
        "programs": read_data("programs"),
        "funding": terms,
        "cycle": CYCLE,
        "schema": read_data("schema"),
        "routes": routes,
        "historyData": history,
        "snapshot": [
            {
                k: v
                for k, v in row.items()
                if k
                not in {
                    "priority",
                    "rank",
                    "fundingHistory",
                    "lowerInterest",
                    "responseSignal",
                    "mergeSignal",
                    "capacitySignal",
                }
            }
            for row in archive
        ],
        "rankings": rankings,
        "weights": WEIGHTS,
        "factorNames": LABELS,
    }
    options = browser["schema"]["Organizations"]["verified"]
    browser["schema"]["Organizations"]["verified"] = [
        label.replace("{year}", str(CYCLE["current"])) for label in options
    ]
    browser["ui"] = interface(browser["schema"])
    browser["choices"] = discover(history, rankings, browser["catalog"])
    browser["programEvents"] = events
    for program in browser["programs"]:
        program_id = next((key for key, route in routes.items() if route[1] == program["title"]), None)
        if not program_id or program["title"] not in terms:
            raise ValueError("Unknown program or missing funding evidence")
        program["programId"] = program_id
        closing = next(
            (
                e
                for e in events
                if e["program"] == program_id
                and e["title"] == "Applications close"
                and int(e["when"][:4]) == CYCLE["current"]
                and e.get("source")
            ),
            None,
        )
        if closing:
            program["closing"] = closing["when"]
            program["date"] = closing["when"][:10]
            program["window"] = "Reviewed closing date " + closing["when"]
    browser["fundingEvidence"] = read_data("fundingChecks")
    baseline = read_data("monitorBaseline")
    for key, item in browser["fundingEvidence"].items():
        check = baseline.get(key + "|funding|" + item["source"], {})
        term = terms[routes[key][1]]
        if len(term) > 2 and term[2] != item["source"]:
            raise ValueError("Inconsistent funding URL for " + key)
        item["verification"] = "Source monitored" if check.get("digest") else "Manual check only"
    browser["contract"] = read_data("contract")
    browser["legacy"] = read_data("legacy")
    browser["coverage"] = sum(c["rank"] is not None for c in browser["choices"])
    return dict(
        browser=browser,
        routes=routes,
        history=history,
        rankings=rankings,
        skills=SKILLS,
        cycle=CYCLE,
        version=VERSION,
        shared=shared_paid(history, categories),
        weights=WEIGHTS,
        labels=LABELS,
        funding=categories,
        archive=by_name,
    )


def render_page():
    signature = tuple(
        (f.name, f.stat().st_mtime_ns, f.stat().st_size)
        for folder in ("data", "templates")
        for f in sorted((ROOT / folder).iterdir())
        if f.is_file()
    )
    return cached_page(signature)


@lru_cache(maxsize=2)
def cached_page(signature):
    return templates.get_template("index.html").render(**context())


@app.get("/", response_class=HTMLResponse)
@app.get("/index.html", response_class=HTMLResponse)
def dashboard():
    return HTMLResponse(render_page(), headers={"Cache-Control": "no-store"})


@app.get("/docs/ranking-methodology.md")
def methodology():
    return FileResponse(ROOT / "docs/ranking-methodology.md", media_type="text/plain")


def credits_section(readme: str) -> str:
    """Extract the final README section for local display and GitHub Pages."""
    heading = "## Credits and acknowledgements"
    lines = readme.splitlines()
    if lines.count(heading) != 1:
        raise ValueError("Expected one README credits section")
    body = lines[lines.index(heading) + 1 :]
    if not any(line.strip() for line in body) or any(line.startswith(("# ", "## ")) for line in body):
        raise ValueError("README credits must be nonempty and last")
    return "\n".join([heading, *body]) + "\n"


@app.get("/README.md")
def credits():
    return PlainTextResponse(credits_section((ROOT / "README.md").read_text(encoding="utf8")))


@app.get("/health")
def health():
    return {"ok": True}


@app.get("/api/updates")
def update_status():
    path = ROOT / ".agent" / "updates.json"
    if not path.exists():
        return {"programs": {}}
    report = json.loads(path.read_text(encoding="utf8"))
    monitor = path.with_name("monitor.json")
    checks = list(json.loads(monitor.read_text(encoding="utf8")).values()) if monitor.exists() else []
    return {
        "checked": report["checked"],
        "year": report["year"],
        "programs": {
            key: {
                "complete": group["complete"],
                "scope": COVERAGE[key],
                "checks": [
                    {"kind": c["kind"], "status": c["status"], "checked": c.get("checked")}
                    for c in checks if c["program"] == key
                ],
                "funding": group.get("funding", {}),
                "current": key in CURRENT,
                "errors": group.get("errors", []),
                "last": (group.get("last_good") or {}).get("checked"),
                "records": sorted((group.get("last_good") or {}).get("records", {}).values()),
                "count": len((group.get("last_good") or {}).get("records", {})),
                "review": group.get("unmatched", []),
                "candidates": group.get("candidates", []),
            }
            for key, group in report["programs"].items()
            if key in COVERAGE
        },
    }


def build():
    page = render_page()
    target = ROOT / "index.html"
    temporary = target.with_suffix(".html.tmp")
    temporary.write_text(page, encoding="utf-8", newline="\n")
    temporary.replace(target)
    print("Built index.html. Keep css/, js/, docs/, README.md and LICENSE alongside it.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=("serve", "build"), nargs="?", default="serve")
    parser.add_argument("--port", default=8000, type=int)
    args = parser.parse_args()
    if args.command == "build":
        build()
    else:
        uvicorn.run(
            app,
            host="127.0.0.1",
            port=args.port,
            access_log=False,
            proxy_headers=False,
            timeout_keep_alive=5,
            limit_concurrency=64,
        )
