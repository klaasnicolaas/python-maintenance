import { z } from "zod";
import { regressionSchema } from "./trends.ts";

const str = z.string(),
  num = z.number(),
  strings = str.array();
const pin = z.tuple([str, str]).nullable();
const run = z.object({ name: str, id: num.int().positive() });
const pulls = z
  .object({
    num,
    title: str,
    bot: z.boolean(),
    releasePR: z.boolean().optional(),
    signals: z
      .object({
        draft: z.boolean(),
        merge: str,
        review: str.nullable(),
        unresolved: num,
        moreThreads: z.boolean(),
        checks: str.nullable(),
        incomplete: z.boolean(),
        failed: run.array(),
        required: run.array(),
        expired: run.array().optional(),
      })
      .optional(),
  })
  .array();
const count = num.int().nonnegative().nullable();
const registry = z.discriminatedUnion("status", [
  z.object({ status: z.enum(["unavailable", "unverified", "not_found"]) }),
  z.object({
    status: z.literal("verified"),
    version: str,
    requires: str.nullable(),
    python: strings,
    downloads: z
      .object({ fetched: z.iso.date(), day: count, week: count, month: count })
      .optional(),
  }),
]);
const triage = z
  .object({
    items: z
      .object({
        num: z.number().int().positive(),
        title: str,
        kind: z.enum([
          "bug",
          "active",
          "urgent",
          "first",
          "followup",
          "review",
          "unknown",
          "waiting",
          "feature",
          "backlog",
          "answered",
        ]),
      })
      .array(),
    partial: z.boolean(),
  })
  .optional();
const pack = z.object({
  regressions: regressionSchema.array().optional(),
  triage,
  consumers: z
    .array(
      z.object({
        repo: str,
        path: str,
        state: z.enum(["Adopted", "Unsupported", "Outdated", "Unknown"]),
        version: str.optional(),
        requires: str.optional(),
        partial: z.boolean().optional(),
        prs: z.array(z.object({ num: num.int().positive(), status: strings })),
      }),
    )
    .optional(),
  pypi: registry.optional().catch(undefined),
  repositoryId: z.string().regex(/^[a-zA-Z0-9_=-]+$/),
  n: str,
  name: str,
  desc: str,
  stars: num,
  issues: num,
  release: str,
  publication: z
    .object({
      state: z.enum([
        "Published",
        "Artifacts only",
        "Running",
        "Delayed",
        "Propagating",
        "Run failed",
        "Yanked",
        "Missing artifacts",
        "Version mismatch",
        "Unknown",
      ]),
      files: z.array(z.enum(["wheel", "sdist"])).nullable(),
      run: num.int().positive().optional(),
    })
    .optional(),
  validation: z
    .union([
      z.object({ state: z.literal("Expired") }),
      z.object({
        state: z.enum(["Passed", "Failed", "Contract only"]),
        version: str,
        scope: str,
      }),
    ])
    .optional(),
  audit: z
    .object({
      files: strings,
      removed: strings,
      added: strings,
      python: str.nullable(),
      status: z.enum(["recommended", "blocked", "review", "maintenance"]).optional(),
      reason: str.optional(),
    })
    .optional()
    .catch(undefined),
  comparison: z.object({
    base: str.nullable(),
    head: str,
    state: z.enum(["ahead", "behind", "identical", "diverged", "unknown", "new"]),
    ahead: num.int().nonnegative().nullable(),
    sourceFiles: num.int().nonnegative().nullable(),
    partial: z.boolean(),
    commits: z.tuple([str, str]).array(),
  }),
  drafter: z.object({ id: num.int().positive(), status: str }).nullable(),
  date: str,
  py: str,
  pin: str,
  matrix: strings,
  cov: num.nullable(),
  tests: num.nullable(),
  job: z.string().startsWith("https://github.com/").or(z.literal("")).nullable(),
  min: num,
  deps: strings,
  dev: strings,
  optional: z.record(str, strings),
  history: z.tuple([str, str, str, str]).array().min(1),
  codecov: pin,
  findings: strings,
  prs: pulls,
});
const epic = z.object({
  id: num,
  title: str,
  open: z.boolean(),
  date: str,
  total: num,
  done: num,
  links: z.tuple([str, num]).array(),
});
export const snapshot = z.object({
  updated: str,
  auditDate: str,
  epicUpdated: str.optional(),
  pins: z
    .array(
      z.object({
        name: str,
        expected: str,
        source: str,
        issues: z.array(
          z.object({
            package: str,
            path: str,
            source: str,
            actual: str,
            prs: z.array(num.int().positive()),
            incomplete: z.boolean(),
          }),
        ),
      }),
    )
    .optional(),
  baseline: z.record(str, str),
  codecov: pin,
  templateFindings: strings,
  template: z.object({ prs: pulls, sha: str, checks: str, triage }).optional(),
  inventoryReview: z
    .array(
      z.object({
        name: str,
        repo: str.regex(/^[a-zA-Z0-9._-]+$/).optional(),
        status: z.enum([
          "Unverified",
          "Missing",
          "Replaced",
          "Archived",
          "Renamed",
          "Metadata",
          "Candidate",
        ]),
      }),
    )
    .optional(),
  packs: pack.array().min(1),
  epics: epic.array(),
});
export type Pack = z.infer<typeof pack>;
export type Commit = Pack["history"][number];
export type Epic = z.infer<typeof epic>;
export type Snapshot = z.infer<typeof snapshot>;
