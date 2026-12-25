import { z } from "zod";
import { distribution } from "./pypi";
import type { Pack } from "./schema";
export const reportSchema = z.strictObject({
  warnings: z
    .record(
      z.string().regex(/^python-[a-z0-9-]+$/),
      z.strictObject({
        duplicates: z.number().int().nonnegative(),
        outdated: z.number().int().nonnegative(),
        unknown: z.number().int().nonnegative(),
      }),
    )
    .optional(),
  generated: z.iso.datetime({ offset: true }),
  counts: z.record(
    z.string().regex(/^python-[a-z0-9-]+$/),
    z.number().int().nonnegative().nullable(),
  ),
});
export type Report = z.infer<typeof reportSchema>;
export const filters = {
  all: "All packages",
  publication: "Publication checks",
  recommended: "Release recommended",
  blocked: "Release blocked",
  review: "Review changes",
  maintenance: "Maintenance only",
  source: "Source changes",
  ahead: "Ahead of tag",
  identical: "Up to date",
  new: "No release",
  unknown: "Check comparison",
  pr: "Open release PRs",
  draft: "Draft release PRs",
  local: "Local release drafts",
};
const decisions = {
  recommended: { priority: 0, label: "Recommended" },
  blocked: { priority: 1, label: "Blocked" },
  review: { priority: 2, label: "Review" },
  maintenance: { priority: 3, label: "Maintenance" },
  identical: { priority: 4, label: "Up to date" },
} as const;
function decision(p: Pack): { status: keyof typeof decisions; reason: string } {
  const d = p.comparison;
  const publication = p.publication?.state;
  if (publication === "Yanked")
    return { status: "blocked", reason: "The tagged release was yanked on PyPI." };
  if (
    publication === "Run failed" ||
    publication === "Missing artifacts" ||
    p.validation?.state === "Failed"
  )
    return {
      status: "blocked",
      reason:
        p.validation?.state === "Failed"
          ? "Downstream validation failed."
          : publication === "Run failed"
            ? "Publication workflow failed."
            : "Missing PyPI artifacts.",
    };
  if (publication && publication !== "Published" && publication !== "Artifacts only")
    return { status: "review", reason: `Publication · ${publication}` };
  const registry = distribution(p);
  if (
    publication &&
    registry.flags.mismatch &&
    (d.state === "identical" ||
      (d.state === "ahead" &&
        p.history[0][2] === "SUCCESS" &&
        p.audit?.status !== "blocked"))
  )
    return { status: "review", reason: `PyPI · ${registry.label}` };
  if (d.state === "identical") return { status: "identical", reason: "" };
  if (d.state !== "ahead" || d.partial || d.sourceFiles == null)
    return { status: "review", reason: "Verify release history." };
  if (["FAILURE", "ERROR"].includes(p.history[0][2]))
    return { status: "blocked", reason: "Default branch checks failed." };
  if (p.pypi?.status !== "verified" || p.pypi.version !== p.release.replace(/^v/i, ""))
    return { status: "review", reason: "Verify the PyPI release." };
  if (!p.audit) return { status: "review", reason: "Wheel comparison unavailable." };
  if (p.audit.status === "recommended" && p.validation?.state === "Expired")
    return { status: "review", reason: "Revalidate the current commit." };
  if (p.audit.status === "recommended" && p.history[0][2] !== "SUCCESS")
    return { status: "review", reason: "Awaiting successful checks." };
  return {
    status: p.audit.status ?? "review",
    reason: p.audit.reason ?? (p.audit.status ? "" : "New package changes need review."),
  };
}
export function guidance(p: Pack) {
  if (p.comparison.state !== "ahead" || p.audit?.status === "maintenance") return;
  if (p.validation && p.validation.state !== "Expired")
    return `Candidate · ${p.validation.version}`;
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(p.release);
  if (!match) return "Review the next version";
  const [, major, minor, patch] = match.map(Number);
  return `Fix ${major}.${minor}.${patch + 1} · Feature ${major}.${minor + 1}.0 · Breaking ${major + 1}.0.0`;
}
export function classify(p: Pack, report?: Report) {
  const diff = p.comparison;
  const pulls = p.prs.filter((pr) => pr.releasePR);
  const local = report?.counts[`python-${p.n}`];
  const { status, reason } = decision(p);
  const flags = {
    publication: !!p.publication && p.publication.state !== "Published",
    recommended: status === "recommended",
    blocked: status === "blocked",
    review: status === "review",
    maintenance: status === "maintenance",
    all: true,
    source: (diff.sourceFiles ?? 0) > 0,
    ahead: (diff.ahead ?? 0) > 0,
    identical: status === "identical",
    new: diff.state === "new",
    unknown:
      ["unknown", "diverged", "behind"].includes(diff.state) ||
      diff.partial ||
      (diff.state === "ahead" && diff.sourceFiles == null),
    pr: pulls.some((pr) => !pr.signals?.draft),
    draft: pulls.some((pr) => pr.signals?.draft),
    local: (local ?? 0) > 0,
  };
  const { priority, label: decisionLabel } = decisions[status];
  const label = flags.blocked
    ? decisionLabel
    : {
        new: "No release",
        unknown: "Unavailable",
        behind: "Branch behind",
        diverged: "Diverged",
        identical: decisionLabel,
        ahead: flags.unknown && !flags.source ? "Check files" : decisionLabel,
      }[diff.state];
  const info = report?.warnings?.[`python-${p.n}`];
  const warnings = [
    info?.duplicates && `${info.duplicates} duplicate`,
    info?.outdated && `${info.outdated} outdated`,
    info?.unknown && `${info.unknown} unverified`,
  ]
    .filter(Boolean)
    .join(" · ");
  return { p, pulls, flags, label, local, warnings, reason, priority };
}
