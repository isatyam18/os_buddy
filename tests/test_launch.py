import asyncio
import unittest
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch

import httpx

import activity
from app import context
from cycle import END, read
from measurements import aggregate
from monitor import monitor, signals
from season import packet
from storage import TABLES, validate


class Launch(unittest.TestCase):
    def test_dates(self):
        for row in read("events"):
            self.assertTrue(row["source"].startswith("https://"))
            self.assertTrue(row["checked"])
        for day in ["2027-02-30", "2027-1-01", "20270210"]:
            with self.assertRaises(ValueError):
                validate(
                    {
                        **{k: [] for k in TABLES},
                        "version": 2,
                        "sessions": [dict(day=day, hours=1, work="x")],
                    }
                )

    def test_cohort(self):
        start = datetime(2026, 1, 1, tzinfo=UTC)
        end = start + timedelta(days=90)
        row = dict(
            repo="example/demo",
            number=1,
            created_at=start.isoformat(),
            first_peer_review=(start + timedelta(days=7)).isoformat(),
            merged_at=None,
            bot=False,
        )
        self.assertEqual(
            aggregate([row], start, end, end + timedelta(days=30)), dict(PRs=1, reviews7d=1, merged30d=0)
        )
        with self.assertRaises(ValueError):
            aggregate([row], start, end, end)
        with self.assertRaises(ValueError):
            aggregate([row, row], start, end, end + timedelta(days=31))

    def test_activity_review(self):
        change = dict(
            kind="activity",
            program="gs",
            name="Debian",
            year=END,
            checked="2026-06-01",
            source="https://example.org/data",
            value=dict(
                PRs=32,
                reviews7d=12,
                merged30d=9,
                start="2026-01-01",
                end="2026-04-01",
                sampleRepo="https://github.com/example/demo",
            ),
        )
        result = context([change])
        idx = next(i for i, r in enumerate(result["history"]["gs"]) if r["name"] == "Debian")
        self.assertEqual(result["rankings"]["gs"][idx]["metrics"]["count"], 32)

    def test_monitor(self):
        with self.assertRaises(ValueError):
            signals("Loading", "event")
        with TemporaryDirectory() as tmp:
            with patch("monitor.read", side_effect=lambda k: {} if k == "monitorBaseline" else read(k)):
                self.check_changes(tmp)

    def check_changes(self, tmp):
        for i, status in enumerate(["baseline", "review", "unverified"]):
            with httpx.Client(
                transport=httpx.MockTransport(
                    lambda req, i=i: httpx.Response(
                        200 if i < 2 else 503,
                        text=f"Applications open 2027-02-0{i + 1}. Paid stipend {i}",
                    )
                )
            ) as client:
                result = monitor(client, Path(tmp))
            self.assertEqual({r["status"] for r in result}, {status})
            self.assertTrue(all(r["digest"] for r in result))

    def test_funding_sources(self):
        checks = read("fundingChecks")
        routes = read("routes")
        baseline = read("monitorBaseline")
        self.assertEqual(set(routes), set(checks))
        for key, proof in checks.items():
            self.assertTrue(baseline[key + "|funding|" + proof["source"]]["digest"])
        for key, status in {
            "mlh": "Varies by listing",
            "lfdt": "Varies by listing",
            "hack": "Prize only",
            "haskell": "Through GSoC",
            "kde": "No stipend advertised",
            "oct": "No stipend advertised",
            "django": "No stipend advertised",
        }.items():
            category, _, url = read("funding")[routes[key][1]]
            self.assertEqual(category, status)
            self.assertEqual(url, checks[key]["source"])
            self.assertTrue(checks[key]["review"])
        for key, terms in {
            "hack": "Prizes",
            "kde": "Certificates",
            "django": "group mentoring program",
            "haskell": "Google Summer of Code",
            "oct": "rewards",
        }.items():
            self.assertNotEqual(
                signals(terms, "funding", key), signals(terms + " stipend", "funding", key)
            )
            with self.assertRaises(ValueError):
                signals("Loading", "funding", key)

    def test_release_gate(self):
        from release import PUBLIC, SOURCES, require_review, review_digest

        with TemporaryDirectory() as folder:
            root = Path(folder)
            (root / "index.html").write_text("changed", encoding="utf8")
            with self.assertRaises(ValueError):
                require_review(root, {"digest": None, "decisions": {}})
            for name in PUBLIC:
                (root / name).parent.mkdir(exist_ok=True, parents=True)
                (root / name).write_text("fixture", encoding="utf8")
            decision = {
                "digest": review_digest(root),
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
            require_review(root, decision)
            (root / "index.html").write_text("new edition", encoding="utf8")
            with self.assertRaises(ValueError):
                require_review(root, decision)

    def test_season(self):
        report: dict = dict(
            year=END + 1,
            programs={
                k: dict(complete=True, sources={"https://example.org/year": {"x": "Debian"}})
                for k in read("historyData")
            },
        )
        with TemporaryDirectory() as tmp:
            packet(END + 1, report, False, Path(tmp))
            self.assertFalse(list(Path(tmp).iterdir()))
            packet(END + 1, report, True, Path(tmp))
            self.assertEqual(len(list(Path(tmp).rglob("*.zip"))), 1)
            report["programs"]["gs"]["complete"] = False
            with self.assertRaises(ValueError):
                packet(END + 1, report)

    def test_coalesce_and_partial(self):
        async def run():
            query = activity.Activity(target="demo/partial")
            req = httpx.Request("GET", "https://example.org")
            item = dict(
                number=1,
                state="open",
                merged_at=None,
                user=dict(login="dev", type="User"),
                created_at=datetime.now(UTC).isoformat(),
            )
            mock = AsyncMock(
                side_effect=[
                    httpx.Response(200, request=req, json=[item]),
                    httpx.Response(429, request=req),
                ]
            )
            with patch("activity.httpx.AsyncClient.get", mock):
                a, b = await asyncio.gather(activity.activity(query), activity.activity(query))
            self.assertEqual(a, b)
            self.assertEqual(mock.await_count, 2)
            self.assertTrue(a["partial"])
            self.assertEqual(a["review_sample"], 0)

        asyncio.run(run())
