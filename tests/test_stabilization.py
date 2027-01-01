"""Synthetic failure and boundary cases for local maintenance and distribution."""

import asyncio
import hashlib
import io
import json
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from zipfile import ZipFile

import httpx

import measurements
import refresh
import release
import review
import updates
from cycle import END, YEARS
from evidence import apply_review
from osbuddy.maintenance import fetch_page
from ranking import CATEGORIES


class Stabilization(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(redirect_stdout(io.StringIO()))

    def test_null_review_never_creates_an_unchecked_archive(self):
        for flags in ([], ["--blank"]):
            with (
                patch("sys.argv", ["release.py", "--check-public", *flags]),
                patch(
                    "release.json.loads",
                    side_effect=[
                        json.loads(
                            (release.ROOT / "docs/source-inventory.json").read_text(encoding="utf8")
                        ),
                        None,
                    ],
                ),
                patch("release.package") as pack,
                self.assertRaisesRegex(ValueError, "review object"),
            ):
                release.main()
            pack.assert_not_called()

    def test_archive_scope_and_tampering(self):
        manifest = json.loads((release.ROOT / "docs/blank-distribution.json").read_text(encoding="utf8"))
        archive = self.root / "blank.zip"
        release.package(archive, blank=True, review=manifest)
        with ZipFile(archive) as z:
            files = {k: z.read(k) for k in z.namelist()}
        self.assertEqual(set(files), {"index.html", "LICENSE", *release.ASSETS})
        self.assertIn(b"All rights reserved in new original work", files["LICENSE"])
        self.assertIn(b"MIT License", files["LICENSE"])
        self.assertIn(b"Copyright (c) 2026 OS Buddy contributors", files["LICENSE"])
        for changes in [
            {"data/plan.json": b"[]"},
            {"LICENSE": b"other"},
            {"index.html": (release.ROOT / "index.html").read_bytes()},
        ]:
            with self.assertRaises(ValueError):
                release.require_review(files | changes, manifest, blank=True)
        with self.assertRaises(ValueError):
            release.require_review(files, manifest)
        with self.assertRaises(ValueError):
            release.require_review(files, manifest | {"edition": "full"}, blank=True)
        with (
            patch("sys.argv", ["release.py", "--blank", "--check-public"]),
            patch("release.package") as pack,
        ):
            release.main()
            pack.assert_called_once_with(
                release.ROOT / "dist/os-buddy-blank.zip", blank=True, review=manifest
            )

    def test_three_year_refresh_is_atomic(self):
        (self.root / "data").mkdir()
        (self.root / "data/historyData.json").write_text('{"gs":[]}')
        report = self.root / ".agent" / f"gsoc-{END}.json"
        with (
            patch.object(refresh, "ROOT", self.root),
            patch("sys.argv", ["refresh.py"]),
            patch("httpx.Client.get") as get,
        ):
            get.return_value = httpx.Response(
                200,
                request=httpx.Request("GET", "https://example.org"),
                json=[{"slug": "demo", "name": "Example"}],
            )
            refresh.main()
            self.assertEqual(get.call_count, 3)
            before = report.read_bytes()
            self.assertEqual(len(json.loads(before)["new_candidates"]), 1)
            for failure in [
                httpx.ReadTimeout("timeout"),
                httpx.Response(200, request=httpx.Request("GET", "https://example.org"), json=[]),
            ]:
                get.side_effect = [get.return_value, failure]
                with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as caught:
                    refresh.main()
                self.assertEqual(caught.exception.code, 1)
                self.assertEqual(report.read_bytes(), before)
        with (
            patch("sys.argv", ["refresh.py", "--through", "1900"]),
            redirect_stderr(io.StringIO()),
            self.assertRaises(SystemExit),
        ):
            refresh.main()

    def test_retry_exhaustion(self):
        with (
            patch("osbuddy.maintenance.time.sleep") as sleep,
            httpx.Client(transport=httpx.MockTransport(lambda req: self.timeout())) as client,
        ):
            with self.assertRaises(httpx.ReadTimeout):
                fetch_page(client, "https://example.org")
            self.assertEqual(sleep.call_count, 2)

    def timeout(self):
        raise httpx.ReadTimeout("test")

    def test_review_recovery_and_conflict(self):
        target = self.root / "data/reviewed.json"
        target.parent.mkdir()
        target.write_text("[]")
        archive = self.root / "local/reviews"
        archive.mkdir(parents=True)
        marker = archive.parent / "pending-review.json"
        marker.write_text("[]")
        with self.assertRaises(ValueError):
            review.execute("apply", [], target, archive)
        marker.write_text(json.dumps([hashlib.sha256(b"[]").hexdigest()]))
        review.execute("apply", [], target, archive)
        self.assertFalse(marker.exists())
        self.assertTrue((self.root / "index.html").exists())
        with self.assertRaises(ValueError):
            review.execute("bad", [], target, archive)
        with self.assertRaises(ValueError):
            review.execute("rollback", {}, target, archive)

    def test_evidence_lifecycle(self):
        history: dict[str, list[dict]] = {"gs": []}
        events: list[dict] = []
        url = "https://example.org/"

        def apply(kind, value, year=END):
            apply_review(
                history,
                {"gs": True},
                events,
                [
                    dict(
                        kind=kind,
                        program="gs",
                        name="Example",
                        year=year,
                        value=value,
                        source=url,
                        checked="2026-12-01",
                    )
                ],
            )

        community = dict(topic="Tools", url=url, refs={str(y): [url] for y in YEARS})
        for bad in [
            {},
            community | {"refs": {}},
            community | {"refs": dict.fromkeys(community["refs"], [])},
        ]:
            with self.assertRaises(ValueError):
                apply("community", bad)
        apply("community", community)
        apply("funding", next(iter(CATEGORIES)))
        apply("capacity", 12)
        row = history["gs"][0]
        self.assertEqual(row["capacity"], 12)
        sample = dict(
            PRs=3, reviews7d=2, merged30d=1, start="2026-01-01", end="2026-04-01", sampleRepo=url
        )
        for invalid in [
            {},
            sample | {"end": "2026-03-31"},
            sample | {"reviews7d": 4},
            sample | {"merged30d": True},
        ]:
            with self.assertRaises(ValueError):
                apply("activity", invalid)
        apply("activity", sample)
        self.assertEqual(row["activity"]["PRs"], 3)
        apply("event", f"{END}-01-01")
        apply("event", f"{END}-01-02T00:00:00Z")
        self.assertEqual(len(events), 1)
        self.assertEqual(events[0]["previous"], f"{END}-01-01")
        for kind, value, year in [
            ("event", "invalid", END),
            ("capacity", 42, END - 1),
            ("funding", "invalid", END),
        ]:
            with self.assertRaises(ValueError):
                apply(kind, value, year)
        apply("retire", True)
        self.assertFalse(history["gs"])
        with self.assertRaises(ValueError):
            apply("retire", True)

    def test_rolling_measurements_and_failure(self):
        with patch(
            "measurements.activity", return_value=dict(checked="2026-01-01", total=4, rate=1, hours=3)
        ) as call:

            def collect():
                return asyncio.run(measurements.rolling("demo/test", 90, self.root))

            first = collect()
            second = collect()
            self.assertEqual(second["previous"]["total"], first["total"])
            call.side_effect = httpx.ReadTimeout("timeout")
            with self.assertRaises(httpx.ReadTimeout):
                collect()
            self.assertEqual(len(list(self.root.rglob("*.json"))), 2)

    def test_cohort_boundaries(self):
        start = datetime(2026, 1, 1, tzinfo=UTC)
        end = start + timedelta(days=90)

        def aggregate(rows):
            return measurements.aggregate(rows, start, end, end + timedelta(days=30))

        row = dict(
            repo="demo/test",
            number=1,
            created_at=start.isoformat(),
            bot=False,
            first_peer_review=(start + timedelta(days=7)).isoformat(),
            merged_at=(start + timedelta(days=30)).isoformat(),
        )
        self.assertEqual(
            aggregate(
                [
                    row,
                    row | {"number": 2, "created_at": end.isoformat()},
                    row | {"number": 3, "bot": True},
                ]
            ),
            dict(PRs=1, reviews7d=1, merged30d=1),
        )
        for rows in [[row, row], [row | {"merged_at": (start - timedelta(seconds=1)).isoformat()}]]:
            with self.assertRaises(ValueError):
                aggregate(rows)

    def test_monitor_cli_reports_partial_failure(self):
        with (
            patch.object(updates, "DEST", self.root / "report.json"),
            patch.object(updates, "refresh") as collect,
            patch.object(
                updates, "monitor", return_value=[dict(program="gs", kind="calendar", status="changed")]
            ),
            patch("sys.argv", ["updates.py", "--monitor"]),
        ):
            for failed in [True, False]:
                collect.return_value = dict(
                    programs={"gs": dict(complete=not failed, last_good={"records": []})}, failed=failed
                )
                with self.assertRaises(SystemExit) as result:
                    updates.main()
                self.assertEqual(result.exception.code, int(failed))
        with (
            patch("sys.argv", ["updates.py", "--year", "2000"]),
            redirect_stderr(io.StringIO()),
            self.assertRaises(SystemExit),
        ):
            updates.main()

    def test_event_import_uses_utc_and_one_repository(self):
        sample = self.root / "sample.json"
        sample.write_text(
            json.dumps(
                [
                    dict(
                        repo="demo/test",
                        number=1,
                        created_at="2026-01-01T00:05:00Z",
                        merged_at=None,
                        first_peer_review=None,
                        bot=False,
                    )
                ]
            )
        )
        cmd = ["measurements.py", "demo/test", "--events", str(sample)]
        with patch("sys.argv", cmd), redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            measurements.main()
        cmd += ["--period", "2026-01-01T05:30:00+05:30", "2026-04-01", "2026-05-01"]
        with patch("sys.argv", cmd), redirect_stdout(io.StringIO()) as output:
            measurements.main()
            self.assertEqual(json.loads(output.getvalue())["PRs"], 1)
        cmd[1] = "other/repo"
        with patch("sys.argv", cmd), redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
            measurements.main()
