import json
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path

from history import generate, rollup


class HistoryTests(unittest.TestCase):
    def setUp(self):
        self.today = date(2026, 12, 24)
        self.pack = dict(
            repositoryId="R_123",
            n="demo",
            py=">=3.13",
            cov=None,
            tests=0,
            stars=0,
            dev=["pytest==9"],
            deps=["aiohttp>=3"],
            optional={"web": ["yarl"]},
            history=[["abc", "2026-02-01", "SUCCESS"]],
            prs=["omit"],
        )

    def test_retention_and_gaps(self):
        past = {(self.today - timedelta(days=i)).isoformat(): {} for i in [364, 365]}
        rows = rollup(past, self.pack, self.today)
        self.assertEqual(list(rows), ["2025-12-25", "2026-12-24"])
        last = rows["2026-12-24"]
        self.assertEqual(last["python"], ">=3.13")
        self.assertIsNone(last["coverage"])
        self.assertEqual(last["tests"], 0)
        self.assertNotIn("prs", last)
        self.assertEqual(
            last["dependencies"],
            ["dev: pytest==9", "extra/web: yarl", "runtime: aiohttp>=3"],
        )
        with self.assertRaises(ValueError):
            rollup(rows, self.pack, self.today - timedelta(days=1))

    def test_refresh_and_rename(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = dict(packs=[self.pack], updated="2026-12-25T00:15:00+01:00")
            generate(data, root, root)
            self.pack.update(n="renamed", stars=1)
            generate(data, root, root)
            data["updated"] = "2026-12-26T01:00:00Z"
            generate(data, root, root)
            rows = json.loads((root / "R_123.json").read_text())
            self.assertEqual(list(rows), ["2026-12-24", "2026-12-26"])
            self.assertEqual(rows["2026-12-24"]["stars"], 1)
            self.pack.update(repositoryId="../unsafe")
            with self.assertRaises(ValueError):
                generate(data, root, root)
