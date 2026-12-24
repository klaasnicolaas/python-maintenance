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
  source: "Source changes",
  ahead: "Ahead of tag",
  identical: "Up to date",
  new: "No release",
  unknown: "Check comparison",
  pr: "Open release PRs",
  draft: "Draft release PRs",
  local: "Local release drafts",
};
export function classify(p: Pack, report?: Report) {
  const diff = p.comparison;
  const pulls = p.prs.filter((pr) => pr.releasePR);
  const local = report?.counts[`python-${p.n}`];
  const flags = {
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
  return { p, pulls, flags, label, local };
}
