"""Optional local-only draft diagnostics for the Releases page. Never run in CI."""

import json
import os
from datetime import datetime, timezone

from packaging.version import Version

from collect import OWNER, gh, inventory


def draft_count(repo):
    if (
        not repo
        or repo["visibility"] != "PUBLIC"
        or repo["viewerPermission"] not in ("ADMIN", "MAINTAIN", "WRITE")
    ):
        return None
    releases = repo["releases"]
    if releases["pageInfo"]["hasNextPage"]:
        return None
    return sum(r["isDraft"] for r in releases["nodes"])


def diagnostics(repo):
    count = draft_count(repo)
    if not count:
        return None
    tags = [r["tagName"] for r in repo["releases"]["nodes"] if r["isDraft"]]
    versions = []
    for tag in tags:
        try:
            versions.append(Version(tag))
        except (ValueError, TypeError):
            continue
    try:
        latest = Version((repo.get("latestRelease") or {}).get("tagName") or "")
    except ValueError:
        latest = None
    return dict(
        duplicates=len(versions) - len(set(versions)),
        outdated=sum(v <= latest for v in versions) if latest else 0,
        unknown=count - len(versions) if latest else count,
    )


def report():
    if os.getenv("CI") or os.getenv("GITHUB_ACTIONS"):
        raise SystemExit("Draft reports are for local use only")
    names = inventory()
    counts = {}
    warnings = {}
    for start in range(0, len(names), 5):
        group = names[start : start + 5]
        fields = """{visibility viewerPermission latestRelease{tagName} releases(first:100){
          pageInfo{hasNextPage} nodes{isDraft tagName}
        }}"""
        query = (
            "{"
            + " ".join(
                f'r{i}:repository(owner:"{OWNER}",name:"{name}")' + fields
                for i, name in enumerate(group)
            )
            + "}"
        )
        response = json.loads(gh("api", "graphql", query=query))
        for i, name in enumerate(group):
            repo = response["data"][f"r{i}"]
            counts[name] = draft_count(repo)
            if info := diagnostics(repo):
                warnings[name] = info
    print(
        json.dumps(
            dict(
                generated=datetime.now(timezone.utc).isoformat(),
                counts=counts,
                warnings=warnings,
            )
        )
    )


if __name__ == "__main__":
    report()
