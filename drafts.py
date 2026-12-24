"""Optional local-only draft counts for the Releases page. Never run in CI."""

import json
import os
from datetime import datetime, timezone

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


def report():
    if os.getenv("CI") or os.getenv("GITHUB_ACTIONS"):
        raise SystemExit("Draft reports are for local use only")
    names = inventory()
    counts = {}
    for start in range(0, len(names), 5):
        group = names[start : start + 5]
        fields = """{visibility viewerPermission releases(first:100){
          pageInfo{hasNextPage} nodes{isDraft}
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
            counts[name] = draft_count(response["data"][f"r{i}"])
    print(
        json.dumps(
            dict(generated=datetime.now(timezone.utc).isoformat(), counts=counts)
        )
    )


if __name__ == "__main__":
    report()
