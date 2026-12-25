import { useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";

const text = z.coerce.string().max(256).optional().catch(undefined);
export const params = z.object({
  q: text,
  sort: text,
  project: text,
  registry: z
    .enum([
      "all",
      "review",
      "expected",
      "pending",
      "absent",
      "mismatch",
      "unknown",
      "yanked",
      "version",
      "python",
      "missing",
      "stats",
    ])
    .optional()
    .catch(undefined),
  release: z
    .enum([
      "publication",
      "recommended",
      "blocked",
      "review",
      "maintenance",
      "all",
      "source",
      "ahead",
      "identical",
      "new",
      "unknown",
      "pr",
      "draft",
      "local",
    ])
    .optional()
    .catch(undefined),
  until: z.iso.date().optional().catch(undefined),
  days: z.coerce
    .string()
    .pipe(z.enum(["7", "30", "90", "365"]))
    .optional()
    .catch(undefined),
  trend: z
    .enum(["coverage", "tests", "ci", "stars", "dependencies"])
    .optional()
    .catch(undefined),
  category: z
    .enum([
      "all",
      "pr",
      "issue",
      "downstream",
      "publication",
      "ci",
      "coverage",
      "regression",
      "audit",
    ])
    .optional()
    .catch(undefined),
  priority: z.enum(["all", "fix", "review", "watch"]).optional().catch(undefined),
  desc: z.boolean().optional().catch(undefined),
  filter: z
    .enum(["all", "cov", "pr", "ci", "extra", "high", "attention", "incomplete"])
    .optional()
    .catch(undefined),
  kind: z
    .enum(["all", "Runtime", "Development", "Optional", "diff"])
    .optional()
    .catch(undefined),
  order: z.enum(["recent", "old", "size"]).optional().catch(undefined),
  metric: z.enum(["tests", "deps", "stars"]).optional().catch(undefined),
  package: text,
  dependency: text,
  epic: z.number().int().positive().optional().catch(undefined),
  panel: z.enum(["ci", "info", "pulls", "codecov"]).optional().catch(undefined),
});
export type Search = z.output<typeof params>;
export function useFilters() {
  const state = useSearch({ from: "__root__" });
  const navigate = useNavigate();
  function update(patch: Search) {
    void navigate({
      to: "./",
      search: (prev) => ({ ...prev, ...patch }),
      replace: true,
      resetScroll: false,
    });
  }
  return {
    state,
    update,
    q: state.q ?? "",
    search: (q: string) => update({ q: q || undefined }),
  };
}
