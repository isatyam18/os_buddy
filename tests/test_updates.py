import io
import json
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

from app import app, context, credits_section, read_data
from osbuddy.cycle import END, read
from osbuddy.maintenance import fetch_page, writer
from osbuddy.monitor import monitor, signals
from osbuddy.program_sources import COVERAGE, CURRENT, announcements, directory, parse
from scripts import updates
from scripts.season import packet
from scripts.updates import compare, refresh, roster


class PublicData(unittest.TestCase):
    def test_incomplete_roster_withholds_funding(self):
        row = read("historyData")["mainframe"][0]
        title = row["name"] + " SDK"
        status = "Unpaid" if row.get("funding", {}).get("status") == "Stipend" else "Stipend"
        directory_data = {"lfx": [title], "mainframe": [title], "funding": {title: status}}
        with (
            TemporaryDirectory() as tmp,
            patch.object(updates, "sources", return_value=[("gs", "https://example.org")]),
            patch.object(updates, "extra_sources", return_value=[]),
            patch.object(updates, "directory", return_value=directory_data),
            patch.object(
                updates,
                "fetch_page",
                return_value=httpx.Response(
                    200,
                    request=httpx.Request("GET", "https://example.org"),
                    json=[dict(name="Haskell", slug="haskell")],
                ),
            ),
        ):
            path = Path(tmp) / "updates.json"
            previous = {"records": dict.fromkeys("abcde", "Example")}
            path.write_text(
                json.dumps({"year": END, "programs": {"mainframe": {"last_good": previous}}})
            )
            report = refresh(END, None, path)
            group = report["programs"]["mainframe"]
            self.assertFalse(group["complete"])
            self.assertEqual(group["last_good"], previous)
            self.assertEqual(report["suggestions"], [])
            self.assertEqual(json.loads((path.parent / "suggestions.json").read_text()), [])
            accepted = refresh(END, None, path, minimum_ratio=0.1)
            self.assertEqual(accepted["suggestions"][0]["value"], status)

    def test_separate_monitor_times(self):
        with TemporaryDirectory() as tmp, patch("app.ROOT", Path(tmp)):
            folder = Path(tmp) / ".agent"
            folder.mkdir()
            (folder / "updates.json").write_text(
                json.dumps(dict(year=END, checked="2026-12-01", programs={"gs": {"complete": True}}))
            )
            (folder / "monitor.json").write_text(
                json.dumps(
                    {
                        "a": dict(
                            program="gs", kind="funding", status="unchanged", checked="2026-01-01"
                        ),
                        "b": dict(program="gs", kind="event", status="review", checked="2026-03-01"),
                    }
                )
            )
            report = TestClient(app).get("/api/updates").json()
            self.assertEqual(report["checked"], "2026-12-01")
            self.assertEqual(
                [c["checked"] for c in report["programs"]["gs"]["checks"]], ["2026-01-01", "2026-03-01"]
            )

    def test_season_labels(self):
        with patch.dict("app.CYCLE", current=2031):
            labels = context()["browser"]["schema"]["Organizations"]["verified"]
            self.assertIn("Listed for GSoC 2031", labels)
            self.assertNotIn("Listed for GSoC 2027", labels)

    def test_refresh_preserves_complete_snapshot(self):
        fail = False

        def fake(req):
            if req.url.host == "summerofcode.withgoogle.com":
                return httpx.Response(200, json=[{"slug": "haskell", "name": "Haskell.org"}])
            if req.url.host == "www.outreachy.org":
                return httpx.Response(200, text="<h2>Intern Payment Schedule</h2><h3>Debian</h3>")
            if req.url.host == "mentorship.linuxfoundation.org":
                return httpx.Response(
                    200,
                    json={
                        "total": 2,
                        "data": [
                            {"id": i, "name": "Zowe SDK", "terms": [{"startsAt": f"{year}-03-01"}]}
                            for i, year in enumerate([2025, 2026])
                        ],
                    },
                )
            if req.url.host == "api.github.com":
                return httpx.Response(
                    200, json={"items": [{"full_name": "example/project", "topics": ["hacktoberfest"]}]}
                )
            samples = {
                "lf-decentralized-trust-mentorships.github.io": "<table><tr><th>Related Project(s)</th></tr><tr><td>Fabric, Cacti</td></tr></table>",
                "djangonaut.space": "<h4>⭐ Team Carina - Django core</h4>",
                "mentorship.kde.org": "<article>2026<h2>KEcoLab</h2></article><h2>Donate</h2>",
                "blog.summerofbitcoin.org": "Participating organizations are:<ul><li>Bitcoin Design, and BDK</li></ul>",
                "www.fossunited.org": "<h3>Important Note</h3><h3>MapLibre</h3><h3>Steps to Follow</h3>",
                "fellowship.mlh.com": '<a href="/programs/open-source">Open Source</a>',
                "kubestellar.io": "<h1>Interns for Open Source</h1><h2>Timeline</h2><div><p>Rolling</p></div>",
            }
            if req.url.host in samples:
                return httpx.Response(200, text=samples[req.url.host])
            self.assertEqual(req.url.host, "raw.githubusercontent.com")
            return httpx.Response(
                200,
                text="Changed"
                if fail
                else "## Accepted Projects\n### The Update Framework (TUF)\n#### Title",
            )

        with (
            TemporaryDirectory() as directory,
            httpx.Client(transport=httpx.MockTransport(fake)) as client,
        ):
            path = Path(directory) / "report.json"
            good = refresh(2026, client, path)
            self.assertFalse(good["failed"])
            self.assertEqual(set(good["programs"]), set(read_data("routes")))
            self.assertEqual(set(COVERAGE), set(read_data("routes")))
            for key, record in {
                "lfdt": "hyperledger fabric",
                "mainframe": "zowe sdk",
                "django": "django core",
                "kde": "kecolab",
                "ifos": "kubestellar · rolling",
                "hack": "maplibre",
                "haskell": "haskell",
                "bitcoin": "bitcoin design",
                "mlh": "open source",
                "oct": "example/project",
                "lfx": "zowe sdk",
            }.items():
                self.assertIn(record, good["programs"][key]["last_good"]["records"])
            with patch("app.ROOT", Path(directory)):
                api_path = Path(directory) / ".agent"
                api_path.mkdir()
                (api_path / "updates.json").write_bytes(path.read_bytes())
                result = TestClient(app).get("/api/updates").json()["programs"]
                self.assertEqual(set(result), set(COVERAGE))
                self.assertEqual({k for k, v in result.items() if v["current"]}, CURRENT)
            self.assertNotIn("TUF", good["programs"]["cncf"]["unmatched"])
            self.assertNotIn("Debian", good["programs"]["out"]["unmatched"])
            fail = True
            broken = refresh(2026, client, path)
            self.assertEqual(len(broken["failed"]), 3)
            self.assertFalse(broken["programs"]["cncf"]["complete"])
            saved = json.loads(path.read_text(encoding="utf8"))
            self.assertEqual(
                saved["programs"]["cncf"]["last_good"], good["programs"]["cncf"]["last_good"]
            )

    def test_bad_pages_and_discovery(self):
        for key in ("mlh", "ifos", "django", "kde", "hack", "lfdt", "bitcoin", "oct"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                parse(key, httpx.Response(200, text="<title>Loading</title>"), 2026)
        url = "/blog/2027-01-22-sok-27-welcome/"
        self.assertEqual(announcements("kde", url, 2027), ["https://mentorship.kde.org" + url])
        with self.assertRaises(ValueError):
            announcements("kde", url, 2026)

    def test_partial_directory(self):
        def repeated(req):
            rows = [{"id": n, "name": "demo", "terms": []} for n in range(100)]
            return httpx.Response(200, json={"total": 200, "data": rows})

        with (
            httpx.Client(transport=httpx.MockTransport(repeated)) as client,
            self.assertRaises(ValueError),
        ):
            directory(client, 2026)

    def test_static_dashboard(self):
        root = Path(__file__).resolve().parents[1]
        credits = credits_section((root / "README.md").read_text(encoding="utf8"))
        for source in ("yashisrani", "satwiksps", "CNCF", "Outreachy", "Google"):
            self.assertIn(source, credits)
        page = (root / "index.html").read_text(encoding="utf8")
        self.assertIn('href="README.md#credits-and-acknowledgements"', page)
        data = json.loads(page.split('id="planner-data">')[1].split("</script>")[0])
        self.assertEqual(len(data["catalog"]), len(read_data("catalog")))
        self.assertEqual(set(data["routes"]), set(read_data("routes")))
        self.assertGreater(data["coverage"], 0)
        self.assertEqual(sum(c["rank"] is not None for c in data["choices"]), data["coverage"])
        self.assertEqual(
            sum(bool(c.get("slug")) for c in data["catalog"]),
            len([s for s in data["snapshot"] if s.get("profile")]),
        )


class SourceReview(unittest.TestCase):
    def test_monitor(self):
        with self.assertRaises(ValueError):
            signals("Loading", "event")
        with TemporaryDirectory() as tmp:
            with patch(
                "osbuddy.monitor.read", side_effect=lambda k: {} if k == "monitorBaseline" else read(k)
            ):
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
            (snapshot,) = Path(tmp).glob(f"seasons/*/{END}")
            original = Path(__file__).resolve().parents[1] / "data"
            self.assertEqual(
                {p.name for p in snapshot.iterdir()}, {p.name for p in original.glob("*.json")}
            )
            for p in snapshot.iterdir():
                self.assertEqual(p.read_bytes(), (original / p.name).read_bytes())
            report["programs"]["gs"]["complete"] = False
            with self.assertRaises(ValueError):
                packet(END + 1, report)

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


class UpdateFailures(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(redirect_stdout(io.StringIO()))

    def test_three_year_refresh_is_atomic(self):
        (self.root / "data").mkdir()
        (self.root / "data/historyData.json").write_text('{"gs":[]}')
        report = self.root / ".agent" / f"gsoc-{END}.json"
        with (
            patch.object(updates, "ROOT", self.root),
            patch("sys.argv", ["updates.py", "--through", str(END)]),
            patch("httpx.Client.get") as get,
        ):
            get.return_value = httpx.Response(
                200,
                request=httpx.Request("GET", "https://example.org"),
                json=[{"slug": "demo", "name": "Example"}],
            )
            updates.main()
            self.assertEqual(get.call_count, 3)
            before = report.read_bytes()
            self.assertEqual(len(json.loads(before)["new_candidates"]), 1)
            for failure in [
                httpx.ReadTimeout("timeout"),
                httpx.Response(200, request=httpx.Request("GET", "https://example.org"), json=[]),
            ]:
                get.side_effect = [get.return_value, failure]
                with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as caught:
                    updates.main()
                self.assertEqual(caught.exception.code, 1)
                self.assertEqual(report.read_bytes(), before)
        with (
            patch("sys.argv", ["updates.py", "--through", "1900"]),
            redirect_stderr(io.StringIO()),
            self.assertRaises(SystemExit),
        ):
            updates.main()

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
                patch.object(
                    updates,
                    "monitor",
                    return_value=[dict(program="gs", kind="funding", status="unverified")],
                ),
                self.assertRaises(SystemExit) as unverified,
            ):
                updates.main()
            self.assertEqual(unverified.exception.code, 1)
        with (
            patch("sys.argv", ["updates.py", "--year", "2000"]),
            redirect_stderr(io.StringIO()),
            self.assertRaises(SystemExit),
        ):
            updates.main()


class RosterComparison(unittest.TestCase):
    def test_missing_duplicate_and_unsafe(self):
        row = {"name": "Project", "slug": "project"}
        for invalid in [[], {}, [row, row], [dict(row, slug="../bad")]]:
            with self.assertRaises(ValueError):
                roster(invalid)

    def test_aliases_and_missing_year(self):
        years = {
            2024: {"old": "Old", "next": "Next"},
            2025: {"new": "New", "next": "Next"},
            2026: {"new": "New", "next": "Next", "once": "Once"},
        }
        curated = [
            {"name": "New", "refs": {"2024": ["/old"], "2025": ["/new"]}},
            {"name": "Once", "refs": {"2026": ["/once"]}},
        ]
        result = compare(years, curated)
        self.assertEqual(result["curated_matches"], 1)
        self.assertEqual(result["review"][0]["unmatched_years"], [2024, 2025])
        self.assertEqual([item["name"] for item in result["new_candidates"]], ["Next"])


class UpdateSafety(unittest.TestCase):
    def test_writer(self):
        with TemporaryDirectory() as folder:
            root = Path(folder)
            with writer(root), self.assertRaises(RuntimeError), writer(root):
                self.fail("Concurrent writer admitted")
            with writer(root):
                self.assertTrue(root.exists())

    def test_retry(self):
        codes = iter([503, 200, 429])
        with (
            httpx.Client(transport=httpx.MockTransport(lambda _: httpx.Response(next(codes)))) as client,
            patch("osbuddy.maintenance.time.sleep"),
        ):
            self.assertEqual(fetch_page(client, "https://example.org").status_code, 200)
            self.assertEqual(fetch_page(client, "https://example.org").status_code, 429)
