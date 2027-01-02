"""Run with python -m unittest discover -s tests."""

import unittest

from fastapi.testclient import TestClient

import app
from osbuddy.ranking import WEIGHTS, rank_program, shared_paid


class PlannerTests(unittest.TestCase):
    data: dict

    @classmethod
    def setUpClass(cls):
        cls.data = app.context()

    def test_snapshot(self):
        self.assertEqual(sum(WEIGHTS.values()), 100)
        total = scored = 0
        listings = app.read_data("listings")
        for key, rows in self.data["history"].items():
            ranked = self.data["rankings"][key]
            self.assertEqual(len(rows), len({row["name"] for row in rows}))
            for row, result in zip(rows, ranked, strict=True):
                total += 1
                for year in ("2024", "2025", "2026"):
                    self.assertTrue(row["refs"][year])
                if key in listings:
                    self.assertEqual(len(listings[key][row["name"]]), len(row["refs"]["2026"]))
                if result["confidence"] == "Limited":
                    self.assertIsNone(result["total"])
                    self.assertIsNone(result["rank"])
                    continue
                self.assertTrue(0 <= result["total"] <= 100)
                higher = sum(
                    other["total"] is not None and other["total"] > result["total"] for other in ranked
                )
                self.assertEqual(result["rank"], higher + 1)
                scored += 1
        self.assertEqual((total, scored), (165, 87))

    def test_program_isolation(self):
        rows = self.data["history"]["out"]
        ranked = rank_program(
            "out", rows, {}, app.read_data("projectSamples"), app.read_data("listings")
        )
        self.assertEqual(ranked, self.data["rankings"]["out"])
        git = next(row for row in ranked if rows[row["index"]]["name"] == "Git")
        self.assertIsNone(git["factors"]["competition"])

    def test_ties_missing_and_zero(self):
        rows = [{"name": name, "refs": {"2026": ["term"]}} for name in "ABCD"]
        sample = {"PRs": 30, "merged30d": 10, "reviews7d": 7}
        samples = {"A": sample, "B": sample, "C": dict(sample, merged30d=0)}
        results = rank_program("cncf", rows, {}, samples, {"cncf": {k: [1] for k in "ABC"}})
        self.assertEqual([r["rank"] for r in results], [1, 1, 3, None])
        self.assertIsNone(results[3]["factors"]["merge"])
        self.assertLess(results[2]["factors"]["merge"], 50)

    def test_paid_routes(self):
        self.assertEqual(
            [name for name, _ in self.data["shared"]], ["Debian", "Git", "GNOME Foundation"]
        )
        item = {"name": "example"}
        self.assertEqual(shared_paid({"gs": [item, item], "cncf": [item], "kde": [item]}), [])
        self.assertEqual(
            len(shared_paid({"gs": [item], "out": [{"name": "other", "match": "example"}]})), 1
        )

    def test_link_validation(self):
        bad = {
            "name": "Test",
            "url": "javascript:alert(1)",
            "refs": {year: ["https://example.org"] for year in ("2024", "2025", "2026")},
        }
        with self.assertRaises(ValueError):
            app.check_history({"gs": [bad]}, {"gs": []})

    def test_local_app_and_static_site(self):
        with TestClient(app.app) as client:
            self.assertEqual(client.get("/health").json(), {"ok": True})
            page = client.get("/")
            self.assertEqual(page.status_code, 200)
            self.assertEqual(page.text, (app.ROOT / "index.html").read_text(encoding="utf8"))
            credits = client.get("/README.md")
            self.assertEqual(credits.status_code, 200)
            self.assertTrue(credits.text.startswith("## Credits and acknowledgements"))
            self.assertIn("Outreachy", credits.text)
            self.assertNotIn("## Run the Python app", credits.text)
            self.assertTrue(credits.headers["content-type"].startswith("text/plain"))
            for url in ("/js/dashboard.js", "/css/base.css", "/docs/ranking-methodology.md"):
                self.assertEqual(client.get(url).status_code, 200)
            for url in ("/.agent/memory.md", "/.git/config", "/app.py", "/data/catalog.json"):
                self.assertEqual(client.get(url).status_code, 404)
