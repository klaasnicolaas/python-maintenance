import { z } from "zod";

const count = z.number().int().nonnegative();
export const historySchema = z.record(
  z.iso.date(),
  z.strictObject({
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
      return added.length || removed.length
        ? [{ day, previous: dates[i - 1], added, removed }]
        : [];
    })
    .reverse();
}
