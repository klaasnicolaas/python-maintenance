"""Read reviewed public consumers. Never execute consumer code or publish raw blobs."""

import json
import re
import tomllib

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name
from packaging.version import Version

CORE = "home-assistant/core"
OMNIK = "custom_components/omnik_inverter/manifest.json"
PROJECT = "pyproject.toml"
LOCK = "uv.lock"
# Maps distribution names to all required declarations on the default branch.
CONSUMERS = {
    "NIPKaart/disabled-parking": {
        name: [PROJECT, LOCK]
        for name in "antwerpen arnhem brussel dresden dusseldorf eindhoven hamburg koeln liege namur odp-amsterdam odp-stockholm".split()
    },
    "NIPKaart/offstreet-parking": {
        name: [PROJECT, LOCK] for name in ("hamburg", "odp-gent", "odp-amsterdam")
    },
    "robbinjanssen/home-assistant-omnik-inverter": {
        "omnikinverter": [OMNIK, PROJECT, LOCK]
    },
    "Sol1du2/Edi-Assistant": {"omnikinverter": [OMNIK]},
    CORE: {
        name: [f"homeassistant/components/{domain}/manifest.json" for domain in domains]
        for name, domains in {
            "autarco": ["autarco"],
            "easyenergy": ["easyenergy"],
            "energyzero": ["energyzero"],
            "gridnet": ["pure_energie"],
            "odp-amsterdam": ["garages_amsterdam"],
            "p1monitor": ["p1_monitor"],
            "powerfox": ["powerfox", "powerfox_local"],
        }.items()
    },
}


def compare(name, latest, files):
    """Only prove adoption with complete, consistent evidence."""
    target = Version(latest)
    specs = []
    resolved = set()
    for path, text in files.items():
        if not text:
            return {"state": "Unknown"}
        if path == LOCK:
            resolved = {
                Version(p["version"])
                for p in tomllib.loads(text)["package"]
                if canonicalize_name(p["name"]) == name
            }
            if len(resolved) != 1:
                return {"state": "Unknown"}
            continue
        if path == PROJECT:
            project = tomllib.loads(text)
            lines = project["project"].get("dependencies", []) + project.get(
                "dependency-groups", {}
            ).get("cities", [])
        else:
            lines = json.loads(text)["requirements"]
        matches = [
            r for r in map(Requirement, lines) if canonicalize_name(r.name) == name
        ]
        if len(matches) != 1 or matches[0].marker or matches[0].url:
            return {"state": "Unknown"}
        specs.append(matches[0].specifier)
    pins = {
        Version(s.version)
        for spec in specs
        for s in spec
        if s.operator == "==" and "*" not in s.version
    }
    versions = pins | resolved
    if len(versions) > 1 or not specs:
        return {"state": "Unknown"}
    result = {"requires": " & ".join(dict.fromkeys(str(s) or "*" for s in specs))}
    if versions:
        version = versions.pop()
        result["version"] = str(version)
        if version > target or not all(version in spec for spec in specs):
            return dict(result, state="Unknown")
    else:
        version = None
    if not all(target in spec for spec in specs):
        return dict(result, state="Unsupported")
    if version is None:
        return dict(result, state="Unknown")
    return dict(result, state="Adopted" if version == target else "Outdated")


def read_files(gh, repo, mapping):
    paths = sorted({path for paths in mapping.values() for path in paths})
    blobs = " ".join(
        f'f{i}:object(expression:"HEAD:{path}"){{... on Blob{{text oid byteSize}}}}'
        for i, path in enumerate(paths)
    )
    owner, name = repo.split("/")
    query = f'{{repository(owner:"{owner}",name:"{name}"){{nameWithOwner isPrivate {blobs}}}}}'
    data = json.loads(gh("api", "graphql", query=query))["data"]["repository"]
    if data["isPrivate"] or data["nameWithOwner"].lower() != repo.lower():
        raise ValueError("Unexpected consumer")
    files = {}
    for i, path in enumerate(paths):
        blob = data[f"f{i}"] or {}
        text = blob.get("text") or ""
        # GraphQL silently truncates large lockfiles. Fetch the exact object.
        if len(text.encode()) < blob.get("byteSize", 0):
            text = gh(
                "api",
                f"repos/{repo}/git/blobs/{blob['oid']}",
                "-H",
                "Accept: application/vnd.github.raw+json",
            )
        files[path] = text
    return files


def pull_status(pr):
    checks = (pr["commits"]["nodes"][0]["commit"]["statusCheckRollup"] or {}).get(
        "state"
    )
    labels = []
    if checks in ("FAILURE", "ERROR"):
        labels.append("Failed checks")
    elif checks in ("PENDING", "EXPECTED"):
        labels.append("Checks pending")
    elif not checks:
        labels.append("Checks unknown")
    if pr["isDraft"]:
        labels.append("Draft")
    if pr["reviewDecision"] == "REVIEW_REQUIRED":
        labels.append("Review required")
    if pr["reviewDecision"] == "CHANGES_REQUESTED":
        labels.append("Changes requested")
    return {"num": pr["number"], "status": labels or ["Open"]}


def changes_dependency(name, path, patch):
    package = re.escape(name)
    if path == LOCK:
        # A lock refresh commonly leaves the package name in a context line.
        return bool(
            re.search(
                rf'(?m)^[ +]name = "{package}"\n(?:-version = .*\n)?\+version = ', patch
            )
        )
    return bool(re.search(rf'(?im)^\+.*?["\x27]{package}(?=["\x27<>=!~\[])', patch))


def lookup(gh, repo, needs):
    fields = """number reviewDecision isDraft files(first:100){nodes{path}}
    commits(last:1){nodes{commit{statusCheckRollup{state}}}}"""
    owner, name = repo.split("/")
    if repo == CORE:
        # Core has thousands of PRs. Narrow by package or integration, then verify the diff.
        terms = sorted(
            set(needs) | {p.split("/")[-2] for paths in needs.values() for p in paths}
        )
        queries = [
            f'q{i}:search(type:ISSUE,first:20,query:"repo:{repo} is:pr is:open in:title {term}"){{nodes{{... on PullRequest{{{fields}}}}}}}'
            for i, term in enumerate(terms)
        ]
        data = json.loads(gh("api", "graphql", query="{" + " ".join(queries) + "}"))[
            "data"
        ]
        prs = {p["number"]: p for group in data.values() for p in group["nodes"]}
    else:
        query = f'{{repository(owner:"{owner}",name:"{name}"){{pullRequests(states:OPEN,first:50){{nodes{{{fields}}}}}}}}}'
        nodes = json.loads(gh("api", "graphql", query=query))["data"]["repository"][
            "pullRequests"
        ]["nodes"]
        prs = {p["number"]: p for p in nodes}
    for number, pr in prs.items():
        paths = {f["path"] for f in pr["files"]["nodes"]}
        if not any(paths.intersection(files) for files in needs.values()):
            continue
        patches = json.loads(
            gh("api", f"repos/{repo}/pulls/{number}/files?per_page=100")
        )
        for name, files in needs.items():
            if any(
                f["filename"] in files
                and changes_dependency(name, f["filename"], f.get("patch") or "")
                for f in patches
            ):
                yield name, pull_status(pr)


def monitor(packs, gh):
    packages = {p["name"]: p for p in packs}
    for repo, mapping in CONSUMERS.items():
        active = {n: paths for n, paths in mapping.items() if n in packages}
        if not active:
            continue
        try:
            files = read_files(gh, repo, active)
        except (RuntimeError, ValueError, TypeError, KeyError):
            files = {}
        pending = {}
        for name, paths in active.items():
            pack = packages[name]
            registry = pack.get("pypi", {})
            item = {"repo": repo, "path": paths[0], "state": "Unknown", "prs": []}
            pack.setdefault("consumers", []).append(item)
            if registry.get("status") != "verified":
                continue
            try:
                item.update(
                    compare(name, registry["version"], {p: files[p] for p in paths})
                )
            except (ValueError, KeyError, TypeError, AttributeError):
                continue
            if item["state"] in ("Unsupported", "Outdated"):
                pending[name] = item
        if pending:
            try:
                for name, pr in lookup(gh, repo, {n: active[n] for n in pending}):
                    pending[name]["prs"].append(pr)
            except (RuntimeError, ValueError, KeyError, TypeError, IndexError):
                for item in pending.values():
                    item["partial"] = True
