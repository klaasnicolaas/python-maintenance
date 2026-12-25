import unittest

from issue_triage import classify_issue, triage


def actor(association):
    return dict(
        author={"__typename": "Bot" if association == "BOT" else "User"}
        if association
        else None,
        authorAssociation=association,
    )


def issue(*labels, author="NONE", replies=(), title="Question"):
    return dict(
        number=1,
        title=title,
        **actor(author),
        labels=dict(
            pageInfo=dict(hasNextPage=False), nodes=[{"name": tag} for tag in labels]
        ),
        comments=dict(
            pageInfo=dict(hasPreviousPage=False), nodes=[actor(r) for r in replies]
        ),
    )


class IssueTriageTests(unittest.TestCase):
    def test_only_dashboard_bots_are_excluded(self):
        dashboard = "Dependency Dashboard"
        result = triage(
            dict(
                nodes=[
                    issue(author="BOT", title=dashboard),
                    issue(title=dashboard, replies=["BOT"]),
                ],
                pageInfo=dict(hasNextPage=True),
            )
        )
        self.assertEqual(
            result,
            dict(items=[dict(num=1, title=dashboard, kind="first")], partial=True),
        )
        self.assertEqual(classify_issue(issue(author="BOT")), "review")

    def test_human_conversation(self):
        for item, expected in [
            (issue("no-stale", replies=["BOT", "NONE"]), "first"),
            (issue("bug", author="OWNER"), "bug"),
            (issue("bug", "in-progress"), "active"),
            (issue("priority-critical"), "urgent"),
            (issue("new-feature", author="OWNER"), "feature"),
            (issue("new-feature"), "first"),
            (issue("help-wanted"), "backlog"),
            (issue("incomplete", replies=["OWNER", "BOT"]), "waiting"),
            (issue("needs-info", replies=["MEMBER", "NONE", "BOT"]), "followup"),
            (issue(replies=["COLLABORATOR", "BOT"]), "answered"),
            (issue(author="OWNER", replies=["NONE"]), "followup"),
            (issue(author="OWNER"), "review"),
            (issue(author=None), "unknown"),
            (issue(replies=[None]), "unknown"),
        ]:
            with self.subTest(item=item):
                self.assertEqual(classify_issue(item), expected)

    def test_incomplete_evidence(self):
        item = issue(replies=["BOT"])
        item["comments"]["pageInfo"]["hasPreviousPage"] = True
        self.assertEqual(classify_issue(item), "unknown")
        item = issue("bug")
        item["labels"]["pageInfo"]["hasNextPage"] = True
        self.assertEqual(classify_issue(item), "unknown")
