import json
import sqlite3
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from cryptography.fernet import Fernet
from fastapi.testclient import TestClient

import accounts
import storage
from app import app, cached_page, context, read_data, render_page
from cycle import END
from ranking import WEIGHTS
from review import execute


def planner():
    return {
        **{k: [] for k in storage.TABLES},
        "version": 2,
        "Contacts": [{"title": "synthetic private note"}],
    }


class PlannerPreferences(unittest.TestCase):
    def test_legacy_ids_respect_existing_rows(self):
        for index in (0, 1):
            snapshot = planner()
            uid = f"Contacts-{index}"
            snapshot["Contacts"].insert(1 - index, {"title": "existing", "uid": uid})
            storage.validate(snapshot)
            self.assertEqual(snapshot["Contacts"][1 - index]["uid"], uid)
            self.assertNotEqual(snapshot["Contacts"][index]["uid"], uid)
            snapshot["Contacts"][index]["uid"] = uid
            with self.assertRaises(ValueError):
                storage.validate(snapshot)

    def test_workspace_validation(self):
        setup = {
            "level": "New contributor",
            "objective": "First merged PR",
            "wait": 7,
            "celebrate": True,
            "hidden": ["resume"],
        }
        settings = {
            "setup": setup,
            "workView": {"filter": "In progress", "attention": True, "boardMode": "Board"},
            "keepComparison": True,
            "compareIds": ["gs/Example", "cncf/Example"],
        }
        storage.validate({**planner(), **settings})
        cases: list[dict[str, object]] = [
            {"setup": {**setup, "wait": True}},
            {"workView": {"attention": "true"}},
            {"keepComparison": "yes"},
            {"compareIds": ["a"] * 6},
        ]
        for invalid in cases:
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                storage.validate({**planner(), **settings, **invalid})


class Reliability(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.db = self.root / "fixture.sqlite"
        self.enterContext(patch.object(accounts, "DB", self.db))
        self.enterContext(patch.object(storage, "cipher", return_value=Fernet(Fernet.generate_key())))
        self.client = TestClient(
            app.build_middleware_stack(), headers={"Origin": "http://testserver", "X-OS-Buddy": "1"}
        )

    def test_migrate_restore_erase(self):
        with sqlite3.connect(self.db) as db:
            db.execute("CREATE TABLE snapshots(owner TEXT PRIMARY KEY,rev INTEGER,body TEXT)")
            db.execute("INSERT INTO snapshots VALUES(?,?,?)", ("github:42", 4, json.dumps(planner())))
        db.close()
        with accounts.database() as db:
            self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 2)
            self.assertEqual(storage.load(db, "github:42")[0], 4)
            self.assertEqual(
                storage.load(db, "github:42")[1]["Contacts"][0]["title"], "synthetic private note"
            )
            self.assertNotIn("private note", db.execute("SELECT body FROM records").fetchone()[0])
        self.client.post("/api/local")

        def save(rev, title):
            d = planner()
            d["Contacts"][0]["title"] = title
            return self.client.post("/api/snapshot", json=dict(profile=profile, revision=rev, planner=d))

        profile = self.client.get("/api/snapshot").json()["profile"]
        self.assertEqual(save(0, "first").status_code, 200)
        self.assertEqual(save(1, "second").status_code, 200)
        ref = dict(profile=profile, revision=2)
        self.assertEqual(
            self.client.post("/api/previous", json=ref).json()["planner"]["Contacts"][0]["title"],
            "first",
        )
        self.assertEqual(self.client.post("/api/erase", json=dict(ref, revision=1)).status_code, 409)
        self.assertEqual(self.client.post("/api/erase", json=ref).status_code, 200)
        self.assertFalse(self.client.get("/api/snapshot").json()["connected"])
        with accounts.database() as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM recovery").fetchone()[0], 0)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM records").fetchone()[0], 1)

    def test_revision_delta_atomicity_retention_and_erase(self):
        self.client.post("/api/local")
        profile = self.client.get("/api/snapshot").json()["profile"]
        payload = {"revision": 0, "profile": profile, "planner": planner()}
        self.assertEqual(self.client.post("/api/snapshot", json=payload).status_code, 200)
        for revision in range(1, 7):
            row = {"title": str(revision), "uid": "Contacts-0"}
            delta = {
                "meta": {"version": 2},
                "changes": {"Contacts": {"put": [row], "remove": [], "order": [row["uid"]]}},
            }
            patch_data = {"profile": profile, "revision": revision, "delta": delta}
            self.assertEqual(self.client.post("/api/snapshot", json=patch_data).status_code, 200)
            self.assertEqual(self.client.post("/api/snapshot", json=patch_data).status_code, 409)
        ref = {"profile": profile, "revision": 7}
        delta = {"meta": {"version": 2}, "changes": {"Contacts": {"put": [], "remove": [], "order": []}}}
        self.assertEqual(
            self.client.post("/api/snapshot", json={**ref, "delta": delta}).status_code, 422
        )
        state = self.client.get("/api/snapshot").json()
        self.assertEqual(state["revisions"], [6, 5, 4, 3])
        self.assertEqual(state["planner"]["Contacts"][0]["title"], "6")
        old = self.client.post("/api/previous", json={**ref, "restore": 3}).json()
        self.assertEqual(old["planner"]["Contacts"][0]["title"], "2")
        self.assertEqual(self.client.post("/api/erase", json=ref).status_code, 200)
        with accounts.database() as db:
            self.assertEqual(db.execute("SELECT count(*) FROM revision_history").fetchone()[0], 0)

    def test_validation(self):
        patch_data: dict
        for patch_data in (
            {"goal": 999},
            {"lead": "yesterday"},
            {"sessions": [{}]},
            {"corrections": [{}]},
            {"Contacts": [{"uid": "same", "title": "a"}, {"uid": "same", "title": "b"}]},
        ):
            self.assertEqual(
                self.client.post(
                    "/api/snapshot", json={"revision": 0, "planner": dict(planner(), **patch_data)}
                ).status_code,
                422,
            )

    def test_limits(self):
        self.assertEqual(self.client.post("/api/github", content=b"x" * 9000).status_code, 413)
        for _ in range(4):
            self.assertEqual(self.client.post("/api/activity", json={}).status_code, 422)
        self.assertEqual(self.client.post("/api/activity", json={}).status_code, 429)

    def test_review_round_trip(self):
        folder = self.root / "data"
        folder.mkdir()
        path = folder / "reviewed.json"
        previous = read_data("reviewed")
        path.write_text(json.dumps(previous), encoding="utf8")
        item = dict(
            kind="capacity",
            program="out",
            name="Git",
            year=END,
            value=20,
            checked="2026-12-27",
            source="https://example.org/list",
        )
        with self.assertRaises(ValueError):
            execute("preview", [dict(item, source="file:///test")], path, self.root / "history")
        execute("preview", [item], path, self.root / "history")
        self.assertFalse((self.root / "index.html").exists())
        execute("apply", [item], path, self.root / "history")
        result = context(json.loads(path.read_text(encoding="utf8")))
        pos = next(i for i, row in enumerate(result["history"]["out"]) if row["name"] == "Git")
        self.assertEqual(result["rankings"]["out"][pos]["metrics"]["volume"], 20)
        execute("rollback", previous, path, self.root / "history")
        self.assertEqual(json.loads(path.read_text(encoding="utf8")), previous)
        self.assertEqual(len(list((self.root / "history").glob("*.json"))), 2)

    def test_current_funding_override(self):
        reviewed = read_data("reviewed")
        trial = context(
            reviewed
            + [
                dict(
                    kind="funding",
                    program="gs",
                    name="Debian",
                    year=END,
                    value="Unpaid",
                    checked="2026-12-27",
                    source="https://example.org/list",
                )
            ]
        )
        self.assertNotIn("Debian", dict(trial["shared"]))
        self.assertEqual(
            next(
                c["funded"]
                for c in trial["browser"]["choices"]
                if c["id"] == "gs" and c["name"] == "Debian"
            ),
            0,
        )

    def test_activity_window(self):
        from datetime import UTC, datetime
        from unittest.mock import AsyncMock

        import httpx

        from activity import cache

        cache.clear()

        def reply(rows):
            return httpx.Response(200, json=rows, request=httpx.Request("GET", "https://example.org"))

        now = datetime.now(UTC).isoformat()
        row = {
            "number": 1,
            "user": {"type": "User", "login": "example"},
            "created_at": now,
            "state": "closed",
            "merged_at": now,
            "author_association": "FIRST_TIMER",
        }
        pages = AsyncMock(
            side_effect=[
                reply([row, dict(row, created_at="2001-01-01T00:00:00Z")]),
                reply(
                    [
                        dict(
                            user={"type": "User", "login": "peer"},
                            submitted_at=now,
                            state="CHANGES_REQUESTED",
                            author_association="MEMBER",
                        )
                    ]
                ),
            ]
        )
        with patch("activity.httpx.AsyncClient.get", pages):
            for _ in range(2):
                result = self.client.post(
                    "/api/activity", json={"target": "demo/project", "days": 180}
                ).json()
                self.assertEqual(
                    [result[k] for k in ("team", "first", "total", "changes")], [1, 1, 1, 1]
                )
            self.assertEqual(pages.await_count, 2)
        cache.clear()

    def test_funding_and_cache(self):
        self.assertEqual(WEIGHTS["funding"], 0)
        state = context()
        self.assertEqual(state["rankings"]["mainframe"][0]["factors"]["funding"], 0)
        for group in state["rankings"].values():
            for row in group:
                if row["known"] < 4:
                    self.assertEqual(row["confidence"], "Limited")
        render_page()
        hits = cached_page.cache_info().hits
        render_page()
        self.assertGreater(cached_page.cache_info().hits, hits)
