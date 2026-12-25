import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { snapshot } from "../src/schema";

test("footer meets the viewport on short pages and follows long content", async ({
  page,
}, info) => {
  await page.goto("packages/?q=no-match-pyfleet");
  await expect(page.getByText("No results")).toBeVisible();
  const footer = page.getByRole("contentinfo");
  await expect(footer).toBeInViewport();
  const bottom = () =>
    footer.evaluate((el) => Math.abs(el.getBoundingClientRect().bottom - innerHeight));
  await expect.poll(bottom).toBeLessThan(2);
  await page.screenshot({ path: info.outputPath("short.png") });
  await page.goto("releases/");
  await expect(page.locator("h1")).toHaveText("Releases");
  await expect(footer).not.toBeInViewport();
  await footer.scrollIntoViewIfNeeded();
  const mainBottom = await page
    .locator("main")
    .evaluate((el) => el.getBoundingClientRect().bottom);
  const footerTop = await footer.evaluate((el) => el.getBoundingClientRect().top);
  expect(mainBottom).toBeLessThanOrEqual(footerTop + 1);
  await expect.poll(bottom).toBeLessThan(2);
});

test("compare published refs and keep release draft counts local", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const [first, second, third, fourth] = d.packs;
  d.packs = [first, second, third, fourth];
  for (const p of d.packs) p.prs = [];
  const diff = first.comparison;
  first.comparison = {
    ...diff,
    base: "abc",
    head: "def",
    commits: [],
    state: "ahead",
    ahead: 2,
    sourceFiles: 1,
    partial: false,
  };
  second.comparison = {
    ...diff,
    base: "def",
    head: "def",
    state: "identical",
    commits: [],
    ahead: 0,
    sourceFiles: null,
  };
  third.release = "";
  third.comparison = {
    ...diff,
    state: "new",
    base: null,
    ahead: null,
    sourceFiles: null,
    commits: [],
  };
  fourth.comparison = { ...third.comparison, state: "unknown" };
  const signals = {
    merge: "UNKNOWN",
    draft: false,
    moreThreads: false,
    unresolved: 0,
    review: null,
    checks: null,
    failed: [],
    required: [],
    incomplete: false,
  };
  const pr = { num: 42, title: "Release 2.0", releasePR: true, bot: false, signals };
  first.prs = [pr, { ...pr, num: 43, signals: { ...signals, draft: true } }];
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("releases/");
  await expect(page.getByText("No release", { exact: true })).toBeVisible();
  await expect(
    page.locator('[data-slot="badge"]').filter({ hasText: "Up to date" }),
  ).toBeVisible();
  await expect(page.getByText("Unavailable", { exact: true })).toBeVisible();
  await page.getByRole("combobox", { name: "Release status" }).click();
  await page.getByRole("option", { name: "Draft release PRs" }).click();
  await page.getByText(first.n, { exact: true }).click();
  await expect(page).toHaveURL(/project=/);
  await page.reload();
  await expect(page.getByText("Compare commits")).toHaveAttribute(
    "href",
    /compare\/abc\.\.\.def$/,
  );
  await expect(page.getByText(/Draft release PR #43/)).toBeVisible();
  await expect(page.getByText(/Open release PR #42/)).toBeVisible();
  const report = { generated: d.updated, counts: { [`python-${second.n}`]: 3 } };
  await page.getByLabel("Load local draft counts").setInputFiles({
    name: "drafts.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(report)),
  });
  await expect(page.getByText("3 local drafts", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Load a report below to view local drafts.")).toBeVisible();
});

test("review metadata-only changes and filter by decision", async ({
  page,
  request,
}, info) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const current = d.packs[4];
  current.comparison = {
    state: "identical",
    base: "def",
    head: "def",
    partial: false,
    sourceFiles: 0,
    ahead: 0,
    commits: [],
  };
  d.packs = d.packs.slice(0, 4);
  for (const [index, p] of d.packs.entries()) {
    p.comparison = {
      state: "ahead",
      base: "abc",
      head: "def",
      partial: false,
      sourceFiles: 0,
      ahead: 1,
      commits: [],
    };
    p.history[0][2] = "SUCCESS";
    p.release = "v1";
    p.pypi = { status: "verified", version: "1", requires: ">=3.12", python: [] };
    p.audit = {
      files: [],
      removed: ["pytz"],
      added: ["tzdata"],
      python: ">=3.12",
      status: (["recommended", "recommended", undefined, "maintenance"] as const)[index],
    };
  }
  d.packs.push(current);
  d.packs[1].history[0][2] = "FAILURE";
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("releases/");
  for (const name of [
    "Release recommended",
    "Release blocked",
    "Review changes",
    "Maintenance only",
    "Up to date",
  ]) {
    await expect(page.getByRole("button", { name: `${name} 1` })).toBeVisible();
  }
  await expect(page.getByText("Blocked", { exact: true })).toBeVisible();
  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await page.getByLabel("Toggle colour theme").click();
    const result = await new AxeBuilder({ page })
      .include('[data-slot="badge"]')
      .withRules(["color-contrast"])
      .analyze();
    expect(result.violations).toEqual([]);
  }
  await page.getByRole("button", { name: "Up to date 1" }).click();
  await expect(page.getByText(current.n, { exact: true })).toBeVisible();
  await expect(page.getByText(d.packs[3].n, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Maintenance only 1" }).click();
  await expect(page.getByText(d.packs[3].n, { exact: true })).toBeVisible();
  await expect(page.getByText(current.n, { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: /Release recommended/ }).click();
  await expect(page).toHaveURL(/release=recommended/);
  await page.getByText(d.packs[0].n, { exact: true }).click();
  await expect(page.getByText("Package files · Identical")).toBeVisible();
  await expect(page.getByText("tzdata", { exact: true })).toBeVisible();
  await expect(page.getByText("pytz", { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.screenshot({ path: info.outputPath("decision.png") });
});
