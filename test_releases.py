import json
import unittest
from unittest.mock import patch

from collect import compare_release, release_pr
from drafts import draft_count


class ReleaseTests(unittest.TestCase):
    def test_baselines(self):
        with patch("collect.gh") as api:
            self.assertEqual(compare_release("demo", {}, "abc")["state"], "new")
            self.assertEqual(
                compare_release("demo", {"tagName": "v1"}, "abc")["state"], "unknown"
            )
            result = compare_release("demo", {"tagCommit": {"oid": "abc"}}, "abc")
            self.assertEqual(
                (result["state"], result["ahead"], result["commits"]),
                ("identical", 0, []),
            )
            api.assert_not_called()

    def test_immutable_comparison(self):
        release = {"tagCommit": {"oid": "base"}}
        diff = dict(
            status="ahead",
            ahead_by=1,
            files=[
                dict(filename="src/example.py"),
                dict(filename="README.md"),
                dict(filename="tests/test.py", previous_filename="src/test.py"),
            ],
            commits=[dict(sha="head", commit=dict(message="Fix\nBody"))],
        )
        with patch("collect.gh", return_value=json.dumps(diff)) as api:
            result = compare_release("demo", release, "head")
            self.assertIn("base...head", api.call_args.args[1])
            self.assertEqual(result["sourceFiles"], 2)
            self.assertEqual(result["commits"], [["head", "Fix"]])
        with patch(
            "collect.gh",
            return_value=json.dumps(dict(diff, status="diverged", ahead_by=125)),
        ):
            result = compare_release("demo", release, "head")
            self.assertEqual(
                (result["state"], result["ahead"], result["commits"]),
                ("diverged", 125, []),
            )
        with patch("collect.gh", side_effect=RuntimeError):
            self.assertIsNone(compare_release("demo", release, "head")["ahead"])

    def test_release_markers(self):
        pr = dict(
            title="Update release-drafter",
            headRefName="renovate/release-drafter",
            labels=dict(nodes=[]),
        )
        self.assertFalse(release_pr(pr))
        for change in (
            dict(title="chore(main): release 2.0"),
            dict(headRefName="release/v2.0"),
            dict(labels=dict(nodes=[dict(name="release")])),
        ):
            self.assertTrue(release_pr({**pr, **change}))

    def test_draft_visibility(self):
        repo = dict(
            viewerPermission="READ",
            visibility="PUBLIC",
            releases=dict(
                nodes=[dict(isDraft=True), dict(isDraft=False)],
                pageInfo=dict(hasNextPage=False),
            ),
        )
        self.assertIsNone(draft_count(repo))
        repo["viewerPermission"] = "ADMIN"
        self.assertEqual(draft_count(repo), 1)
        repo["releases"]["pageInfo"]["hasNextPage"] = True
        self.assertIsNone(draft_count(repo))
