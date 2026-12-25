"""Build PyFleet from the reviewed public inventory, without executing package code."""

import concurrent.futures
import json
import os
import re
import subprocess
import time
import tomllib
from datetime import datetime, timedelta, timezone
from functools import partial
from pathlib import Path

import dependency_analysis as analysis
from discovery import discover
from downstream import monitor
from issue_triage import triage
from publication import check_release
from refresh import audit_time, fingerprint
from registry import enrich
from release_audit import audit_package

OWNER = "klaasnicolaas"
TEMPLATE = "pypackage-template"
SITE = Path("public")
CACHE = Path(".metrics")


def gh(*args, query=None):
    command = ["gh", *args]
    if query:
        command.extend(["-f", "query=" + query])
    for attempt in range(3):
        try:
            return subprocess.check_output(
                command, text=True, errors="replace", timeout=90, stderr=subprocess.PIPE
            )
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired) as exc:
            if attempt == 2:
                raise RuntimeError(f"GitHub read failed for {args[:2]}") from exc
            time.sleep(2**attempt)


def public_file(repo, path):
    return gh(
        "api",
        f"repos/{OWNER}/{repo}/contents/{path}",
        "-H",
        "Accept: application/vnd.github.raw+json",
    )


def inventory():
    names = public_file(".github", "scripts/packages.txt").splitlines()
    if (
        not names
        or names != sorted(set(names))
        or not all(re.fullmatch(r"python-[a-z0-9-]+", n) for n in names)
    ):
        raise ValueError("Invalid public package list")
    return names


def repositories(names):
    fields = """
      id nameWithOwner visibility isFork isArchived stargazerCount
      latestRelease{tagName publishedAt tagCommit{oid}}
      issues(states:OPEN,first:100,orderBy:{field:UPDATED_AT,direction:DESC}){
        totalCount pageInfo{hasNextPage} nodes{
          number title author{__typename} authorAssociation
          labels(first:25){pageInfo{hasNextPage} nodes{name}}
          comments(last:30){pageInfo{hasPreviousPage} nodes{author{__typename} authorAssociation}}
        }
      }
      pullRequests(states:OPEN,first:100){pageInfo{hasNextPage} nodes{
        number title author{login} headRefName labels(first:50){nodes{name}} isDraft headRefOid mergeStateStatus reviewDecision
        reviewThreads(first:100){pageInfo{hasNextPage} nodes{isResolved}}
        commits(last:1){nodes{commit{statusCheckRollup{state}}}}
      }}
      project:object(expression:"HEAD:pyproject.toml"){... on Blob{text}}
      python:object(expression:"HEAD:.python-version"){... on Blob{text}}
      tests:object(expression:"HEAD:.github/workflows/tests.yaml"){... on Blob{text}}
      defaultBranchRef{target{... on Commit{
        oid statusCheckRollup{contexts(first:80){nodes{... on CheckRun{name conclusion detailsUrl}}}}
        history(first:40){nodes{oid committedDate messageHeadline statusCheckRollup{state}}}
      }}}
    """
    if names == [TEMPLATE]:
        fields += """
          versions:object(expression:"HEAD:versions.json"){... on Blob{text}}
          workflows:object(expression:"HEAD:template/.github/workflows"){... on Tree{
            entries{name object{... on Blob{text}}}
          }}
        """
    else:
        fields += """
          workflows:object(expression:"HEAD:.github/workflows"){... on Tree{
            entries{name object{... on Blob{text}}}
          }}
        """
    for start in range(0, len(names), 4):
        group = names[start : start + 4]
        query = (
            "{"
            + " ".join(
                f'r{i}:repository(owner:"{OWNER}", name:"{name}")' + "{" + fields + "}"
                for i, name in enumerate(group)
            )
            + "}"
        )
        response = json.loads(gh("api", "graphql", query=query))
        if response.get("errors"):
            raise ValueError("Incomplete GraphQL response")
        for i, name in enumerate(group):
            row = response["data"][f"r{i}"]
            if (
                row["visibility"] != "PUBLIC"
                or row["nameWithOwner"] != f"{OWNER}/{name}"
                or row["isArchived"]
                or row["isFork"]
            ):
                raise ValueError(f"Check visibility or inventory for {name}")
            if row["pullRequests"]["pageInfo"]["hasNextPage"]:
                raise ValueError("PR pagination required")
            yield name, row


def parse_log(log):
    # Extract the summary only. The optional lowest-dependencies run follows pytest.
    coverage = re.search(r"Total coverage: ([\d.]+)%", log)
    tests = re.search(r"\b(\d+) passed\b", log)
    if coverage and tests and 0 <= float(coverage[1]) <= 100:
        return float(coverage[1]), int(tests[1])
    return None, None


def measurement(name, head, version):
    runs = (head.get("statusCheckRollup") or {}).get("contexts", {}).get("nodes", [])
    for run in runs:
        if run.get("name") != f"Python {version}" or run.get("conclusion") != "SUCCESS":
            continue
        url = run["detailsUrl"]
        match = re.fullmatch(
            rf"https://github.com/{OWNER}/{name}/actions/runs/\d+/job/(\d+)", url
        )
        if not match:
            continue
        file = CACHE / f"{name}-{head['oid']}-{match[1]}.json"
        if file.exists():
            return *json.loads(file.read_text()), url
        try:
            log = gh("run", "view", "-R", f"{OWNER}/{name}", "--job", match[1], "--log")
            value = parse_log(log)
            if value[0] is not None:
                file.write_text(json.dumps(value))
            return *value, url
        except RuntimeError:
            print(f"No job log available for {name}")
            return None, None, url
    return None, None, None


def pin(workflow):
    match = re.search(
        r"uses:\s*codecov/codecov-action@([a-f0-9]{40})\s*#\s*v([0-9.]+)", workflow
    )
    return list(match.groups()) if match else None


def approval_expired(repo, run):
    """Infer a fork approval timeout only when the first attempt ran no jobs."""
    if (
        run["conclusion"] != "failure"
        or run["event"] != "pull_request"
        or run.get("run_attempt") != 1
    ):
        return False
    source = (run.get("head_repository") or {}).get("full_name")
    if not source or source.casefold() == f"{OWNER}/{repo}".casefold():
        return False
    try:
        duration = datetime.fromisoformat(run["updated_at"]) - datetime.fromisoformat(
            run["created_at"]
        )
    except (KeyError, TypeError, ValueError):
        return False
    # Compare run timestamps, not the age of an old, immediately failed build.
    if duration < timedelta(days=30):
        return False
    jobs = json.loads(
        gh("api", f"repos/{OWNER}/{repo}/actions/runs/{run['id']}/jobs?per_page=1")
    )
    return jobs["total_count"] == 0


def signals(repo, pull):
    """Only publish aggregate review evidence and workflow names on the PR head."""
    threads = pull["reviewThreads"]
    commit = pull["commits"]["nodes"]
    checks = (commit[0]["commit"]["statusCheckRollup"] if commit else None) or {}
    result = dict(
        draft=pull["isDraft"],
        merge=pull["mergeStateStatus"],
        review=pull["reviewDecision"],
        unresolved=sum(not thread["isResolved"] for thread in threads["nodes"]),
        moreThreads=threads["pageInfo"]["hasNextPage"],
        checks=checks.get("state"),
        failed=[],
        required=[],
        expired=[],
        incomplete=False,
    )
    try:
        response = json.loads(
            gh(
                "api",
                f"repos/{OWNER}/{repo}/actions/runs?head_sha={pull['headRefOid']}&per_page=100",
            )
        )
    except RuntimeError:
        result["incomplete"] = True
        return result
    runs = response["workflow_runs"]
    result["incomplete"] = response["total_count"] > len(runs)
    for run in runs:
        if run["event"] not in ("pull_request", "pull_request_target"):
            continue
        if run["head_sha"] != pull["headRefOid"]:
            continue
        if run["pull_requests"] and not any(
            p["number"] == pull["number"] for p in run["pull_requests"]
        ):
            continue
        if run["conclusion"] in ("failure", "timed_out", "action_required"):
            key = "required" if run["conclusion"] == "action_required" else "failed"
            try:
                if approval_expired(repo, run):
                    key = "expired"
            except (RuntimeError, ValueError, KeyError, TypeError):
                result["incomplete"] = True
            result[key].append(dict(name=run["name"] or "Workflow", id=run["id"]))
    return result


def release_pr(pull):
    labels = {item["name"].lower() for item in pull["labels"]["nodes"]}
    return bool(
        labels & {"release", "release pr", "release-pr", "autorelease: pending"}
        or re.match(
            r"^(?:chore(?:\([^)]+\))?:\s*)?(?:release(?:\s|:|$)|prepare (?:a )?release\b)",
            pull["title"],
            re.I,
        )
        or re.match(
            r"^(?:release[/-]v?\d|release-please--|changeset-release/)",
            pull["headRefName"] or "",
            re.I,
        )
    )


def build_settings(metadata):
    """Inputs that can change installed files outside the source tree."""
    project = metadata["project"]
    tools = metadata.get("tool", {})
    return (
        metadata["build-system"],
        {
            key: project.get(key)
            for key in (
                "name",
                "version",
                "dynamic",
                "scripts",
                "gui-scripts",
                "entry-points",
                "license-files",
                "import-names",
                "import-namespaces",
            )
        },
        tools.get("uv", {}).get("build-backend"),
        {k: tools.get(k) for k in ("setuptools", "hatch", "poetry", "flit", "pdm")},
    )


def unchanged_build(name, base, paths, metadata):
    if paths & {"setup.py", "setup.cfg", "MANIFEST.in", "hatch_build.py", "uv.toml"}:
        return False
    if "pyproject.toml" not in paths:
        return True
    try:
        original = tomllib.loads(public_file(name, f"pyproject.toml?ref={base}"))
        return build_settings(original) == build_settings(metadata)
    except (RuntimeError, ValueError, KeyError, TypeError, AttributeError):
        return False


def compare_release(name, release, head, metadata=None):
    """Use immutable commits, independent of the history preview and release dates."""
    base = (release.get("tagCommit") or {}).get("oid")
    result = dict(
        base=base,
        head=head,
        state="unknown",
        ahead=None,
        commits=[],
        sourceFiles=None,
        partial=False,
    )
    if not release:
        return {**result, "state": "new"}
    if not base:
        return result
    if base == head:
        return {**result, "state": "identical", "ahead": 0}
    try:
        diff = json.loads(
            gh("api", f"repos/{OWNER}/{name}/compare/{base}...{head}?per_page=100")
        )
    except RuntimeError:
        print(f"Release comparison unavailable for {name}")
        return result
    result.update(state=diff["status"], ahead=diff["ahead_by"])
    files = diff.get("files")
    if files is not None:
        result["partial"] = len(files) >= 300
        result["sourceFiles"] = sum(
            f["filename"].startswith("src/")
            or f.get("previous_filename", "").startswith("src/")
            for f in files
        )
        if (
            not result["partial"]
            and result["sourceFiles"] == 0
            and result["state"] == "ahead"
        ):
            paths = {
                f[key]
                for f in files
                for key in ("filename", "previous_filename")
                if key in f
            }
            result["buildUnchanged"] = unchanged_build(name, base, paths, metadata)
    if diff["ahead_by"] and len(diff["commits"]) == diff["ahead_by"]:
        result["commits"] = [
            [c["sha"], c["commit"]["message"].split("\n", 1)[0][:105]]
            for c in reversed(diff["commits"][-3:])
        ]
    return result


def drafter(name, head):
    contexts = (
        (head.get("statusCheckRollup") or {}).get("contexts", {}).get("nodes", [])
    )
    for run in contexts:
        if "draft release" in run.get("name", "").lower():
            match = re.fullmatch(
                rf"https://github.com/{OWNER}/{name}/actions/runs/(\d+)/job/\d+",
                run.get("detailsUrl") or "",
            )
            if match:
                return dict(id=int(match[1]), status=run["conclusion"] or "PENDING")
    return None


def pull_requests(name, row):
    return [
        dict(
            num=p["number"],
            signals=signals(name, p),
            releasePR=release_pr(p),
            title=p["title"],
            bot=(p["author"] or {}).get("login", "").removesuffix("[bot]")
            in ("renovate", "dependabot", "github-actions"),
        )
        for p in row["pullRequests"]["nodes"]
    ]


def package(entry, *, pins):
    name, row = entry
    head = row["defaultBranchRef"]["target"]
    metadata = tomllib.loads(row["project"]["text"])
    project = metadata["project"]
    workflow = row["tests"]["text"]
    version = row["python"]["text"].strip()
    matrix = json.loads(re.search(r"python:\s*(\[.*?\])", workflow)[1])
    if not all(re.fullmatch(r"\d+\.\d+", v) for v in [version, *matrix]):
        raise ValueError("Unexpected Python version")
    cov, tests, job = measurement(name, head, version)
    release = row["latestRelease"] or {}
    history = []
    for commit in head["history"]["nodes"]:
        state = (commit["statusCheckRollup"] or {}).get("state", "UNKNOWN")
        history.append(
            [
                commit["oid"][:12],
                commit["committedDate"][:10],
                state,
                commit["messageHeadline"][:105],
            ]
        )
    return dict(
        n=name[7:],
        repositoryId=row["id"],
        name=project["name"],
        desc=project.get("description", ""),
        stars=row["stargazerCount"],
        issues=row["issues"]["totalCount"],
        triage=triage(row["issues"]),
        comparison=compare_release(name, release, head["oid"], metadata),
        drafter=drafter(name, head),
        _published=release.get("publishedAt"),
        release=release.get("tagName", ""),
        date=(release.get("publishedAt") or "")[:10],
        prs=pull_requests(name, row),
        py=project["requires-python"],
        pin=version,
        matrix=matrix,
        cov=cov,
        tests=tests,
        job=job,
        min=metadata["tool"]["coverage"]["report"]["fail_under"],
        deps=project["dependencies"],
        dev=metadata["dependency-groups"]["dev"],
        _differences=analysis.compare(
            pins,
            metadata["dependency-groups"]["dev"],
            analysis.workflows(row),
            row["pullRequests"]["nodes"],
            lambda num: gh(
                "api", f"repos/{OWNER}/{name}/pulls/{num}/files?per_page=100"
            ),
        ),
        optional=project.get("optional-dependencies", {}),
        history=history,
        codecov=pin(workflow),
    )


def activity(pages, names):
    epics = []
    public = set(names) | {".github", TEMPLATE, "python-maintenance"}
    for page in pages:
        for x in page:
            body = x.get("body") or ""
            if (
                "pull_request" in x
                or x["user"]["login"] != OWNER
                or not re.search(
                    r"^<!-- maintenance:[\w.-]+:epic:klaasnicolaas/\.github -->\s*$",
                    body,
                    re.M,
                )
            ):
                continue
            if x["state"] != "open" and x.get("state_reason") != "completed":
                continue
            summary = x.get("sub_issues_summary") or {}
            links = sorted(
                set(
                    (n, int(num))
                    for n, num in re.findall(
                        r"https://github.com/klaasnicolaas/([^/]+)/pull/(\d+)", body
                    )
                    if n in public
                )
            )
            epics.append(
                dict(
                    id=x["number"],
                    title=x["title"],
                    open=x["state"] == "open",
                    date=x["closed_at"] or x["updated_at"],
                    total=summary.get("total", 0),
                    done=summary.get("completed", 0),
                    links=links,
                )
            )
    return sorted(epics, key=lambda x: (x["open"], x["date"]), reverse=True)


def build():
    CACHE.mkdir(exist_ok=True)
    refresh_key = fingerprint()
    ids = json.loads(Path("repository_ids.json").read_text())
    names, review = discover(gh, OWNER, inventory(), ids)
    print(f"{len(names)} reviewed packages, {len(review)} inventory changes")
    _, template = next(repositories([TEMPLATE]))
    versions = json.loads(template["versions"]["text"])["versions"]
    files = analysis.workflows(template)
    pins = analysis.template_pins(versions, files)
    baseline = {analysis.canonicalize_name(k): v for k, v in versions["main"].items()}
    baseline.update(
        {k: str(req)[len(k) :] for k, req in analysis.development(versions).items()}
    )
    codecov = pin(files["tests.yaml"])
    pages = json.loads(
        gh(
            "api",
            f"repos/{OWNER}/.github/issues?state=all&creator={OWNER}&per_page=100",
            "--paginate",
            "--slurp",
        )
    )
    epics = activity(pages, names)
    epic_ids = {e["id"] for e in epics}
    audit = next(r for page in pages for r in page if r["number"] == 30)
    snapshot = json.loads(
        audit["body"].split("<!-- package-audit:v2 ")[1].split(" -->")[0]
    )
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        entries = list(repositories(names))
        if any(row["id"] != ids[name] for name, row in entries):
            raise ValueError("Repository identity changed during collection")
        packs = list(pool.map(partial(package, pins=pins), entries))
    enrich(packs, CACHE, OWNER)
    monitor(packs, gh)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda p: check_release(p, gh, OWNER), packs))
        list(pool.map(lambda p: audit_package(p, gh, OWNER), packs))
    measured = sum(p["cov"] is not None for p in packs)
    print(f"{len(packs)} packages, {measured} measurements, {len(epics)} epics")
    if not measured:
        raise ValueError(
            "No coverage measurements available. Keeping previous deployment."
        )
    for p in packs:
        p["findings"] = snapshot.get("python-" + p["n"], ["data unavailable"])
    target = template["defaultBranchRef"]["target"]
    data = dict(
        inventoryReview=review,
        template=dict(
            prs=pull_requests(TEMPLATE, template),
            triage=triage(template["issues"]),
            sha=target["oid"],
            checks=(target["history"]["nodes"][0]["statusCheckRollup"] or {}).get(
                "state", "UNKNOWN"
            ),
        ),
        packs=packs,
        epics=epics,
        baseline=baseline,
        pins=analysis.grouped(pins, packs),
        codecov=codecov,
        revision=os.getenv("GITHUB_SHA"),
        refreshKey=refresh_key,
        auditDate=audit_time(audit["body"], gh),
        epicUpdated=max(
            (
                x["updated_at"]
                for page in pages
                for x in page
                if x["number"] in epic_ids
            ),
            default="",
        ),
        templateFindings=snapshot.get(TEMPLATE, ["data unavailable"]),
        updated=datetime.now(timezone.utc).isoformat(),
    )
    SITE.mkdir(exist_ok=True)
    temporary = SITE / "data.json.tmp"
    temporary.write_text(json.dumps(data, separators=(",", ":")), encoding="utf-8")
    temporary.replace(SITE / "data.json")


if __name__ == "__main__":
    build()
