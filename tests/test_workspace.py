import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import httpx
from fastapi.testclient import TestClient

import accounts
from activity import summarize
from app import app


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
                "accounts.httpx.Client",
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

    @patch("accounts.identity", return_value=("github:42", "example"))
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
            "/dist/os-buddy-preview.zip",
        ):
            self.assertEqual(self.client.get(path).status_code, 404)
        self.assertEqual(
            self.client.get("/api/snapshot", headers={"host": "invalid.example"}).status_code, 400
        )
        response = self.client.get("/")
        self.assertIn("frame-ancestors 'none'", response.headers["content-security-policy"])
        self.assertEqual(response.headers["content-encoding"], "gzip")
