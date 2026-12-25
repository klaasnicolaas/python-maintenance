import { expect, test } from "@playwright/test";
import { snapshot } from "../src/schema";
import { type Archive, changes, regressions, series, shift } from "../src/trends";

test("distinguish zero, absent days and changes in dependency pins", () => {
  const row = {
    tests: 0,
    coverage: null,
    stars: 0,
    ci: "UNKNOWN",
    dependencies: ["dev: pytest==8"],
  } as const;
  const rows: Archive = {
    "2026-03-28": { ...row, dependencies: [...row.dependencies] },
    "2026-03-30": { ...row, dependencies: ["dev: pytest==9"], coverage: 0 },
  };
  const points = series(rows, "2026-03-28", "2026-03-30");
  expect(points.map((p) => p.tests)).toEqual([0, null, 0]);
  expect(points.map((p) => p.coverage)).toEqual([null, null, 0]);
  expect(changes(rows, "2026-03-30", "2026-03-30")).toEqual([
    {
      day: "2026-03-30",
      previous: "2026-03-28",
      added: ["dev: pytest==9"],
      removed: ["dev: pytest==8"],
    },
  ]);
});

test("select a package, change metric and reload a dated link", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const pack = d.packs[1],
    today = d.updated.slice(0, 10);
  const row = {
    tests: 0,
    coverage: null,
    stars: 0,
    ci: "SUCCESS",
    dependencies: ["dev: pytest==8"],
  };
  await page.route("**/history/*.json*", (r) =>
    r.fulfill({
      json: {
        [shift(today, -2)]: row,
        [today]: {
          ...row,
          ci: "FAILURE",
          tests: 4,
          coverage: 100,
          dependencies: ["dev: pytest==9"],
        },
      },
    }),
  );
  await page.goto("trends/");
  await page.getByRole("combobox", { name: "Package" }).click();
  await page.getByRole("option", { name: pack.n, exact: true }).click();
  await page.getByRole("combobox", { name: "Period" }).click();
  await page.getByRole("option", { name: "7 days", exact: true }).click();
  await page.getByRole("button", { name: "Dependencies 1" }).click();
  await expect(page.getByText("Added · dev: pytest==9")).toBeVisible();
  await expect(page).toHaveURL(/trend=dependencies/);
  await page.reload();
  await expect(page.getByText(`Dependencies · ${pack.n}`, { exact: true })).toBeVisible();
  await expect(page.getByText(/2 of 7 days recorded/)).toBeVisible();
  await page.getByRole("button", { name: "CI Failed" }).click();
  await expect(page.getByRole("img", { name: "Daily CI results" })).toBeVisible();
  await page.getByLabel("Ending on").fill(shift(today, -1));
  await expect(page.getByRole("button", { name: "CI Passed" })).toBeVisible();
  await page.getByLabel("Ending on").fill(shift(today, -4));
  await expect(page.getByText("No measurements", { exact: true })).toBeVisible();
});

type Reading = Archive[string];
function sample(end: string, change: Partial<Reading>, days = 7): Archive {
  const rows: Archive = {};
  for (let i = days - 1; i >= 0; i--)
    rows[shift(end, -i)] = {
      tests: 50,
      coverage: 100,
      ci: "SUCCESS",
      stars: 0,
      python: ">=3.12",
      dependencies: ["runtime: demo>=1"],
      ...(i < 2 ? change : {}),
    };
  return rows;
}

test("hold a median baseline, ignore noise and clear on recovery", () => {
  const end = "2026-03-30";
  const rows = sample(end, { tests: 45, coverage: 98 });
  expect(regressions(sample(end, { tests: 0 }, 6), end)).toEqual([]);
  expect(regressions(rows, shift(end, -1))).toEqual([]);
  expect(regressions(sample(end, { tests: 46, coverage: 98.1 }), end)).toEqual([]);
  rows[shift(end, -4)].tests = 2;
  expect(regressions(rows, end)).toEqual([
    { metric: "coverage", kind: "drop", days: 2, baseline: 100, current: 98 },
    { metric: "tests", kind: "drop", days: 2, baseline: 50, current: 45 },
  ]);
  for (let i = 1; i <= 8; i++) rows[shift(end, i)] = rows[end];
  expect(regressions(rows, shift(end, 8)).map((r) => r.days)).toEqual([10, 10]);
  rows[shift(end, 9)] = rows[shift(end, -3)];
  expect(regressions(rows, shift(end, 9))).toEqual([]);
  expect(regressions(rows, end)).toHaveLength(2);
});

test("distinguish gaps, recorded missing metrics, CI states and zero", () => {
  const end = "2026-03-30";
  const rows = sample(end, { tests: 0, coverage: 0 });
  expect(regressions(rows, end).map((r) => r.current)).toEqual([0, 0]);
  delete rows[shift(end, -1)];
  expect(regressions(rows, end)).toEqual([]);
  expect(
    regressions(sample(end, { tests: null, coverage: null }), end).map((r) => r.kind),
  ).toEqual(["missing", "missing"]);
  for (const ci of ["UNKNOWN", "FAILURE", "ERROR", "PENDING", "EXPECTED"] as const) {
    const archive = sample(end, { ci, coverage: null, tests: null });
    const result = regressions(archive, end);
    if (ci === "EXPECTED" || ci === "PENDING") expect(result).toEqual([]);
    else
      expect(result).toEqual([
        {
          metric: "ci",
          days: 2,
          baseline: null,
          current: null,
          kind: ci === "UNKNOWN" ? "missing" : "failed",
        },
      ]);
    archive[shift(end, 1)] = archive[shift(end, -4)];
    expect(regressions(archive, shift(end, 1))).toEqual([]);
  }
  for (const row of Object.values(rows)) row.tests = 0;
  rows[shift(end, -1)] = rows[end];
  expect(regressions(rows, end).some((s) => s.metric === "tests")).toBe(false);
});

test("legacy archive rows do not invent Python changes", () => {
  const day = "2026-03-30";
  const rows = sample(day, {});
  delete rows[shift(day, -2)].python;
  rows[shift(day, -1)].python = ">=3.12, <4";
  rows[day].python = "<4,>=3.12";
  expect(changes(rows, shift(day, -6), day)).toEqual([]);
});

test("link a sustained drop and highlight Python and runtime changes once", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0],
    end = d.updated.slice(0, 10);
  d.packs = [p];
  p.cov = 100;
  p.tests = 40;
  p.history[0][2] = "SUCCESS";
  const rows = sample(end, {
    tests: 40,
    python: ">=3.13",
    dependencies: ["runtime: demo>=2"],
  });
  p.regressions = regressions(rows, end);
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.route("**/history/*.json*", (r) => r.fulfill({ json: rows }));
  await page.goto("actions/?category=regression");
  await expect(page.locator("article")).toHaveCount(1);
  const href = await page.getByRole("link", { name: "View trend" }).getAttribute("href");
  expect(href).toContain(`trends/?project=${p.n}&trend=tests`);
  p.cov = 0;
  p.regressions = regressions(sample(end, { coverage: 0, tests: 40 }), end);
  await page.reload();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText("Test coverage");
  await page.getByRole("button", { name: "Next step" }).click();
  await expect(page.getByRole("link", { name: "View trend" })).toHaveAttribute(
    "href",
    /trend=coverage/,
  );
  await page.goto(href ?? "");
  await expect(
    page.getByRole("button", { name: "Tests 50 → 40 · 2 days" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Runtime or Python changes · 1" }).click();
  await expect(page.getByText("Added · Python: >=3.13")).toBeVisible();
  await expect(page.getByText("Removed · runtime: demo>=1")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
});
