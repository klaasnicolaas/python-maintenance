import json
import unittest
from unittest.mock import Mock, patch

import downstream as ds


class DownstreamTests(unittest.TestCase):
    def test_requirements_and_resolution(self):
        for spec, version, state in [
            (">=1,<2", "1.9", "Unsupported"),
            (">=1,<3", "1.9", "Outdated"),
            ("==2.0", "2", "Adopted"),
            (">=2", "1", "Unknown"),
            ("==1", "2", "Unknown"),
            (">=1", "3", "Unknown"),
        ]:
            with self.subTest(spec=spec, version=version):
                files = {
                    ds.PROJECT: f'[project]\n[dependency-groups]\ncities=["my_pkg{spec}"]',
                    ds.LOCK: f'[[package]]\nname="my-pkg"\nversion="{version}"',
                }
                self.assertEqual(ds.compare("my-pkg", "2", files)["state"], state)

    def test_manifests(self):
        manifest = '{"requirements":["demo==2"]}'
        for source, state in [
            (manifest, "Adopted"),
            ("", "Unknown"),
            ('{"requirements":["demo==1"]}', "Unknown"),
        ]:
            self.assertEqual(
                ds.compare("demo", "2", {"a": manifest, "b": source})["state"], state
            )
        self.assertEqual(
            ds.compare("demo", "2", {"a": '{"requirements":["demo>=1"]}'})["state"],
            "Unknown",
        )

    def test_truncated_blob(self):
        repo = "owner/demo"
        data = {
            "nameWithOwner": repo,
            "isPrivate": False,
            "f0": {"text": "a", "byteSize": 3, "oid": "abc"},
        }
        gh = Mock(side_effect=[json.dumps({"data": {"repository": data}}), "abc"])
        self.assertEqual(ds.read_files(gh, repo, {"demo": [ds.LOCK]}), {ds.LOCK: "abc"})
        self.assertIn("repos/owner/demo/git/blobs/abc", gh.call_args.args)

    def test_only_match_relevant_lines(self):
        self.assertTrue(
            ds.changes_dependency(
                "demo", ds.LOCK, ' name = "demo"\n-version = "1"\n+version = "2"'
            )
        )
        self.assertTrue(
            ds.changes_dependency("demo", ds.PROJECT, '+dependencies = ["demo==2"]')
        )
        self.assertFalse(
            ds.changes_dependency("demo", ds.PROJECT, '-"demo==1"\n+"demo-tools==2"')
        )

    def test_review_and_checks(self):
        pr = {
            "number": 1,
            "isDraft": False,
            "reviewDecision": "REVIEW_REQUIRED",
            "commits": {
                "nodes": [{"commit": {"statusCheckRollup": {"state": "FAILURE"}}}]
            },
        }
        self.assertEqual(
            ds.pull_status(pr),
            {"num": 1, "status": ["Failed checks", "Review required"]},
        )

    @patch.dict(ds.CONSUMERS, {"owner/repo": {"demo": ["manifest.json"]}}, clear=True)
    def test_unavailable_evidence(self):
        for text in [None, "{", "invalid"]:
            packs = [{"name": "demo", "pypi": {"status": "verified", "version": "2"}}]
            with patch.object(ds, "read_files", return_value={"manifest.json": text}):
                ds.monitor(packs, Mock())
            self.assertEqual(packs[0]["consumers"][0]["state"], "Unknown")
