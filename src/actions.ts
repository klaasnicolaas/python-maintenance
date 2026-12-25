import { distribution } from "./pypi";
import type { Pack, Snapshot } from "./schema";
import { regressionText } from "./trends";
export const priorities = { fix: "Needs attention", review: "Review", watch: "Monitor" };
export const categories = {
  pr: "Pull requests",
  issue: "Issues",
  downstream: "Downstream",
  publication: "Publication",
  ci: "CI",
  coverage: "Coverage",
  regression: "Regressions",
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
  trend?: string;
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
const issueActions = {
  active: ["watch", "In progress", "Check the linked work for updates."],
  urgent: ["fix", "High priority", "Check the impact and agree on the next step."],
  bug: [
    "fix",
    "Reported bug",
    "Check the reproduction steps and investigate the affected version.",
  ],
  first: [
    "review",
    "First response needed",
    "Read the report and reply or ask for missing details.",
  ],
  followup: [
    "review",
    "New community reply",
    "Check the latest reply and decide what to do next.",
  ],
  review: [
    "review",
    "Needs triage",
    "Check the scope and decide whether to schedule work.",
  ],
  unknown: [
    "review",
    "Incomplete issue history",
    "Check the labels and conversation on GitHub.",
  ],
  waiting: [
    "watch",
    "Waiting for reporter",
    "Check whether the requested information has arrived.",
  ],
  feature: ["watch", "Feature request", "Revisit when planning enhancements."],
  backlog: ["watch", "Backlog", "Revisit when the issue is ready for work."],
  answered: [
    "watch",
    "Maintainer replied",
    "Check the last response before following up.",
  ],
} as const;

export function buildQueue(data: Snapshot, gh: string) {
  const items: Item[] = [];
  function add(
    scope: string,
    base: string,
    sha: string,
    status: string,
    prs: Pack["prs"],
    findings: string[],
    triage: Pack["triage"],
  ) {
    for (const issue of triage?.items ?? []) {
      const [priority, reason, next] = issueActions[issue.kind];
      items.push({
        scope: `${scope} #${issue.num}`,
        title: issue.title,
        category: "issue",
        priority,
        reason,
        next,
        href: `${base}/issues/${issue.num}`,
      });
    }
    if (triage?.partial)
      items.push({
        scope,
        title: "Open issues",
        category: "issue",
        priority: "review",
        reason: "Partial issue list",
        next: "Check the remaining open issues on GitHub.",
        href: `${base}/issues`,
      });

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
    const registry = distribution(p);
    for (const c of p.consumers ?? []) {
      if (
        c.state === "Adopted" ||
        !registry.info ||
        (registry.flags.yanked && !registry.flags.version)
      )
        continue;
      const latest = registry.info.version;
      const root = `https://github.com/${c.repo}`;
      for (const pr of c.prs.length ? c.prs : [undefined]) {
        const blocked = pr?.status.some(
          (s) => s === "Failed checks" || s === "Changes requested",
        );
        items.push({
          scope: `${p.n} · ${c.repo}${pr ? ` #${pr.num}` : ""}`,
          title: `${c.version ?? "?"} → ${latest}`,
          category: "downstream",
          priority: blocked ? "fix" : pr ? "watch" : "review",
          reason: [
            c.state,
            c.requires,
            ...(pr?.status ?? []),
            c.partial ? "PR lookup incomplete" : "",
          ]
            .filter(Boolean)
            .join(" · "),
          next: blocked
            ? "Check the failing jobs or requested changes."
            : pr
              ? "Follow the existing update until it lands."
              : c.state === "Unknown"
                ? "Verify the published version and consumer files."
                : c.state === "Outdated"
                  ? "Check for an existing update and refresh the lockfile."
                  : "Check for an existing update and review compatibility before changing the requirement.",
          href: pr ? `${root}/pull/${pr.num}` : `${root}/blob/HEAD/${c.path}`,
        });
      }
    }
    const base = `${gh}/python-${p.n}`;
    const pub = p.publication;
    if (registry.flags.review) {
      const metadata = registry.kind === "mismatch" && pub?.state !== "Version mismatch";
      items.push({
        scope: p.n,
        category: "publication",
        title: p.release ? `Publication · ${p.release}` : "Publication",
        reason: registry.label,
        priority:
          pub?.state === "Run failed" || pub?.state === "Missing artifacts"
            ? "fix"
            : "review",
        href:
          metadata || registry.flags.yanked
            ? `https://pypi.org/project/${encodeURIComponent(p.name)}/`
            : pub?.run
              ? `${base}/actions/runs/${pub.run}`
              : `${base}/releases`,
        next: registry.flags.yanked
          ? "Check the withdrawal reason before planning a replacement."
          : metadata
            ? "Compare published metadata with the wheel and the default branch."
            : "Compare the tag and release workflow with the files already on PyPI before retrying.",
      });
    }
    const [sha, , status] = p.history[0];
    const start = items.length;
    add(p.n, base, sha, status, p.prs, p.findings, p.triage);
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
    const signals = p.regressions ?? [];
    if (signals.length) {
      const summary = signals.map(regressionText).join(" · ");
      const existing = items
        .slice(start)
        .find((item) => item.category === "ci" || item.category === "coverage");
      const trend = `${import.meta.env?.BASE_URL ?? "/"}trends/?project=${encodeURIComponent(p.n)}&trend=${signals[0].metric}`;
      if (existing) {
        existing.reason += ` · ${summary}`;
        existing.trend = trend;
      } else
        items.push({
          scope: p.n,
          title: "Sustained regression",
          priority: "review",
          category: "regression",
          reason: summary,
          next: "Compare the last successful measurements and inspect the first affected commit.",
          href: trend,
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
    t?.triage,
  );
  const order = { fix: 0, review: 1, watch: 2 };
  return items.sort(
    (a, b) => order[a.priority] - order[b.priority] || a.scope.localeCompare(b.scope),
  );
}
