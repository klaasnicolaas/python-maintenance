import type { Pack, Snapshot } from "./schema";
export const priorities = { fix: "Needs attention", review: "Review", watch: "Monitor" };
export const categories = {
  pr: "Pull requests",
  ci: "CI",
  coverage: "Coverage",
  audit: "Audit",
};
type Item = {
  scope: string;
  title: string;
  category: keyof typeof categories;
  priority: keyof typeof priorities;
  reason: string;
  next: string;
  href: string;
  runs?: { id: number; name: string; state: string }[];
  base?: string;
};
function pullItem(scope: string, base: string, p: Pack["prs"][number]): Item {
  const s = p.signals;
  const reasons: string[] = [],
    steps: string[] = [];
  if (s?.merge === "DIRTY") {
    reasons.push("Merge conflicts");
    steps.push("Resolve conflicts with the base branch.");
  }
  if (s?.review === "CHANGES_REQUESTED") {
    reasons.push("Changes requested");
    steps.push("Follow up on the requested changes.");
  }
  if (s?.unresolved) {
    reasons.push(
      `${s.unresolved}${s.moreThreads ? "+" : ""} unresolved thread${s.unresolved === 1 && !s.moreThreads ? "" : "s"}`,
    );
    if (!steps.length) steps.push("Review the open conversation.");
  }
  const failed = s?.failed ?? [],
    required = s?.required ?? [],
    expired = s?.expired ?? [];
  if (failed.length || s?.checks === "FAILURE" || s?.checks === "ERROR") {
    reasons.push(
      failed.length
        ? `${failed.length} failed workflow${failed.length === 1 ? "" : "s"}`
        : "Checks failed",
    );
    steps.push("Inspect the failed checks before retrying.");
  }
  if (expired.length) {
    reasons.push(
      `${expired.length} likely expired approval${expired.length === 1 ? "" : "s"} (0 jobs)`,
    );
    steps.push("Update the PR branch to trigger new runs, then review and approve them.");
  }
  if (required.length) {
    reasons.push(
      `${required.length} workflow${required.length === 1 ? "" : "s"} awaiting action`,
    );
    steps.push("Review the code and check the workflow prompts.");
  }
  if (s?.merge === "BEHIND") {
    reasons.push("Branch out of date");
    steps.push("Update the branch and verify checks.");
  }
  const blocked = steps.length > 0 || s?.merge === "BLOCKED";
  if (s?.review === "REVIEW_REQUIRED") {
    reasons.push("Review required");
    steps.push("Check the diff and request a review.");
  }
  if (s?.draft) reasons.push("Draft");
  const pending = s?.checks === "PENDING" || s?.checks === "EXPECTED";
  if (pending) reasons.push("Checks pending");
  if (s?.merge === "BLOCKED") {
    reasons.unshift("Merge blocked");
    if (!steps.length) steps.push("Check the merge requirements on GitHub.");
  }
  if (!s || s.incomplete || s.moreThreads) reasons.push("Incomplete PR data");
  if (!s?.checks && !required.length && !failed.length && !expired.length)
    reasons.push("No check results");
  if (!steps.length)
    steps.push(
      s?.draft
        ? "Wait for the author to mark it ready."
        : pending
          ? "Recheck when CI completes."
          : "Review the diff and verify merge requirements.",
    );
  return {
    scope: `${scope} #${p.num}`,
    title: p.title,
    category: "pr",
    priority: blocked ? "fix" : s?.draft || pending ? "watch" : "review",
    reason: reasons.join(" · ") || (p.bot ? "Automated update" : "Open for review"),
    next: steps.join(" "),
    href: `${base}/pull/${p.num}`,
    base,
    runs: [
      ...failed.map((r) => ({ ...r, state: "Failed" })),
      ...expired.map((r) => ({ ...r, state: "Likely expired approval" })),
      ...required.map((r) => ({ ...r, state: "Action required" })),
    ],
  };
}
export function buildQueue(data: Snapshot, gh: string) {
  const items: Item[] = [];
  function add(
    scope: string,
    base: string,
    sha: string,
    status: string,
    prs: Pack["prs"],
    findings: string[],
  ) {
    for (const pr of prs) items.push(pullItem(scope, base, pr));
    if (status !== "SUCCESS") {
      const failed = ["FAILURE", "ERROR"].includes(status);
      const running = ["PENDING", "EXPECTED"].includes(status);
      items.push({
        scope,
        title: "Default branch checks",
        priority: failed ? "fix" : running ? "watch" : "review",
        category: "ci",
        reason: failed ? "CI failed" : running ? "Checks pending" : "No check results",
        next: failed
          ? "Inspect the failing job and fix the regression."
          : running
            ? "Wait for CI to finish."
            : "Verify whether the workflow ran.",
        href: `${base}/commit/${sha}/checks`,
      });
    }
    if (findings.length)
      items.push({
        scope,
        title: "Weekly audit",
        category: "audit",
        priority: "review",
        reason: findings.join(" · "),
        next: "Compare the audit with the latest repository state.",
        href: `${gh}/.github/issues/30`,
      });
  }
  for (const p of data.packs) {
    const base = `${gh}/python-${p.n}`;
    const [sha, , status] = p.history[0];
    add(p.n, base, sha, status, p.prs, p.findings);
    if ((p.cov == null && status === "SUCCESS") || (p.cov != null && p.cov < p.min)) {
      items.push({
        scope: p.n,
        title: "Test coverage",
        category: "coverage",
        priority: p.cov == null ? "review" : "fix",
        reason:
          p.cov == null
            ? "Measurement unavailable"
            : `${p.cov}% is below the ${p.min}% minimum`,
        next:
          p.cov == null
            ? "Check the latest Python job for a coverage summary."
            : "Inspect uncovered lines and add tests.",
        href: p.job || `${base}/actions`,
      });
    }
  }
  const t = data.template;
  add(
    "pypackage-template",
    `${gh}/pypackage-template`,
    t?.sha ?? "HEAD",
    t?.checks ?? "UNKNOWN",
    t?.prs ?? [],
    data.templateFindings,
  );
  const order = { fix: 0, review: 1, watch: 2 };
  return items.sort(
    (a, b) => order[a.priority] - order[b.priority] || a.scope.localeCompare(b.scope),
  );
}
