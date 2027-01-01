"""Regression tests for offline releases and writer safety."""

import json
import random
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from zipfile import ZipFile

import httpx

from osbuddy.maintenance import fetch_page, writer
from osbuddy.snapshots import apply_delta
from release import package


class Maintenance(unittest.TestCase):
    def test_deterministic_blank(self):
        with TemporaryDirectory() as folder:
            dest = Path(folder) / "local.zip"
            package(dest, blank=True)
            initial = dest.read_bytes()
            package(dest, blank=True)
            self.assertEqual(initial, dest.read_bytes())
            with ZipFile(dest) as z:
                page = z.read("index.html").decode()
                data = json.loads(page.split('id="planner-data">')[1].split("</script>")[0])
                self.assertTrue(data["emptyEdition"])
                for name in [
                    "snapshot",
                    "choices",
                    "historyData",
                    "catalog",
                    "programEvents",
                    "fundingEvidence",
                    "programs",
                    "plan",
                ]:
                    self.assertFalse(data[name])
                self.assertNotIn("docs/sources.md", z.namelist())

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

    def test_generated_deltas(self):
        rng = random.Random(1701)
        for _ in range(100):
            original = [dict(uid=str(i), title=str(i)) for i in range(rng.randrange(20))]
            keep = rng.sample(original, rng.randrange(len(original) + 1))
            added = [dict(uid="added", title="example")]
            expected = keep + added
            rng.shuffle(expected)
            ops = {
                "order": [r["uid"] for r in expected],
                "put": added,
                "remove": [r["uid"] for r in original if r not in keep],
            }
            result = apply_delta(
                {"Contacts": original}, {"meta": {}, "changes": {"Contacts": ops}}, ["Contacts"]
            )
            self.assertEqual(result["Contacts"], expected)
