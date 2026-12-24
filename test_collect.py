import unittest
from unittest.mock import patch
import collect


class CollectorTests(unittest.TestCase):
    def test_primary_run_only(self):
        log = "Total coverage: 98.35%\n42 passed\nTotal coverage: 92%\n30 passed"
        self.assertEqual(collect.parse_log(log), (98.35, 42))
        for partial in ("", "42 passed", "Total coverage: 101%\n42 passed"):
            self.assertEqual(collect.parse_log(partial), (None, None))

    def test_private_package_stops_build(self):
        with patch(
            "collect.gh", return_value='{"data":{"r0":{"visibility":"PRIVATE"}}}'
        ):
            with self.assertRaises(ValueError):
                list(collect.repositories(["python-example"]))

    def test_inventory(self):
        for invalid in ("", "python-a\npython-a", "other", "python-../x"):
            with patch("collect.public_file", return_value=invalid):
                with self.assertRaises(ValueError):
                    collect.inventory()

    def test_epic_sources(self):
        epic = dict(
            user=dict(login=collect.OWNER),
            state="open",
            number=50,
            updated_at="2026-01-01",
            closed_at=None,
            title="Example",
            body="<!-- maintenance:test:epic:klaasnicolaas/.github -->\n"
            "https://github.com/klaasnicolaas/python-a/pull/42\n"
            "https://github.com/klaasnicolaas/private/pull/2",
        )
        pages = [
            [dict(epic, body="other"), dict(epic, user=dict(login="other"))],
            [epic, dict(epic, state="closed", state_reason="not_planned")],
        ]
        result = collect.activity(pages, ["python-a"])
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["links"], [("python-a", 42)])

    def test_pull_evidence(self):
        pull = dict(
            number=7,
            headRefOid="abc",
            reviewThreads=dict(
                nodes=[dict(isResolved=False)], pageInfo=dict(hasNextPage=False)
            ),
            commits=dict(nodes=[]),
            isDraft=False,
            mergeStateStatus="BLOCKED",
            reviewDecision="CHANGES_REQUESTED",
        )
        run = dict(
            head_sha="abc",
            event="pull_request",
            pull_requests=[],
            name="Testing",
            id=4,
            conclusion="failure",
        )
        import json

        runs = [
            run,
            dict(run, head_sha="old"),
            dict(run, event="push"),
            dict(run, pull_requests=[dict(number=9)]),
            dict(run, id=5, conclusion="action_required"),
        ]
        with patch(
            "collect.gh",
            return_value=json.dumps(dict(total_count=101, workflow_runs=runs)),
        ):
            result = collect.signals("python-a", pull)
        self.assertEqual(result["failed"], [dict(name="Testing", id=4)])
        self.assertEqual(result["required"], [dict(name="Testing", id=5)])
        self.assertEqual(result["unresolved"], 1)
        self.assertTrue(result["incomplete"])
        with patch("collect.gh", side_effect=RuntimeError):
            result = collect.signals("python-a", pull)
        self.assertTrue(result["incomplete"])
        self.assertIsNone(result["checks"])
        self.assertFalse(result["failed"])

    def test_expired_fork_approval(self):
        import json

        pull = dict(
            number=7,
            headRefOid="abc",
            reviewThreads=dict(nodes=[], pageInfo=dict(hasNextPage=False)),
            commits=dict(nodes=[]),
            isDraft=False,
            mergeStateStatus="BLOCKED",
            reviewDecision=None,
        )
        run = dict(
            head_sha="abc",
            event="pull_request",
            pull_requests=[],
            name="Testing",
            id=4,
            conclusion="failure",
            run_attempt=1,
            created_at="2026-11-18T16:01:55Z",
            updated_at="2026-12-18T16:01:55Z",
            head_repository={"full_name": "fork/python-a"},
        )
        runs = [
            run,
            dict(run, id=5, updated_at="2026-12-18T16:01:54Z"),
            dict(run, id=6, head_repository={"full_name": "klaasnicolaas/python-a"}),
            dict(run, id=7, run_attempt=2),
            dict(run, id=8, conclusion="action_required"),
            dict(run, id=9, conclusion="timed_out"),
            dict(run, id=10),
            dict(run, id=11),
        ]
        with patch(
            "collect.gh",
            side_effect=[
                json.dumps(dict(total_count=len(runs), workflow_runs=runs)),
                '{"total_count":0}',
                '{"total_count":1}',
                RuntimeError(),
            ],
        ):
            result = collect.signals("python-a", pull)
        self.assertEqual([r["id"] for r in result["expired"]], [4])
        self.assertEqual([r["id"] for r in result["required"]], [8])
        self.assertEqual([r["id"] for r in result["failed"]], [5, 6, 7, 9, 10, 11])
        self.assertTrue(result["incomplete"])
