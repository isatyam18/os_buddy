import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from zipfile import ZipFile

import httpx
from fastapi.testclient import TestClient

from app import app, read_data
from program_sources import COVERAGE, CURRENT, announcements, directory, parse
from release import PUBLIC, package
from updates import refresh


class PublicData(unittest.TestCase):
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

    def test_offline_bundle(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "site.zip"
            package(path)
            with ZipFile(path) as z:
                self.assertEqual(set(z.namelist()), {"index.html", *PUBLIC})
                for name in ("LICENSE", "DATA_LICENSE.md", "ATTRIBUTIONS.md"):
                    self.assertEqual(
                        z.read(name), (Path(__file__).resolve().parents[1] / name).read_bytes()
                    )
                self.assertIsNone(z.testzip())
                page = z.read("index.html").decode()
                self.assertIn('href="ATTRIBUTIONS.md"', page)
                data = json.loads(page.split('id="planner-data">')[1].split("</script>")[0])
                self.assertFalse(data.get("emptyEdition"))
                self.assertEqual(len(data["catalog"]), len(read_data("catalog")))
                self.assertEqual(set(data["routes"]), set(read_data("routes")))
                self.assertGreater(data["coverage"], 0)
                self.assertEqual(sum(c["rank"] is not None for c in data["choices"]), data["coverage"])
                self.assertEqual(
                    sum(bool(c.get("slug")) for c in data["catalog"]),
                    len([s for s in data["snapshot"] if s.get("profile")]),
                )
