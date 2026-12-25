import json
import unittest
from datetime import datetime, timezone
from unittest.mock import Mock, patch

import drafts
from publication import artifacts, preparation, publication

NOW = datetime(2026, 1, 1, 2, tzinfo=timezone.utc)
RUN = dict(
    id=42,
    head_sha="abc",
    head_branch="v2.0.0",
    event="release",
    path=".github/workflows/release.yaml",
    created_at="2026-01-01T00:00:00Z",
    status="completed",
    conclusion="success",
)


class PublicationTests(unittest.TestCase):
    def check(self, runs=(RUN,), **changes):
        p = {
            "n": "demo",
            "release": "v2.0.0",
            "comparison": {"base": "abc"},
            "pypi": {"status": "verified", "version": "2.0.0"},
            "_files": ["sdist", "wheel"],
            "_published": RUN["created_at"],
        }
        p.update(changes)
        api = Mock(return_value=json.dumps({"workflow_runs": runs}))
        return publication(p, api, "owner", NOW)

    def test_exact_run_and_retry(self):
        for attr, value in (
            ("head_sha", "old"),
            ("head_branch", "v1"),
            ("event", "push"),
            ("path", "tests.yaml"),
        ):
            result = self.check([dict(RUN, **{attr: value})])
            self.assertEqual(result["state"], "Artifacts only")
            self.assertNotIn("run", result)
        bad = dict(RUN, id=41, conclusion="failure")
        self.assertEqual(self.check([bad])["state"], "Run failed")
        self.assertEqual(self.check([RUN, bad])["state"], "Published")

    def test_delays_and_outages(self):
        self.assertEqual(self.check(_files=None)["state"], "Unknown")
        self.assertEqual(self.check(_files=["wheel"])["state"], "Missing artifacts")
        self.assertEqual(
            self.check(_files=[], _published="2026-01-01T01:01:00Z")["state"],
            "Propagating",
        )
        self.assertEqual(
            self.check(_files=[], _published="2026-01-01T01:00:00Z")["state"],
            "Missing artifacts",
        )
        self.assertEqual(
            self.check(pypi={"status": "verified", "version": "3"})["state"],
            "Version mismatch",
        )
        self.assertEqual(self.check([dict(RUN, status="queued")])["state"], "Delayed")
        self.assertEqual(
            self.check(pypi={"status": "not_found"}, _files=None)["state"],
            "Missing artifacts",
        )

    def test_artifacts(self):
        files = [
            dict(packagetype="bdist_wheel", filename="my_pkg-2.0.0-py3-none-any.whl"),
            dict(packagetype="sdist", filename="my_pkg-2.0.0.tar.gz", yanked=True),
            dict(packagetype="sdist", filename="my_pkg-1.0.0.tar.gz"),
            dict(packagetype="sdist", filename="other-2.0.0.tar.gz"),
        ]
        result = {"releases": {"2.0.0": files}}
        self.assertEqual(artifacts(result, "my-pkg", "v2.0.0"), (["wheel"], False))
        self.assertEqual(
            artifacts({"info": {"version": "2.0", "yanked": True}}, "my-pkg", "v2.0.0"),
            (None, True),
        )
        files[0]["yanked"] = True
        self.assertEqual(artifacts(result, "my-pkg", "v2.0.0"), ([], True))
        self.assertEqual(self.check(_files=[], _yanked=True)["state"], "Yanked")
        files[0]["yanked"] = False
        files[1]["yanked"] = False
        self.assertEqual(
            artifacts(result, "my-pkg", "v2.0.0"), (["sdist", "wheel"], False)
        )

    def test_validation_expires(self):
        item = dict(commit="abc", version="2.0.0", scope="Consumer", state="Failed")
        p = dict(n="demo", release="v1", comparison=dict(head="abc", state="ahead"))
        self.assertEqual(preparation(p, {"demo": item})["state"], "Failed")
        item["state"] = "Passed"
        for head, release, state in [
            ("abc", "v1", "Passed"),
            ("abcd", "v1", "Expired"),
            ("abc", "v2", "Expired"),
        ]:
            p["comparison"]["head"] = head
            p["release"] = release
            self.assertEqual(preparation(p, {"demo": item})["state"], state)

    def test_draft_diagnostics_are_aggregate_only(self):
        repo = dict(
            viewerPermission="WRITE",
            visibility="PUBLIC",
            latestRelease={"tagName": "v2"},
            releases=dict(
                nodes=[
                    dict(isDraft=True, tagName=t)
                    for t in ("v1", "v3", "3.0", "unparseable")
                ],
                pageInfo=dict(hasNextPage=False),
            ),
        )
        self.assertEqual(
            drafts.diagnostics(repo), dict(duplicates=1, outdated=1, unknown=1)
        )
        repo["viewerPermission"] = "READ"
        self.assertIsNone(drafts.diagnostics(repo))
        with patch.dict("os.environ", {"CI": "true"}), self.assertRaises(SystemExit):
            drafts.report()
