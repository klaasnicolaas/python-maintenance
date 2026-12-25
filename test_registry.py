import os
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
from urllib.error import HTTPError

import registry

INFO = {
    "info": {
        "name": "New_Name",
        "version": "1.0",
        "requires_python": ">=3.12",
        "classifiers": ["Programming Language :: Python :: 3.12"],
        "project_urls": {"Source": "https://github.com/user/python-old/"},
    }
}
STATS = {"package": "new-name", "data": {"last_day": 0, "last_month": 123}}


@patch.dict(os.environ, {"GITHUB_EVENT_NAME": "push"})
class RegistryTests(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.cache = Path(tmp.name)
        self.pack = {"n": "old", "name": "new.name"}

    def fetch(self, *responses):
        with patch("registry.read", side_effect=responses) as read:
            registry.enrich([self.pack], self.cache, "user")
        return read

    def test_distribution_name_and_daily_cache(self):
        read = self.fetch(INFO, STATS)
        self.assertEqual(
            read.call_args_list[0].args[0], "https://pypi.org/pypi/new-name/json"
        )
        record = self.pack["pypi"]
        self.assertEqual(record["python"], ["3.12"])
        self.assertEqual(record["downloads"]["day"], 0)
        self.assertIsNone(record["downloads"]["week"])
        self.assertEqual(self.fetch(INFO).call_count, 1)
        self.assertEqual(self.pack["pypi"], record)

    def test_wrong_repository_or_renamed_project(self):
        for field in (
            {"project_urls": {"Source": "https://github.com/user/python-other"}},
            {"name": "other"},
        ):
            self.fetch({"info": {**INFO["info"], **field}})
            self.assertEqual(self.pack["pypi"], {"status": "unverified"})
        self.fetch(HTTPError("", 404, "", {}, None))
        self.assertEqual(self.pack["pypi"]["status"], "not_found")

    def test_missing_and_invalid_statistics(self):
        for invalid in (
            TimeoutError(),
            {},
            {"package": "other", "data": {"last_day": 0}},
            {"package": "new-name", "data": {"last_day": -1}},
        ):
            self.fetch(INFO, invalid)
            self.assertEqual(self.pack["pypi"]["version"], "1.0")
            self.assertNotIn("downloads", self.pack["pypi"])

    def test_tag_withdrawal_outage_and_recovery(self):
        self.pack["release"] = "v1.0"
        wheel = {
            "packagetype": "bdist_wheel",
            "filename": "new_name-1.0-py3-none-any.whl",
            "yanked": True,
        }
        data = {**INFO, "releases": {"1.0": [wheel]}}
        self.fetch(data, STATS)
        self.assertTrue(self.pack["_yanked"])
        self.fetch(TimeoutError())
        self.assertEqual(self.pack["pypi"], {"status": "unavailable"})
        self.assertNotIn("_yanked", self.pack)
        self.assertNotIn("_files", self.pack)
        wheel["yanked"] = False
        self.fetch(data, STATS)
        self.assertFalse(self.pack["_yanked"])
        self.assertEqual(self.pack["_files"], ["wheel"])

    def test_rate_limit_stops_only_affected_source(self):
        second = self.pack.copy()
        limit = HTTPError("", 429, "", {}, None)
        with patch("registry.read", side_effect=[INFO, INFO, limit]):
            registry.enrich([self.pack, second], self.cache, "user")
        self.assertEqual(second["pypi"]["status"], "verified")
        self.assertNotIn("downloads", second["pypi"])
        with patch("registry.read", side_effect=[limit]):
            registry.enrich([self.pack, second], self.cache, "user")
        self.assertEqual(second["pypi"]["status"], "unavailable")

    def test_pull_request_skips_statistics(self):
        with patch.dict(os.environ, {"GITHUB_EVENT_NAME": "pull_request"}):
            self.assertEqual(self.fetch(INFO).call_count, 1)
