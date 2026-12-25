"""Compare the reviewed inventory with public, owner-controlled repositories."""

import json
import re
import tomllib

from packaging.utils import canonicalize_name

QUERY = """
query($owner:String!, $endCursor:String) {
  user(login:$owner) {
    repositories(first:50, after:$endCursor, privacy:PUBLIC, ownerAffiliations:[OWNER],
                 orderBy:{field:NAME,direction:ASC}) {
      pageInfo { hasNextPage endCursor }
      totalCount
      nodes {
        id name owner { login } visibility isArchived isFork isTemplate
        project:object(expression:"HEAD:pyproject.toml"){...on Blob{text isTruncated}}
      }
    }
  }
}
"""


def distribution(row):
    blob = row["project"]
    if not blob or blob.get("isTruncated") or not blob.get("text"):
        return None
    try:
        metadata = tomllib.loads(blob["text"])
        name = metadata["project"]["name"]
        backend = metadata["build-system"]["build-backend"]
    except (ValueError, KeyError, TypeError):
        return None
    if (
        isinstance(backend, str)
        and backend
        and isinstance(name, str)
        and re.fullmatch(r"[a-zA-Z0-9]+(?:[._-]+[a-zA-Z0-9]+)*", name)
    ):
        return name
    return None


def discover(gh, owner, names, ids):
    pages = json.loads(
        gh(
            "api",
            "graphql",
            "--paginate",
            "--slurp",
            "-f",
            f"owner={owner}",
            query=QUERY,
        )
    )
    if not pages or any(page.get("errors") for page in pages):
        raise ValueError("Incomplete discovery response")
    groups = [page["data"]["user"]["repositories"] for page in pages]
    rows = {r["id"]: r for group in groups for r in group["nodes"]}
    if groups[-1]["pageInfo"]["hasNextPage"] or any(
        len(rows) != g["totalCount"] for g in groups
    ):
        raise ValueError("Incomplete repository listing")
    public = {
        key: r
        for key, r in rows.items()
        if r["visibility"] == "PUBLIC"
        and r["owner"]["login"] == owner
        and not r["isFork"]
        and not r["isTemplate"]
    }
    current = {r["name"] for r in public.values() if not r["isArchived"]}
    allowed = []
    review = []
    for name in names:
        if name not in ids:
            review.append(dict(name=name, status="Unverified"))
            continue
        row = public.get(ids[name])
        if not row and name in current:
            review.append(dict(name=name, status="Replaced", repo=name))
        elif not row:
            review.append(dict(name=name, status="Missing"))
        elif row["isArchived"]:
            review.append(dict(name=name, status="Archived", repo=row["name"]))
        elif row["name"] != name:
            review.append(dict(name=name, status="Renamed", repo=row["name"]))
        elif not distribution(row):
            review.append(dict(name=name, status="Metadata", repo=name))
        else:
            allowed.append(name)

    tracked = {ids[n] for n in names if n in ids}
    for key, row in public.items():
        name = row["name"]
        if (
            key in tracked
            or row["isArchived"]
            or not re.fullmatch("python-[a-z0-9-]+", name)
        ):
            continue
        if name in names:
            continue
        package = distribution(row)
        if package and canonicalize_name(package) == name.removeprefix("python-"):
            review.append(dict(name=name, status="Candidate", repo=name))
    return allowed, review
