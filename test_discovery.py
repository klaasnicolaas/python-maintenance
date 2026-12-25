import json
import unittest
from unittest.mock import Mock

from discovery import discover

OWNER = "example"
PROJECT = '[project]\nname="alpha"\n[build-system]\nbuild-backend="uv_build"'


def repo(key="1", name="python-alpha", **kwargs):
    row = dict(
        id=key,
        name=name,
        owner=dict(login=OWNER),
        visibility="PUBLIC",
        isArchived=False,
        isTemplate=False,
        isFork=False,
        project=dict(text=PROJECT),
    )
    return row | kwargs


def scan(*rows, names=(), ids=None, more=False):
    pages = [
        dict(
            data=dict(
                user=dict(
                    repositories=dict(
                        totalCount=len(rows),
                        nodes=[row],
                        pageInfo=dict(hasNextPage=more or i < len(rows) - 1),
                    )
                )
            )
        )
        for i, row in enumerate(rows)
    ]
    return discover(Mock(return_value=json.dumps(pages)), OWNER, names, ids or {})


class DiscoveryTests(unittest.TestCase):
    def test_candidate_requires_both_reviews(self):
        names = ["python-alpha"]
        self.assertEqual(
            scan(repo()), ([], [dict(name=names[0], repo=names[0], status="Candidate")])
        )
        self.assertEqual(scan(repo(), names=names)[1][0]["status"], "Unverified")
        self.assertEqual(scan(repo(), names=names, ids={names[0]: "1"}), (names, []))

    def test_identity_across_pages(self):
        names = ["python-old", "python-gone", "python-other", "python-alpha"]
        ids = dict(zip(names, ["1", "2", "3", "4"]))
        active, review = scan(
            repo("1", "python-new"),
            repo("3", "python-other", isArchived=True),
            repo("5"),
            names=names,
            ids=ids,
        )
        self.assertEqual(active, [])
        self.assertEqual(
            [r["status"] for r in review],
            ["Renamed", "Missing", "Archived", "Replaced"],
        )
        self.assertEqual(review[0]["repo"], "python-new")

    def test_private_or_transferred_rename_never_exposed(self):
        for props in [
            dict(visibility="PRIVATE"),
            dict(owner=dict(login="other")),
            dict(isFork=True),
        ]:
            self.assertEqual(
                scan(
                    repo(name="python-secret", **props),
                    names=["python-old"],
                    ids={"python-old": "1"},
                ),
                ([], [dict(name="python-old", status="Missing")]),
            )

    def test_exclusions(self):
        for props in [
            dict(isTemplate=True),
            dict(isFork=True),
            dict(isArchived=True),
            dict(visibility="PRIVATE"),
            dict(name="app"),
            dict(name="python-dashboard"),
            dict(project=None),
            dict(project=dict(text="invalid")),
            dict(project=dict(text=PROJECT, isTruncated=True)),
            dict(project=dict(text='[project]\nname="alpha"')),
        ]:
            self.assertEqual(scan(repo(**props)), ([], []))

    def test_incomplete_listing_fails_closed(self):
        with self.assertRaises(ValueError):
            scan(repo(), more=True)
