import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

from app import app, context
from osbuddy.discovery import repository, skill_tags

SAMPLE = {
    "title": "Check an edge case",
    "user": {"login": "dev-test"},
    "repository_url": "https://api.github.com/repos/example/sample",
    "number": 19,
    "created_at": "2026-11-08T00:00:00Z",
    "updated_at": "2026-11-10T00:00:00Z",
    "state": "open",
}


class SearchTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app.build_middleware_stack())
        self.mock = AsyncMock()
        stub = patch("osbuddy.github_search.fetch_page", self.mock)
        stub.start()
        self.addCleanup(stub.stop)

    def request(self, items=None, status=200, **args):
        self.mock.return_value = httpx.Response(
            status,
            request=httpx.Request("GET", "https://example.org"),
            json={"total_count": len(items or []), "incomplete_results": False, "items": items or []},
        )
        return self.client.post("/api/github", json=args)

    def test_injection_and_bounds(self):
        for target in ["dev is:private", "https://other.invalid", "../..", "x/y/z", "@me"]:
            self.assertEqual(self.request(kind="issues", target=target).status_code, 422)
        extras: list[dict] = [dict(page=51), dict(page=0), dict(label="x"), dict(headers={})]
        for extra in extras:
            self.assertEqual(self.request(kind="prs", target="dev", **extra).status_code, 422)
        self.mock.assert_not_called()

    def test_pr_states(self):
        for state, merged, draft, expected in [
            ("closed", "2026-11-10", False, "Merged"),
            ("closed", None, False, "Closed"),
            ("open", None, True, "Draft PR"),
            ("open", None, False, "In review"),
        ]:
            item = dict(SAMPLE, state=state, pull_request={"merged_at": merged}, draft=draft)
            r = self.request([item], kind="prs", target="dev-test")
            self.assertEqual(r.json()["items"][0]["stage"], expected)
            self.assertEqual(self.mock.call_args.args[0]["q"], "is:public is:pr author:dev-test")

    def test_issue_fields(self):
        r = self.request([SAMPLE], kind="issues", target="example/sample", days=0)
        issue = r.json()["items"][0]
        self.assertEqual(issue["issue"], "https://github.com/example/sample/issues/19")
        self.assertNotIn("user", issue)
        self.assertIn("no:assignee -linked:pr", self.mock.call_args.args[0]["q"])

    def test_bad_upstream(self):
        for status in (403, 429):
            self.assertEqual(self.request(status=status, kind="prs", target="dev-test").status_code, 429)
        for record in [
            dict(SAMPLE, repository_url="https://other.invalid/org/repo"),
            dict(SAMPLE, title=[]),
            dict(SAMPLE, updated_at="bad"),
            {},
        ]:
            self.assertEqual(
                self.request([record], kind="issues", target="example/sample").status_code, 502
            )
        self.mock.side_effect = httpx.ConnectTimeout("Private failure details")
        r = self.request(kind="prs", target="dev-test")
        self.assertEqual(r.status_code, 502)
        self.assertNotIn("Private", r.text)

    def test_skills(self):
        self.assertEqual(skill_tags("javascript, Golang, C++"), ["JavaScript", "Go", "C++"])
        self.assertEqual(skill_tags("C#, Django"), ["C#", "Django"])
        self.assertIsNone(repository("https://github.com/example") or None)
        self.assertEqual(repository("https://github.com/example/sample/"), "example/sample")
        choices = context()["browser"]["choices"]
        self.assertEqual(len(choices), 165)
        self.assertTrue(any(c["name"] == "Meshery" and c["repo"] == "meshery/meshery" for c in choices))
