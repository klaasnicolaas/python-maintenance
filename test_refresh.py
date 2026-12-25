import json
import subprocess
import unittest
from datetime import datetime, timezone
from unittest.mock import Mock, patch

from refresh import audit_time, decide, fingerprint, scheduled

BODY = (
    "[Last audit](https://github.com/klaasnicolaas/.github/actions/runs/42) · Yesterday"
)
RUN = dict(
    path=".github/workflows/maintenance-audit.yaml",
    event="schedule",
    conclusion="success",
    run_started_at="2026-03-01T10:00:00Z",
)
NOW = datetime(2026, 3, 2, 11, tzinfo=timezone.utc)
DATA = dict(
    updated="2026-03-02T05:00:00Z",
    refreshKey="key",
    epicUpdated=RUN["run_started_at"],
    auditDate=RUN["run_started_at"],
    templateFindings=[],
    packs=[dict(cov=0, tests=0, findings=[], pypi=dict(status="verified"))],
)


class RefreshTests(unittest.TestCase):
    def test_epic_edits_do_not_renew_audit(self):
        gh = Mock(return_value=json.dumps(RUN))
        self.assertEqual(
            audit_time(BODY + "\nNew epic activity", gh), "2026-03-01T10:00:00+00:00"
        )
        gh.assert_called_once_with("api", "repos/klaasnicolaas/.github/actions/runs/42")
        for override in (
            dict(event="issues"),
            dict(conclusion="failure"),
            dict(path="another"),
            dict(run_started_at=None),
        ):
            self.assertEqual(
                audit_time(BODY, Mock(return_value=json.dumps(RUN | override))), ""
            )
        self.assertEqual(audit_time("missing", gh), "")
        self.assertEqual(audit_time(BODY, Mock(side_effect=RuntimeError)), "")

    def test_new_day_missed_refresh_and_partial_data_force_build_without_probe(self):
        probe = Mock()
        for change in (
            dict(updated="2026-03-02T01:00:00Z"),
            dict(updated="bad"),
            dict(updated="2026-03-02T12:00:00Z"),
            dict(auditDate=""),
            dict(packs=[dict(cov=None, tests=2)]),
            dict(refreshKey=None),
            dict(inventoryReview=[{}]),
        ):
            self.assertNotEqual(decide(DATA | change, NOW, probe), "unchanged")
        self.assertNotEqual(
            decide(
                DATA | dict(updated="2026-03-01T23:59:00Z"), NOW.replace(hour=1), probe
            ),
            "unchanged",
        )
        probe.assert_not_called()

    def test_rate_limit_partial_results_and_recovery(self):
        with patch(
            "refresh.subprocess.check_output",
            side_effect=[
                subprocess.CalledProcessError(1, "gh", stderr=b"HTTP 429"),
                b'{"errors":[{}]}',
            ],
        ) as gh:
            for _ in range(2):
                self.assertNotEqual(decide(DATA, NOW, fingerprint), "unchanged")
            self.assertEqual(gh.call_count, 2)
        self.assertNotEqual(decide(DATA, NOW, lambda: "changed"), "unchanged")
        self.assertEqual(decide(DATA, NOW, lambda: "key"), "unchanged")

    def test_unreachable_pages(self):
        with patch("refresh.urlopen", side_effect=TimeoutError):
            self.assertEqual(scheduled(), "snapshot unavailable")
