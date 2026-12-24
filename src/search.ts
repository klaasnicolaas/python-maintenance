import { useNavigate, useSearch } from "@tanstack/react-router";
import { z } from "zod";

const text = z.coerce.string().max(256).optional().catch(undefined);
export const params = z.object({
  q: text,
  sort: text,
  category: z.enum(["all", "pr", "ci", "coverage", "audit"]).optional().catch(undefined),
  priority: z.enum(["all", "fix", "review", "watch"]).optional().catch(undefined),
  desc: z.boolean().optional().catch(undefined),
  filter: z.enum(["all", "cov", "pr", "ci", "extra", "high"]).optional().catch(undefined),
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
