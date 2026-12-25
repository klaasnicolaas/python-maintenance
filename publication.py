"""Public release evidence only. No draft or publication permissions required."""

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from packaging.utils import parse_sdist_filename, parse_wheel_filename
from packaging.version import Version

VALIDATIONS = json.loads(
    Path(__file__).with_name("release_validations.json").read_text()
)
GRACE = timedelta(hours=1)


def artifacts(result, name, tag):
    """Return active file types and whether the tagged version was withdrawn."""
    if not tag:
        return None, False
    target = Version(tag)
    info = result.get("info", {})
    withdrawn = info.get("yanked") is True and Version(info["version"]) == target
    if not isinstance(result.get("releases"), dict):
        return None, withdrawn
    found = set()
    for version, files in result["releases"].items():
        try:
            if Version(version) != target:
                continue
        except ValueError:
            continue
        for file in files:
            try:
                kind = file["packagetype"]
                parse = {
                    "bdist_wheel": parse_wheel_filename,
                    "sdist": parse_sdist_filename,
                }[kind]
                dist, v = parse(file["filename"])[:2]
                if dist != name or v != target:
                    continue
                if file.get("yanked"):
                    withdrawn = True
                else:
                    found.add("wheel" if kind == "bdist_wheel" else "sdist")
            except (KeyError, ValueError, TypeError):
                continue
    return sorted(found), withdrawn and not found


def publication(pack, gh, owner, now):
    base = pack["comparison"]["base"]
    tag = pack["release"]
    files = pack.pop("_files", None)
    yanked = pack.pop("_yanked", False)
    published = pack.pop("_published", None)
    if not tag:
        return None
    result = {"files": files, "state": "Yanked" if yanked else "Unknown"}
    if not base:
        return result
    try:
        recent = now - datetime.fromisoformat(published) < GRACE
        url = f"repos/{owner}/python-{pack['n']}/actions/runs?event=release&head_sha={base}&per_page=50"
        runs = json.loads(gh("api", url))["workflow_runs"]
        matches = [
            r
            for r in runs
            if r["event"] == "release"
            and r["head_sha"] == base
            and r["head_branch"] == tag
            and r["path"]
            in (".github/workflows/release.yaml", ".github/workflows/release.yml")
        ]
        run = max(matches, key=lambda r: (r["created_at"], r["id"]), default=None)
        if run:
            result["run"] = run["id"]
        if yanked:
            return result
        if run:
            if run["status"] != "completed":
                return dict(result, state="Running" if recent else "Delayed")
            if run["conclusion"] != "success":
                return dict(result, state="Run failed")
        if pack["pypi"]["status"] == "not_found":
            files = result["files"] = []
        if files is None:
            return result
        if len(files) < 2:
            return dict(result, state="Propagating" if recent else "Missing artifacts")
        if Version(pack["pypi"]["version"]) != Version(tag):
            return dict(result, state="Propagating" if recent else "Version mismatch")
        if run:
            return dict(result, state="Published")
        return dict(result, state="Artifacts only")
    except (RuntimeError, ValueError, KeyError, TypeError):
        return result


def preparation(pack, records):
    diff = pack["comparison"]
    entry = records.get(pack["n"])
    if not entry:
        return None
    if entry["commit"] != diff["head"]:
        return {"state": "Expired"}
    try:
        target = Version(entry["version"])
        baseline = Version(pack["release"])
        if not (
            (diff["state"] == "identical" and target == baseline)
            or (diff["state"] == "ahead" and target > baseline)
        ):
            return {"state": "Expired"}
    except ValueError:
        return {"state": "Expired"}
    return {"state": entry["state"], "version": str(target), "scope": entry["scope"]}


def check_release(pack, gh, owner):
    result = publication(pack, gh, owner, datetime.now(timezone.utc))
    if result:
        pack["publication"] = result
    validation = preparation(pack, VALIDATIONS)
    if validation:
        pack["validation"] = validation
