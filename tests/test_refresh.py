import unittest

from refresh import compare, roster


class RosterTests(unittest.TestCase):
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
