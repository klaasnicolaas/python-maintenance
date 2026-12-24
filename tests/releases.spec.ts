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
  await expect(page.getByText("Up to date", { exact: true })).toBeVisible();
  await expect(page.getByText("Unavailable", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Draft release PRs/ }).click();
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
