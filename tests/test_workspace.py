import asyncio
import io
import json
import unittest
from contextlib import redirect_stderr, redirect_stdout
from datetime import UTC, datetime, timedelta
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlsplit

import httpx
from fastapi.testclient import TestClient

from app import app
from osbuddy import accounts, activity
from osbuddy.activity import summarize
from osbuddy.cycle import read
from osbuddy.storage import TABLES, validate
from scripts import measurements
from scripts.measurements import aggregate


class Workspace(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.enterContext(patch.object(accounts, "DB", Path(self.tmp.name) / "test.sqlite"))
        self.enterContext(patch.object(accounts, "credentials", return_value=("client", "test")))
        self.client = self.browser()

    def browser(self):
        return TestClient(
            app.build_middleware_stack(),
            base_url="http://127.0.0.1:8000",
            headers={"Origin": "http://127.0.0.1:8000", "X-OS-Buddy": "1"},
        )

    def sample(self):
        return dict(
            profile=self.client.get("/api/snapshot").json()["profile"],
            revision=0,
            planner=dict(version=2, **{name: [] for name in accounts.TABLES}),
        )

    def test_daily_limit_full_and_delta(self):
        self.client.post("/api/local", json={})
        payload = self.sample()
        sessions = [dict(day="2026-02-03", hours=12, work="sample", uid=str(i)) for i in range(3)]
        payload["planner"]["sessions"] = sessions
        self.assertEqual(self.client.post("/api/snapshot", json=payload).status_code, 422)
        sessions[2]["day"] = "2026-02-04"
        self.assertEqual(self.client.post("/api/snapshot", json=payload).status_code, 200)
        delta = {
            "meta": {"version": 2},
            "changes": {
                "sessions": {
                    "put": [sessions[2] | {"day": "2026-02-03"}],
                    "remove": [],
                    "order": ["0", "1", "2"],
                }
            },
        }
        result = self.client.post(
            "/api/snapshot", json=dict(revision=1, profile=payload["profile"], delta=delta)
        )
        self.assertEqual(result.status_code, 422)
        self.assertEqual(self.client.get("/api/snapshot").json()["revision"], 1)

    def test_oauth_transport_and_malformed_profiles(self):
        real_client = httpx.Client
        for status, token, profile, expected in [
            (200, "synthetic", {"id": 42, "login": "example"}, 303),
            (503, "unused", {}, 502),
            (200, "", {}, 502),
            (200, "synthetic", {"id": True, "login": "invalid"}, 502),
            (200, "synthetic", {"id": 1, "login": None}, 502),
            (200, "synthetic", {}, 502),
        ]:
            browser = self.browser()
            params = parse_qs(urlsplit(browser.post("/api/login").json()["url"]).query)
            state = params["state"][0]
            callback = "/auth/callback?code=test&state=" + state

            def serve(request, status=status, token=token, profile=profile):
                if request.method == "POST":
                    self.assertEqual(request.url.path, "/login/oauth/access_token")
                    self.assertIn("code_verifier", parse_qs(request.content.decode()))
                    return httpx.Response(status, json={"access_token": token})
                self.assertEqual(str(request.url), "https://api.github.com/user")
                return httpx.Response(200, json=profile)

            with patch(
                "osbuddy.accounts.httpx.Client",
                side_effect=lambda **kw: real_client(transport=httpx.MockTransport(serve), **kw),
            ):
                response = browser.get(callback, follow_redirects=False)
                self.assertEqual(response.status_code, expected)
                self.assertEqual(browser.get(callback).status_code, 400)
                self.assertEqual(browser.get("/api/snapshot").json()["connected"], expected == 303)

    def test_isolation_conflict_and_invalid_input(self):
        self.assertEqual(
            self.client.post("/api/local", headers={"Origin": "https://invalid.test"}).status_code, 403
        )
        self.assertEqual(self.client.post("/api/snapshot", json=self.sample()).status_code, 401)
        self.assertEqual(self.client.post("/api/local").status_code, 200)
        body = self.sample()
        self.assertEqual(self.client.post("/api/snapshot", json={}).status_code, 422)
        self.assertEqual(self.client.post("/api/snapshot", json=body).json(), {"revision": 1})
        self.assertEqual(self.client.post("/api/snapshot", json=body).status_code, 409)
        other = self.browser()
        other.post("/api/local")
        self.assertIsNone(other.get("/api/snapshot").json()["planner"])
        self.assertEqual(other.post("/api/snapshot", json=body).status_code, 409)
        self.client.post("/api/logout")
        self.assertFalse(self.client.get("/api/snapshot").json()["connected"])

    @patch("osbuddy.accounts.identity", return_value=("github:42", "example"))
    def test_account_sync_and_callback_replay(self, identity):
        for i, browser in enumerate([self.client, self.browser()]):
            url = browser.post("/api/login").json()["url"]
            params = parse_qs(urlsplit(url).query)
            self.assertIn("code_challenge", params)
            state = params["state"][0]
            callback = "/auth/callback?code=test&state=" + state
            self.assertEqual(self.browser().get(callback).status_code, 400)
            self.assertEqual(browser.get(callback, follow_redirects=False).status_code, 303)
            self.assertEqual(browser.get(callback).status_code, 400)
            record = browser.get("/api/snapshot")
            self.assertEqual(record.headers["cache-control"], "no-store")
            self.assertEqual(record.json()["revision"], i)
            if not i:
                self.assertEqual(browser.post("/api/snapshot", json=self.sample()).status_code, 200)
            else:
                self.assertEqual(record.json()["planner"]["version"], 2)
        self.assertEqual(identity.call_count, 2)

    def test_measurements(self):
        self.assertIsNone(summarize([], [])["rate"])
        pr = dict(
            state="closed",
            merged_at="2026-02-01",
            created_at="2026-01-01T00:00:00Z",
            user={"login": "author"},
        )

        def review(name, kind="User"):
            return dict(user=dict(login=name, type=kind), submitted_at="2026-01-01T04:30:00Z")

        result = summarize(
            [pr, dict(pr, state="open", merged_at=None)],
            [[review("author"), review("bot", "Bot")], [review("peer")]],
        )
        self.assertEqual((result["rate"], result["reviewed"], result["hours"]), (100, 1, 4.5))
        self.assertEqual(
            self.client.post("/api/activity", json={"kind": "issues", "target": "a/.."}).status_code, 422
        )

    def test_private_files_and_host(self):
        for path in (
            "/.os_buddy/planner.sqlite3",
            "/accounts.py",
            "/.agent/updates.json",
            "/docs/distribution.json",
        ):
            self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(
            self.client.get("/api/snapshot", headers={"host": "invalid.example"}).status_code, 400
        )
        response = self.client.get("/")
        self.assertIn("frame-ancestors 'none'", response.headers["content-security-policy"])
        self.assertEqual(response.headers["content-encoding"], "gzip")


class ActivityAndDates(unittest.TestCase):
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
            with patch("osbuddy.activity.httpx.AsyncClient.get", mock):
                a, b = await asyncio.gather(activity.activity(query), activity.activity(query))
            self.assertEqual(a, b)
            self.assertEqual(mock.await_count, 2)
            self.assertTrue(a["partial"])
            self.assertEqual(a["review_sample"], 0)

        asyncio.run(run())


class MeasurementBoundaries(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(redirect_stdout(io.StringIO()))

    def test_rolling_measurements_and_failure(self):
        with patch(
            "scripts.measurements.activity",
            return_value=dict(checked="2026-01-01", total=4, rate=1, hours=3),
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
