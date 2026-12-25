"""Compare verified pure Python wheels to immutable GitHub source trees."""

import hashlib
import io
import json
import re
import zipfile
from email.parser import BytesParser
from http.client import HTTPException
from pathlib import Path
from urllib.request import urlopen

from registry import normalise, read

REVIEWS = json.loads(Path(__file__).with_name("release_reviews.json").read_text())


def wheel_files(wheel, data, name, version):
    if hashlib.sha256(data).hexdigest() != wheel["digests"]["sha256"]:
        raise ValueError("Invalid wheel digest")
    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        if len(entries) > 500 or sum(e.file_size for e in entries) > 8_000_000:
            raise ValueError("Large wheel")
        [metadata] = [e for e in entries if e.filename.endswith(".dist-info/METADATA")]
        info = BytesParser().parsebytes(archive.read(metadata), headersonly=True)
        if normalise(info["Name"]) != name or info["Version"] != version:
            raise ValueError("Wrong wheel")
        files = {}
        for entry in entries:
            path = entry.filename
            if entry.is_dir() or ".dist-info/" in path:
                continue
            if path in files:
                raise ValueError("Duplicate file")
            content = archive.read(entry)
            files[path] = hashlib.sha1(
                f"blob {len(content)}\0".encode() + content, usedforsecurity=False
            ).hexdigest()
        if not files:
            raise ValueError("Empty wheel")
        return files, info


def python_clauses(value):
    return sorted(clause.strip().replace(" ", "") for clause in value.split(","))


def inspect_release(p, tree):
    name = normalise(p["name"])
    version = p["pypi"]["version"]
    if not name or not re.fullmatch(r"[a-zA-Z0-9.+!-]+", version):
        raise ValueError("Invalid project")
    result = read(f"https://pypi.org/pypi/{name}/{version}/json")
    [wheel] = [
        u
        for u in result["urls"]
        if u["packagetype"] == "bdist_wheel" and not u["yanked"]
    ]
    if not wheel["url"].startswith("https://files.pythonhosted.org/packages/"):
        raise ValueError("Unexpected wheel URL")
    with urlopen(wheel["url"], timeout=5) as response:
        data = response.read(4_000_001)
    if len(data) > 4_000_000:
        raise ValueError("Large download")
    files, info = wheel_files(wheel, data, name, version)
    if tree["truncated"]:
        raise ValueError("Incomplete tree")
    source = {
        f["path"][4:]: f["sha"]
        for f in tree["tree"]
        if f["type"] == "blob" and f["path"].startswith("src/")
    }
    if not source:
        raise ValueError("Missing source")
    changed = sorted(
        k for k in files.keys() | source.keys() if files.get(k) != source.get(k)
    )
    target = p["deps"] + [
        f"{dep} ; extra == '{extra}'"
        for extra, deps in p["optional"].items()
        for dep in deps
    ]
    baseline = info.get_all("Requires-Dist", [])

    def key(dep):
        # Only strip legacy parentheses around version ranges, never marker groups.
        requirement, _, marker = dep.partition(";")
        if "@" in requirement:
            return dep
        requirement = re.sub(r"\s", "", requirement)
        requirement = re.sub(r"\(([<>=!~].*)\)$", r"\1", requirement)
        return requirement, marker.strip().replace('"', "'")

    before = {key(d): d for d in baseline}
    after = {key(d): d for d in target}
    inputs = [
        p["comparison"]["base"],
        wheel["digests"]["sha256"],
        source,
        p["py"],
        sorted(target),
    ]
    fingerprint = hashlib.sha256(
        json.dumps(inputs, sort_keys=True).encode()
    ).hexdigest()
    audit = dict(
        fingerprint=fingerprint,
        files=changed,
        removed=sorted(before[k] for k in before.keys() - after.keys()),
        added=sorted(after[k] for k in after.keys() - before.keys()),
        python=info.get("Requires-Python"),
    )
    review = REVIEWS.get(p["n"])
    if review and review["fingerprint"] == fingerprint:
        audit.update(status=review["status"], reason=review["reason"])
        return audit

    diff = p["comparison"]
    if (
        diff["state"] == "ahead"
        and not diff["partial"]
        and diff.get("sourceFiles") == 0
        and diff.get("buildUnchanged")
        and not changed
        and not audit["added"]
        and not audit["removed"]
        and {normalise(extra) for extra in info.get_all("Provides-Extra", [])}
        == {normalise(extra) for extra in p["optional"]}
        and audit["python"]
        and python_clauses(audit["python"]) == python_clauses(p["py"])
    ):
        audit.update(
            status="maintenance",
            reason="Package files and runtime requirements unchanged.",
        )
    return audit


def audit_package(p, gh, owner):
    diff = p["comparison"]
    if (
        diff["state"] != "ahead"
        or diff["partial"]
        or p["pypi"]["status"] != "verified"
        or p["release"].removeprefix("v") != p["pypi"]["version"]
    ):
        return
    try:
        tree = json.loads(
            gh(
                "api",
                f"repos/{owner}/python-{p['n']}/git/trees/{diff['head']}?recursive=1",
            )
        )
        p["audit"] = inspect_release(p, tree)
    except (
        OSError,
        HTTPException,
        RuntimeError,
        ValueError,
        KeyError,
        TypeError,
        zipfile.BadZipFile,
    ) as exc:
        print(f"Wheel unavailable for {p['n']}: {type(exc).__name__}")
