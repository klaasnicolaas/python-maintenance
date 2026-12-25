"""Public PyPI metadata and daily PyPI Stats reports for the reviewed inventory."""

import json
import os
import re
import time
from datetime import datetime, timezone
from http.client import HTTPException
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from publication import artifacts

PYPI = "https://pypi.org/pypi/{}/json"
STATS = "https://pypistats.org/api/packages/{}/recent"


def normalise(name):
    if not isinstance(name, str) or not re.fullmatch(
        r"[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?", name
    ):
        return None
    return re.sub(r"[-_.]+", "-", name).lower()


def read(url):
    request = Request(
        url,
        headers={
            "User-Agent": "PyFleet/1 (+https://github.com/klaasnicolaas/python-maintenance)"
        },
    )
    with urlopen(request, timeout=4) as response:
        return json.loads(response.read(4_000_000))


def metadata(result, name, repo):
    info = result["info"]
    links = info.get("project_urls") or {}
    if normalise(info["name"]) != name or not any(
        isinstance(url, str)
        and url.lower().rstrip("/").removesuffix(".git") == repo.lower()
        for url in links.values()
    ):
        return {"status": "unverified"}
    version = info["version"]
    requires = info.get("requires_python")
    if (
        not isinstance(version, str)
        or not version
        or (requires is not None and not isinstance(requires, str))
    ):
        raise ValueError("Invalid metadata")
    versions = [
        match[1]
        for c in info.get("classifiers") or []
        if (match := re.fullmatch(r"Programming Language :: Python :: (\d+\.\d+)", c))
    ]
    return dict(
        status="verified", version=version, requires=requires or None, python=versions
    )


def downloads(result, name, today):
    if normalise(result["package"]) != name:
        raise ValueError("Mismatched statistics")
    counts = {
        period: result["data"].get("last_" + period)
        for period in ("day", "week", "month")
    }
    if not any(n is not None for n in counts.values()) or any(
        n is not None and (type(n) is not int or n < 0 or n > 2**53 - 1)
        for n in counts.values()
    ):
        raise ValueError("Invalid statistics")
    return dict(fetched=today, **counts)


def enrich(packs, cache, owner):
    """Stop requests per service on throttling. Bound optional work across the fleet."""
    today = datetime.now(timezone.utc).date().isoformat()
    deadline = time.monotonic() + 50
    for p in packs:
        p["pypi"] = {"status": "unavailable"}
        p.pop("_files", None)
        p.pop("_yanked", None)
    # Fetch all metadata first so a statistics outage cannot hide releases.
    for service in (PYPI, STATS):
        if service == STATS and os.getenv("GITHUB_EVENT_NAME") == "pull_request":
            return
        throttled = False
        for p in packs:
            name = normalise(p["name"])
            record = p["pypi"]
            if not name or len(name) > 200:
                continue
            if service == STATS:
                if record["status"] != "verified":
                    continue
                file = cache / f"downloads-{name}.json"
                try:
                    cached = json.loads(file.read_text())
                    if cached["fetched"] == today:
                        record["downloads"] = downloads(cached, name, today)
                        continue
                except (
                    OSError,
                    ValueError,
                    TypeError,
                    KeyError,
                    AttributeError,
                    RecursionError,
                ):
                    pass
            if throttled or time.monotonic() >= deadline:
                continue
            try:
                result = read(service.format(name))
                if service == PYPI:
                    repo = f"https://github.com/{owner}/python-{p['n']}"
                    record.update(metadata(result, name, repo))
                    if record["status"] == "verified":
                        p["_files"], p["_yanked"] = artifacts(
                            result, name, p.get("release")
                        )
                else:
                    counts = downloads(result, name, today)
                    record["downloads"] = counts
                    file.write_text(
                        json.dumps(
                            {
                                "package": name,
                                "fetched": today,
                                "data": {
                                    "last_" + k: counts[k]
                                    for k in ("day", "week", "month")
                                },
                            }
                        )
                    )
            except HTTPError as exc:
                if exc.code in (403, 429):
                    throttled = True
                elif exc.code == 404 and service == PYPI:
                    record["status"] = "not_found"
            except (
                OSError,
                HTTPException,
                ValueError,
                KeyError,
                TypeError,
                AttributeError,
                RecursionError,
            ):
                continue
