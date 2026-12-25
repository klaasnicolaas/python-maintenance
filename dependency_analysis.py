"""Compare only dependencies managed by the package template."""

import json
import re
from collections import defaultdict

import yaml
from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

PROJECT = "pyproject.toml"
WORKFLOWS = ".github/workflows/"
OPTIONAL = {"myconsciousness/bluesky-post"}


def requirement(line):
    req = Requirement(line)
    req.name = canonicalize_name(req.name)
    req.extras = {canonicalize_name(x) for x in req.extras}
    return req


def development(versions):
    result = {}
    for key, spec in versions["dev"].items():
        name = canonicalize_name(key)
        if isinstance(spec, str):
            spec = {"version": spec}
        extras = spec.get("extras", [])
        suffix = f"[{','.join(extras)}]" if extras else ""
        result[name] = requirement(f"{name}{suffix}=={spec['version']}")
    return result


def workflows(row):
    return {
        f["name"]: f["object"]["text"]
        for f in row["workflows"]["entries"]
        if f["name"].removesuffix(".j2").endswith((".yaml", ".yml"))
    }


def actions(text):
    # The release template wraps Actions expressions in Jinja literals.
    text = re.sub(r"(?m)^\s*\{%.*?%\}\s*$", "", text)
    text = re.sub(r"\{\{ '([^'\n]*)' \}\}", r"\1", text)
    jobs = yaml.load(text, Loader=yaml.BaseLoader)["jobs"]
    refs = defaultdict(set)
    for job in jobs.values():
        for step in [job, *job.get("steps", [])]:
            name, _, ref = step.get("uses", "").rpartition("@")
            if "/" in name and not name.startswith(("./", "docker:")):
                refs[name.lower()].add(
                    ref.lower() if re.fullmatch("[a-fA-F0-9]{40}", ref) else ref
                )
    return refs


def template_pins(versions, files):
    pins = {(PROJECT, k): [v] for k, v in development(versions).items()}
    for path, text in files.items():
        for name, refs in actions(text).items():
            pins[(WORKFLOWS + path, name)] = refs
    return pins


def changes(pin, patch):
    # Only match changed dependency lines. A grouped PR may omit the name in its title.
    name = (
        re.escape(pin).replace(r"\-", r"[-_.]+") if "/" not in pin else re.escape(pin)
    )
    if "/" in pin:
        pattern = rf"""(?i)^\s*(?:-\s*)?uses:\s*['"]?{name}@([^\s'"#]+)"""
    else:
        pattern = rf"""(?i)['"]{name}(?=[\s<>=!~;@\[\x22\x27])([^'"]*)"""

    def refs(sign):
        return sorted(
            ref
            for line in patch.splitlines()
            if line.startswith(sign)
            for ref in re.findall(pattern, line[1:])
        )

    added = refs("+")
    return bool(added) and added != refs("-")


def renovate_patches(pulls, read):
    patches = defaultdict(list)
    incomplete = False
    for pr in pulls:
        if (pr["author"] or {}).get("login", "").removesuffix("[bot]") != "renovate":
            continue
        try:
            files = json.loads(read(pr["number"]))
            incomplete |= len(files) >= 100
            for file in files:
                path = file["filename"]
                if path == PROJECT or path.startswith(WORKFLOWS):
                    if not file.get("patch"):
                        incomplete = True
                    else:
                        patches[path].append((pr["number"], file["patch"]))
        except (RuntimeError, ValueError, KeyError, TypeError):
            incomplete = True
    return patches, incomplete


def display(values):
    return ", ".join(sorted(str(v) for v in values)) or "Missing"


def compare(pins, dev, files, pulls, read):
    # Compare Requirement objects directly. Equal PEP 440 versions may hash differently.
    actual = defaultdict(list)
    for line in dev:
        req = requirement(line)
        if req not in actual[PROJECT, req.name]:
            actual[PROJECT, req.name].append(req)
    for path, text in files.items():
        for name, refs in actions(text).items():
            actual[WORKFLOWS + path, name] = refs
    issues = []
    lookup = None
    for (source, name), expected in pins.items():
        path = source.removesuffix(".j2")
        found = actual[path, name]
        if found == expected or (not found and name in OPTIONAL):
            continue
        if lookup is None:
            lookup = renovate_patches(pulls, read)
        patches, incomplete = lookup
        prs = [num for num, patch in patches[path] if changes(name, patch)]
        issues.append(
            dict(
                name=name,
                source=source,
                path=path,
                actual="Missing workflow"
                if path != PROJECT and path.removeprefix(WORKFLOWS) not in files
                else display(found),
                prs=prs,
                incomplete=incomplete,
            )
        )
    return issues


def grouped(pins, packs):
    groups = {}
    for (source, name), refs in pins.items():
        expected = display(refs)
        key = (name, expected)
        groups.setdefault(
            key, dict(name=name, expected=expected, source=source, issues=[])
        )
    for pack in packs:
        for issue in pack.pop("_differences"):
            key = (issue["name"], display(pins[issue["source"], issue["name"]]))
            groups[key]["issues"].append(dict(package=pack["n"], **issue))
    return list(groups.values())
