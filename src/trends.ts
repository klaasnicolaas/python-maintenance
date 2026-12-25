import { z } from "zod";

const count = z.number().int().nonnegative();
export const historySchema = z.record(
  z.iso.date(),
  z.strictObject({
    python: z.string().optional(),
    coverage: z.number().min(0).max(100).nullable(),
    tests: count.nullable(),
    ci: z.enum(["SUCCESS", "FAILURE", "ERROR", "PENDING", "EXPECTED", "UNKNOWN"]),
    stars: count,
    dependencies: z.string().array(),
  }),
);
export type Archive = z.infer<typeof historySchema>;
export const metrics = {
  coverage: "Coverage",
  tests: "Tests",
  ci: "CI",
  stars: "Stars",
  dependencies: "Dependencies",
};
export type Metric = keyof typeof metrics;
export const statuses = {
  SUCCESS: "Passed",
  FAILURE: "Failed",
  ERROR: "Error",
  PENDING: "Running",
  EXPECTED: "Pending",
  UNKNOWN: "Unknown",
};
export function shift(day: string, n: number) {
  return new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
}
export function series(rows: Archive, start: string, end: string) {
  const points = [];
  for (let date = start; date <= end; date = shift(date, 1)) {
    const row = rows[date];
    points.push({
      date,
      coverage: row?.coverage ?? null,
      tests: row?.tests ?? null,
      stars: row?.stars ?? null,
      dependencies: row?.dependencies.length ?? null,
      ci: row?.ci ?? null,
    });
  }
  return points;
}
export function changes(rows: Archive, start: string, end: string) {
  const dates = Object.keys(rows)
    .filter((day) => day <= end)
    .sort();
  return dates
    .flatMap((day, i) => {
      if (!i || day < start) return [];
      const before = rows[dates[i - 1]].dependencies,
        after = rows[day].dependencies;
      const added = after.filter((s) => !before.includes(s)),
        removed = before.filter((s) => !after.includes(s));
      const previousPython = rows[dates[i - 1]].python;
      const python = rows[day].python;
      const normalized = (spec: string) =>
        spec.replace(/\s/g, "").split(",").sort().join(",");
      if (previousPython && python && normalized(previousPython) !== normalized(python)) {
        removed.unshift(`Python: ${previousPython}`);
        added.unshift(`Python: ${python}`);
      }
      return added.length || removed.length
        ? [{ day, previous: dates[i - 1], added, removed }]
        : [];
    })
    .reverse();
}

export const regressionSchema = z.object({
  metric: z.enum(["coverage", "tests", "ci"]),
  kind: z.enum(["drop", "missing", "failed"]),
  days: z.number().int().min(2),
  baseline: z.number().nullable(),
  current: z.number().nullable(),
});
type Regression = z.infer<typeof regressionSchema>;
const baselineDays = 5;

function observation(row: Archive[string], metric: Regression["metric"]) {
  if (metric === "ci") {
    if (row.ci === "SUCCESS") return 1;
    if (row.ci === "ERROR" || row.ci === "FAILURE") return 0;
    return row.ci === "UNKNOWN" ? null : undefined;
  }
  return row.ci === "SUCCESS" ? row[metric] : undefined;
}

function dropped(metric: Regression["metric"], value: number, baseline: number) {
  if (metric === "ci") return value === 0;
  if (metric === "coverage") return baseline - value >= 2;
  return value === 0
    ? baseline > 0
    : baseline - value >= Math.max(2, Math.ceil(baseline / 10));
}

// A gap breaks the streak. Keep the original median throughout a sustained drop.
export function regressions(rows: Archive, end: string): Regression[] {
  const days = Object.keys(rows)
    .filter((day) => day <= end)
    .sort();
  if (days.at(-1) !== end || days.length < baselineDays + 2) return [];
  const signals: Regression[] = [];
  for (const metric of ["coverage", "tests", "ci"] as const) {
    let history: number[] = [];
    let streak = 0;
    let kind: Regression["kind"] | undefined;
    let baseline = 0;
    for (const [index, day] of days.entries()) {
      if (index && shift(day, -1) !== days[index - 1]) {
        history = [];
        streak = 0;
      }
      const value = observation(rows[day], metric);
      if (history.length === baselineDays) {
        baseline = [...history].sort((a, b) => a - b)[2];
        const problem =
          value === null
            ? "missing"
            : value !== undefined && dropped(metric, value, baseline)
              ? metric === "ci"
                ? "failed"
                : "drop"
              : undefined;
        if (problem) {
          streak = kind === problem ? streak + 1 : 1;
          kind = problem;
          continue;
        }
      }
      streak = 0;
      if (value == null || (metric === "ci" && value === 0)) history = [];
      else history = [...history, value].slice(-baselineDays);
    }
    if (streak >= 2 && kind)
      signals.push({
        metric,
        kind,
        days: streak,
        baseline: metric === "ci" ? null : baseline,
        current: metric === "ci" ? null : rows[end][metric],
      });
  }
  return signals;
}

export function regressionText(signal: Regression) {
  const { metric, days, kind, baseline, current } = signal;
  const unit = metric === "coverage" ? "%" : "";
  const description =
    kind === "drop"
      ? `${baseline}${unit} → ${current}${unit}`
      : kind === "failed"
        ? "failed"
        : "missing";
  return `${metrics[metric]} ${description} · ${days} days`;
}
