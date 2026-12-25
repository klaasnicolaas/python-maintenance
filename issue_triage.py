"""Classify public issue metadata without collecting body or comment text."""

MAINTAINERS = {"OWNER", "MEMBER", "COLLABORATOR"}
BACKLOG = {
    "backlog",
    "deferred",
    "on-hold",
    "paused",
    "help-wanted",
    "good-first-issue",
    "priority-low",
    "wontfix",
    "duplicate",
}
FEATURE = {"enhancement", "new-feature", "feature-request", "feature"}
WAITING = {
    "waiting-for-reporter",
    "waiting-for-response",
    "needs-info",
    "needs-more-info",
    "awaiting-response",
}


def role(item):
    author = item["author"]
    if not author or author["__typename"] != "User":
        return "bot" if author and author["__typename"] == "Bot" else "unknown"
    if item["authorAssociation"] in MAINTAINERS:
        return "maintainer"
    return "external"


def classify_issue(issue):
    labels = issue["labels"]
    comments = issue["comments"]
    tags = {
        label["name"].lower().replace(" ", "-").replace("_", "-")
        for label in labels["nodes"]
    }
    author = role(issue)
    if author == "bot" and issue["title"].strip().casefold() == "dependency dashboard":
        return None
    if labels["pageInfo"]["hasNextPage"]:
        return "unknown"
    if "in-progress" in tags:
        return "active"
    if tags & BACKLOG:
        return "backlog"
    replies = [role(c) for c in comments["nodes"]]
    humans = [r for r in replies if r != "bot"]
    if (
        author == "unknown"
        or comments["pageInfo"]["hasPreviousPage"]
        or "unknown" in humans
    ):
        return "unknown"
    # A new human reply can make a waiting label obsolete.
    if (
        humans
        and humans[-1] == "external"
        and (author == "maintainer" or "maintainer" in humans)
    ):
        return "followup"
    if tags & WAITING or (
        "incomplete" in tags and humans and humans[-1] == "maintainer"
    ):
        return "waiting"
    if tags & {"bug", "regression", "priority-critical", "priority-high"}:
        return "bug" if tags & {"bug", "regression"} else "urgent"
    if author == "external" and "maintainer" not in humans:
        return "first"
    if tags & FEATURE:
        return "feature"
    if humans and humans[-1] == "maintainer":
        return "answered"
    return "review"


def triage(issues):
    items = []
    for issue in issues["nodes"]:
        kind = classify_issue(issue)
        if kind:
            items.append(dict(num=issue["number"], title=issue["title"], kind=kind))
    return dict(items=items, partial=issues["pageInfo"]["hasNextPage"])
