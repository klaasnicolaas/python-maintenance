import { expect, test } from "@playwright/test";
import { snapshot } from "../src/schema";
import { type Archive, changes, series, shift } from "../src/trends";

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
