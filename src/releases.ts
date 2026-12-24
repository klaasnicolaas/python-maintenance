import { z } from "zod";
import type { Pack } from "./schema";
export const reportSchema = z.strictObject({
  generated: z.iso.datetime({ offset: true }),
  counts: z.record(
    z.string().regex(/^python-[a-z0-9-]+$/),
    z.number().int().nonnegative().nullable(),
  ),
});
export type Report = z.infer<typeof reportSchema>;
export const filters = {
  all: "All packages",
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
function decision(p: Pack) {
  const d = p.comparison;
  if (d.state === "identical") return { status: "maintenance", reason: "" };
  if (d.state !== "ahead" || d.partial || d.sourceFiles == null)
    return { status: "review", reason: "Verify release history." };
  if (["FAILURE", "ERROR"].includes(p.history[0][2]))
    return { status: "blocked", reason: "Default branch checks failed." };
  if (p.pypi?.status !== "verified" || p.pypi.version !== p.release.replace(/^v/i, ""))
    return { status: "review", reason: "Verify the PyPI release." };
  if (!p.audit) return { status: "review", reason: "Wheel comparison unavailable." };
  if (p.audit.status === "recommended" && p.history[0][2] !== "SUCCESS")
    return { status: "review", reason: "Awaiting successful checks." };
  return {
    status: p.audit.status ?? "review",
    reason: p.audit.reason ?? (p.audit.status ? "" : "New package changes need review."),
  };
}
export function classify(p: Pack, report?: Report) {
  const diff = p.comparison;
  const pulls = p.prs.filter((pr) => pr.releasePR);
  const local = report?.counts[`python-${p.n}`];
  const { status, reason } = decision(p);
  const flags = {
    recommended: status === "recommended",
    blocked: status === "blocked",
    review: status === "review",
    maintenance: status === "maintenance",
    all: true,
    source: (diff.sourceFiles ?? 0) > 0,
    ahead: (diff.ahead ?? 0) > 0,
    identical: diff.state === "identical",
    new: diff.state === "new",
    unknown:
      ["unknown", "diverged", "behind"].includes(diff.state) ||
      diff.partial ||
      (diff.state === "ahead" && diff.sourceFiles == null),
    pr: pulls.some((pr) => !pr.signals?.draft),
    draft: pulls.some((pr) => pr.signals?.draft),
    local: (local ?? 0) > 0,
  };
  const label = {
    new: "No release",
    unknown: "Unavailable",
    behind: "Branch behind",
    diverged: "Diverged",
    identical: "Up to date",
    ahead: flags.source
      ? "Source changes"
      : diff.partial || diff.sourceFiles == null
        ? "Check files"
        : "Other changes",
  }[diff.state];
  const priority = flags.recommended ? 0 : flags.blocked ? 1 : flags.review ? 2 : 3;
  const badge =
    diff.state === "ahead" && !flags.unknown
      ? ["Recommended", "Blocked", "Review", "Maintenance"][priority]
      : label;
  return { p, pulls, flags, label: badge, local, reason, priority };
}
