"""Public refresh signals. A probe can skip work only on a complete match."""

import hashlib
import json
import os
import re
import subprocess
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import URLError
from urllib.request import urlopen


def audit_time(body, gh):
    link = re.search(
        r"^\[Last audit\]\(https://github\.com/klaasnicolaas/\.github/actions/runs/([0-9]+)\)",
        body,
        re.M,
    )
    if not link:
        return ""
    try:
        run = json.loads(
            gh("api", f"repos/klaasnicolaas/.github/actions/runs/{link[1]}")
        )
        if (
            run["path"] == ".github/workflows/maintenance-audit.yaml"
            and run["event"] in ("schedule", "workflow_dispatch")
            and run["conclusion"] == "success"
        ):
            started = datetime.fromisoformat(run["run_started_at"])
            if started.tzinfo:
                return started.astimezone(timezone.utc).isoformat()
    except (RuntimeError, ValueError, TypeError, KeyError):
        pass
    return ""


def fingerprint():
    names = sorted(json.loads(Path("repository_ids.json").read_text()))
    if len(names) > 40 or not all(
        re.fullmatch("python-[a-z0-9-]+", name) for name in names
    ):
        return None
    names += ["pypackage-template", ".github"]
    fields = """{
      id visibility isArchived pushedAt
      defaultBranchRef {target {oid ... on Commit {statusCheckRollup {state}}}}
      latestRelease {id updatedAt}
      issues(first:1,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{id updatedAt}}
      pullRequests(first:1,orderBy:{field:UPDATED_AT,direction:DESC}){totalCount nodes{id updatedAt}}
    }"""
    query = (
        "{"
        + " ".join(
            f'r{i}:repository(owner:"klaasnicolaas",name:"{name}")' + fields
            for i, name in enumerate(names)
        )
        + "}"
    )
    try:
        result = json.loads(
            subprocess.check_output(
                ["gh", "api", "graphql", "-f", "query=" + query],
                stderr=subprocess.PIPE,
                timeout=25,
            )
        )
        rows = result["data"]
        if (
            result.get("errors")
            or len(rows) != len(names)
            or any(row["visibility"] != "PUBLIC" for row in rows.values())
        ):
            return None
        return hashlib.sha256(json.dumps(rows, sort_keys=True).encode()).hexdigest()
    except (subprocess.SubprocessError, OSError, ValueError, TypeError, KeyError):
        return None


def decide(previous, now, probe):
    try:
        updated = datetime.fromisoformat(previous["updated"]).astimezone(timezone.utc)
        age = (now - updated).total_seconds()
        if updated.date() != now.date() or not 0 <= age < 10 * 3600:
            return "daily or overdue"
        if (
            not previous.get("auditDate")
            or not previous.get("epicUpdated")
            or not previous.get("refreshKey")
            or previous.get("inventoryReview")
            or not previous["packs"]
            or any(
                p["cov"] is None
                or p["tests"] is None
                or p.get("pypi", {}).get("status") in (None, "unavailable")
                or "data unavailable" in p["findings"]
                for p in previous["packs"]
            )
            or "data unavailable" in previous["templateFindings"]
        ):
            return "incomplete"
        key = probe()
        if key and key == previous["refreshKey"]:
            return "unchanged"
        return "changed or unavailable"
    except (KeyError, ValueError, TypeError, AttributeError):
        return "invalid snapshot"


def scheduled():
    try:
        with urlopen(
            "https://klaasnicolaas.github.io/python-maintenance/data.json", timeout=15
        ) as response:
            previous = json.loads(response.read(5_000_000))
    except (URLError, OSError, ValueError):
        return "snapshot unavailable"
    if not isinstance(previous, dict) or previous.get("revision") != os.getenv(
        "GITHUB_SHA"
    ):
        return "new revision"
    return decide(previous, datetime.now(timezone.utc), fingerprint)


if __name__ == "__main__":
    print(scheduled())
