import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { classify, guidance } from "../src/releases";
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
  const report = page.getByRole("button", { name: "Generate a local report" });
  await report.click();
  await expect(page.getByText(/python3 drafts.py/)).toBeVisible();
  await report.click();
  await expect(report).toHaveAttribute("aria-expanded", "false");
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
  for (const p of d.packs) {
    p.prs = [];
    p.publication = undefined;
    p.validation = undefined;
  }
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
  const report = {
    warnings: { [`python-${second.n}`]: { duplicates: 1, outdated: 2, unknown: 0 } },
    generated: d.updated,
    counts: { [`python-${second.n}`]: 3 },
  };
  await page.getByLabel("Load local draft counts").setInputFiles({
    name: "drafts.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(report)),
  });
  await expect(page.getByText("1 duplicate · 2 outdated")).toBeVisible();
  await expect(page.getByText("3 local drafts", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText("Load a report below to view local drafts.")).toBeVisible();
});

test("review metadata-only changes and filter by decision", async ({
  page,
  request,
}, info) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  for (const p of d.packs) {
    p.publication = undefined;
    p.validation = undefined;
  }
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

test("failed publication blocks an identical tag, a pending upload can recover", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.comparison.state = "identical";
  p.comparison.base = p.comparison.head;
  p.audit = undefined;
  p.release = "v2.0.0";
  p.pypi = { status: "verified", version: "2.0.0", requires: p.py, python: [] };
  p.publication = { run: 42, files: [], state: "Run failed" };
  p.validation = { state: "Expired" };
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("actions/?category=publication");
  await expect(page.locator("article a")).toHaveAttribute("href", /actions\/runs\/42$/);
  await page.goto(`releases/?project=${p.n}`);
  await expect(page.getByRole("button", { name: "Release blocked 1" })).toBeVisible();
  await expect(page.getByText("Downstream · Revalidate this commit")).toBeVisible();
  p.publication.state = "Propagating";
  await page.reload();
  await expect(page.getByRole("button", { name: "Review changes 1" })).toBeVisible();
  p.publication.state = "Published";
  p.publication.files = ["wheel", "sdist"];
  p.validation = { state: "Passed", scope: "Collector", version: "2.0.0" };
  await page.reload();
  await expect(page.getByRole("button", { name: "Up to date 1" })).toBeVisible();
  await expect(page.getByText("Passed · Collector · 2.0.0")).toBeVisible();
  await page.goto("actions/?category=publication");
  await expect(page.locator("article")).toHaveCount(0);
});

test("version options and stale evidence follow the reviewed head", async ({
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  p.publication = { files: ["wheel", "sdist"], state: "Published" };
  p.release = "v1.2.3";
  p.pypi = { status: "verified", version: "1.2.3", requires: null, python: [] };
  p.comparison = { ...p.comparison, state: "ahead", sourceFiles: 1, partial: false };
  p.history[0][2] = "SUCCESS";
  p.audit = {
    files: ["client.py"],
    added: [],
    removed: [],
    python: null,
    status: "recommended",
  };
  p.validation = { state: "Expired" };
  expect(guidance(p)).toBe("Fix 1.2.4 · Feature 1.3.0 · Breaking 2.0.0");
  expect(classify(p).flags.review).toBe(true);
  p.validation = { state: "Failed", scope: "Collector", version: "1.3.0" };
  expect(classify(p).flags.blocked).toBe(true);
  p.validation.state = "Passed";
  expect(guidance(p)).toBe("Candidate · 1.3.0");
  expect(classify(p).flags.recommended).toBe(true);
});
