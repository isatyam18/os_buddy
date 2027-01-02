"""Discovery checks the build. Run python -m tests.test_distribution for strict review."""

import hashlib
import json
import re
import unittest
import warnings
from datetime import date

from app import ROOT, credits_section, render_page

ASSETS = (
    "css/base.css",
    "css/layout.css",
    "css/components.css",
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
    "LICENSE",
    "docs/ranking-methodology.md",
    "README.md",
    "docs/sources.md",
    "docs/source-inventory.json",
)


SOURCES = {"directory", "events", "programs", "credits"}


def payload_digest(payload):
    digest = hashlib.sha256()
    for name, body in sorted(payload.items()):
        digest.update(name.encode() + b"\0")
        digest.update(hashlib.sha256(body.replace(b"\r\n", b"\n")).digest())
    return digest.hexdigest()


def require_review(payload, review):
    if not isinstance(review, dict):
        raise ValueError("Expected a distribution review object")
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
    if set(payload) != {"index.html", *PUBLIC}:
        raise ValueError("Unexpected Pages files")
    if review.get("digest") != payload_digest(payload):
        raise ValueError("Site changed since redistribution review.")


def check_notices(payload):
    license_text = payload["LICENSE"]
    for required in (
        b"MIT License",
        b"Copyright (c) 2026 OS Buddy contributors",
        b"Copyright (c) 2027 isatyam18",
        b"Permission is hereby granted",
        b"THE SOFTWARE IS PROVIDED",
    ):
        if required not in license_text:
            raise ValueError("Incomplete MIT license")
    credits = credits_section(payload["README.md"].decode("utf8")).encode()
    for marker in (
        b"### Program information",
        b"### Research and tools",
        b"### Adaptations and original notices",
        b"CC BY 4.0",
        b"CC BY 3.0",
    ):
        if marker not in credits:
            raise ValueError("Incomplete README credits")


def site_files():
    html = render_page()
    assets = set(re.findall(r'(?:href|src)="((?:css|js)/[^"]+)"', html))
    if assets != set(ASSETS):
        raise ValueError("Review changed Pages assets.")
    files = {name: ROOT / name for name in ("index.html", *PUBLIC)}
    if any(path.is_symlink() or path.resolve() != path for path in files.values()):
        raise ValueError("Unexpected linked file in the public assets.")
    payload = {name: path.read_bytes() for name, path in files.items()}
    if payload["index.html"].decode("utf8").replace("\r\n", "\n") != html:
        raise ValueError("Rebuild index.html before publishing.")
    check_notices(payload)
    return payload


def read_review(payload):
    inventory = json.loads(payload["docs/source-inventory.json"])
    groups = [k for group in inventory.values() for k in group]
    if (
        set(inventory) != SOURCES | {"localSchema"}
        or len(set(groups)) != len(groups)
        or set(groups) != {p.stem for p in (ROOT / "data").glob("*.json")}
    ):
        raise ValueError("Unreviewed data inputs")
    review = json.loads((ROOT / "docs/distribution.json").read_text(encoding="utf8"))
    if (
        not isinstance(review, dict)
        or "digest" not in review
        or not isinstance(review.get("decisions"), dict)
        or set(review["decisions"]) != SOURCES
    ):
        raise ValueError("Expected all four source groups in the distribution review")
    return review


class Distribution(unittest.TestCase):
    def test_dashboard_review(self):
        files = site_files()
        review = read_review(files)
        if review.get("digest") is None and all(v is None for v in review["decisions"].values()):
            warnings.warn(
                "Redistribution review open for all four source groups. See docs/sources.md.",
                stacklevel=2,
            )
            return
        require_review(files, review)

    def test_notices(self):
        files = {name: (ROOT / name).read_bytes() for name in ("LICENSE", "README.md")}
        for name, marker in (
            ("LICENSE", b"Permission is hereby granted"),
            ("LICENSE", b"Copyright (c) 2026 OS Buddy contributors"),
            ("README.md", b"### Adaptations and original notices"),
        ):
            with self.subTest(marker=marker), self.assertRaises(ValueError):
                check_notices(files | {name: files[name].replace(marker, b"")})

    def test_inventory_rejects_untracked_and_duplicate_inputs(self):
        name = "docs/source-inventory.json"
        inventory = json.loads((ROOT / name).read_bytes())
        for extra in ("unknown-input", inventory["directory"][0]):
            changed = inventory | {"directory": [*inventory["directory"], extra]}
            with self.subTest(extra=extra), self.assertRaisesRegex(ValueError, "Unreviewed data"):
                read_review({name: json.dumps(changed).encode()})

    def test_release_gate(self):
        payload = {name: b"fixture" for name in ("index.html", *PUBLIC)}
        with self.assertRaises(ValueError):
            require_review(payload, {"digest": None, "decisions": {}})
        decision: dict = {
            "digest": payload_digest(payload),
            "decisions": {
                key: {
                    "decision": "removed",
                    "evidence": "synthetic fixture",
                    "reviewer": "test",
                    "date": "2025-01-01",
                }
                for key in SOURCES
            },
        }
        require_review(payload, decision)
        with self.assertRaisesRegex(ValueError, "review object"):
            require_review(payload, None)
        with self.assertRaisesRegex(ValueError, "Unexpected Pages files"):
            require_review(payload | {"extra": b""}, decision)
        for field, value in (
            ("date", "9999-01-01"),
            ("reviewer", ""),
            ("evidence", " "),
            ("decision", "pending"),
        ):
            with self.subTest(field=field), self.assertRaises(ValueError):
                invalid = dict(decision["decisions"])
                invalid["events"] = invalid["events"] | {field: value}
                require_review(payload, decision | {"decisions": invalid})
        payload["index.html"] = b"changed page"
        with self.assertRaises(ValueError):
            require_review(payload, decision)


class CreditNotices(unittest.TestCase):
    def test_readme_credits_required_at_end(self):
        heading = "## Credits and acknowledgements"
        for text in ("", heading, f"{heading}\n{heading}\nCredit", f"{heading}\nCredit\n## Other"):
            with self.subTest(text=text), self.assertRaises(ValueError):
                credits_section(text)


if __name__ == "__main__":
    # Strict pre-publication check, independent of normal test discovery.
    files = site_files()
    print("Dashboard digest", payload_digest(files))
    try:
        require_review(files, read_review(files))
    except ValueError as error:
        raise SystemExit(str(error)) from error
    print("Redistribution review matches the dashboard.")
