"""Prepare an offline preview using an explicit public-file allowlist. No publishing."""

import argparse
import hashlib
import json
import re
from datetime import date
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

from app import ROOT, render_page, templates
from osbuddy.edition import blank_context

ASSETS = (
    "css/site.css",
    "css/tools.css",
    "css/workspace.css",
    "css/layout.css",
    "css/experience.css",
    "css/planner.css",
    "js/planner.js",
    "js/insights.js",
    "js/state.js",
    "js/recovery.js",
    "js/navigation.js",
    "js/interaction.js",
    "js/journey.js",
    "js/dashboard.js",
    "js/directory.js",
    "js/app.js",
    "js/tools.js",
    "js/workspace.js",
)
PUBLIC = (
    *ASSETS,
    "docs/ranking-methodology.md",
    "LICENSE",
    "DATA_LICENSE.md",
    "ATTRIBUTIONS.md",
    "docs/sources.md",
)


SOURCES = {"directory", "events", "programs", "credits"}


def payload_digest(payload):
    digest = hashlib.sha256()
    for name, body in sorted(payload.items()):
        digest.update(name.encode() + b"\0")
        digest.update(hashlib.sha256(body.replace(b"\r\n", b"\n")).digest())
    return digest.hexdigest()


def require_review(payload, review, *, blank=False):
    decisions = review.get("decisions", {})
    if (
        not isinstance(decisions, dict)
        or set(decisions) != SOURCES
        or any(
            not isinstance(v, dict)
            or v.get("decision") not in {"permitted", "removed"}
            or any(
                not isinstance(v.get(k), str) or not v[k].strip()
                for k in ("evidence", "reviewer", "date")
            )
            for v in decisions.values()
        )
    ):
        raise ValueError("Unresolved redistribution review. See docs/sources.md.")
    for entry in decisions.values():
        if date.fromisoformat(entry["date"]) > date.today():
            raise ValueError("Review date must not be in the future")
    if blank:
        if review.get("edition") != "blank" or any(
            v["decision"] != "removed" for v in decisions.values()
        ):
            raise ValueError("Expected explicit blank edition exclusions")
        if set(payload) != {"index.html", "LICENSE", *ASSETS}:
            raise ValueError("Unexpected blank edition files")
        page = payload["index.html"].decode()
        browser = json.loads(page.split('id="planner-data">')[1].split("</script>")[0])
        if browser != blank_context()["browser"] or not browser["emptyEdition"]:
            raise ValueError("Unexpected blank edition data")
    else:
        if review.get("edition", "full") != "full":
            raise ValueError("Wrong review edition")
        if set(payload) != {"index.html", *PUBLIC}:
            raise ValueError("Unexpected full edition files")
    if review.get("digest") != payload_digest(payload):
        raise ValueError("Preview changed since redistribution review.")


def package(dest: Path, blank=False, *, review=None):
    html = templates.get_template("index.html").render(**blank_context()) if blank else render_page()
    assets = set(re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', html))
    if assets != set(ASSETS):
        raise ValueError("Review changed public assets before packaging.")
    names = (*ASSETS, "LICENSE") if blank else PUBLIC
    files = {name: ROOT / name for name in ("index.html", *names)}
    if any(path.is_symlink() or path.resolve() != path for path in files.values()):
        raise ValueError("Unexpected linked file in the public assets.")
    dest.parent.mkdir(exist_ok=True, parents=True)
    temp = dest.with_suffix(".tmp")
    payload = {
        name: path.read_bytes() for name, path in files.items() if not blank or name != "index.html"
    }
    if blank:
        payload["index.html"] = html.encode()
    elif payload["index.html"].decode("utf8").replace("\r\n", "\n") != html:
        raise ValueError("Rebuild index.html before packaging.")
    # Check the exact in-memory files we will archive, even during a concurrent build.
    if review is not None:
        require_review(payload, review, blank=blank)
    with ZipFile(temp, "w") as archive:
        for name, body in sorted(payload.items()):
            member = ZipInfo(name)
            member.create_system = 3
            member.external_attr = 0o100644 << 16
            archive.writestr(member, body, compress_type=ZIP_DEFLATED)
    with ZipFile(temp) as archive:
        if (
            archive.testzip()
            or sorted(archive.namelist()) != sorted(payload)
            or any(archive.read(k) != v for k, v in payload.items())
        ):
            raise ValueError("Package verification failed")
    temp.replace(dest)
    dest.with_suffix(".zip.sha256").write_text(
        hashlib.sha256(dest.read_bytes()).hexdigest() + "  " + dest.name + "\n", encoding="ascii"
    )

    return payload_digest(payload)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-public", action="store_true")
    parser.add_argument(
        "--blank",
        action="store_true",
        help="Build both editions locally, or check only the blank edition with --check-public",
    )
    args = parser.parse_args()
    review = None
    if args.check_public:
        inventory = json.loads((ROOT / "docs/source-inventory.json").read_text(encoding="utf8"))
        groups = [k for group in inventory.values() for k in group]
        if (
            set(inventory) != SOURCES | {"localSchema"}
            or len(set(groups)) != len(groups)
            or set(groups) != {p.stem for p in (ROOT / "data").glob("*.json")}
        ):
            raise ValueError("Unreviewed data inputs")
        record = "blank-distribution.json" if args.blank else "distribution.json"
        review = json.loads((ROOT / "docs" / record).read_text(encoding="utf8"))
        if not isinstance(review, dict):
            raise ValueError("Expected a distribution review object")
    if not (args.blank and args.check_public):
        digest = package(ROOT / "dist" / "os-buddy-preview.zip", review=review)
        print("Local research preview digest", digest)
    if args.blank:
        digest = package(ROOT / "dist" / "os-buddy-blank.zip", blank=True, review=review)
        print("Blank workspace digest", digest)


if __name__ == "__main__":
    main()
