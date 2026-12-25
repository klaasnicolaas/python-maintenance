import { expect, test } from "@playwright/test";
import { buildQueue } from "../src/actions";
import { snapshot } from "../src/schema";

test("group PR blockers and keep the action URL shareable", async ({ page, request }) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.triage = undefined;
  d.template = { sha: "abc", checks: "SUCCESS", prs: [] };
  d.templateFindings = [];
  p.history[0][2] = "SUCCESS";
  p.findings = [];
  p.cov = 100;
  p.prs = [];
  await page.route("**/data.json", (route) => route.fulfill({ json: d }));
  await page.goto("actions/");
  await expect(page.getByText("No open actions")).toBeVisible();
  p.prs = [
    {
      num: 42,
      title: "Improve request handling",
      bot: false,
      signals: {
        merge: "BLOCKED",
        draft: false,
        moreThreads: false,
        unresolved: 1,
        review: "CHANGES_REQUESTED",
        checks: "SUCCESS",
        failed: [{ name: "Testing", id: 12 }],
        required: [],
        incomplete: false,
      },
    },
  ];
  d.templateFindings = ["Review workflow permissions"];
  await page.goto("./");
  await page.getByText("Action Center · 2", { exact: true }).click();
  await expect(page.locator("article")).toHaveCount(2);
  await page.getByRole("button", { name: /Needs attention/ }).click();
  await page.getByRole("searchbox").fill("Testing");
  await expect(page).toHaveURL(/q=Testing/);
  await page.reload();
  await expect(page.locator("article")).toHaveCount(1);
  await expect(page.locator("article")).toContainText(
    "Merge blocked · Changes requested · 1 unresolved thread · 1 failed workflow",
  );
  const step = page.getByText(/Follow up on the requested changes/);
  await expect(step).toBeHidden();
  await page.getByRole("button", { name: "Next step · 1 check" }).click();
  await expect(step).toBeVisible();
  await expect(page.getByRole("link", { name: /Failed Testing/ })).toHaveAttribute(
    "href",
    /actions\/runs\/12$/,
  );
  await page.getByRole("searchbox").fill("nothing matches");
  await page.getByText("Clear filters").click();
  await expect(page.locator("article")).toHaveCount(2);
});

test("distinguish missing measurements, failed CI, low coverage and incomplete PR data", async ({
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.triage = undefined;
  d.template = { sha: "abc", checks: "SUCCESS", prs: [] };
  d.templateFindings = [];
  p.findings = [];
  p.prs = [{ title: "Test", num: 1, bot: false }];
  p.history[0][2] = "SUCCESS";
  p.cov = null;
  const queue = () => buildQueue(d, "https://github.com/klaasnicolaas");
  expect(queue().map((x) => x.reason)).toEqual([
    "Measurement unavailable",
    "Incomplete PR data · No check results",
  ]);
  p.history[0][2] = "FAILURE";
  expect(queue().map((x) => x.category)).toEqual(["ci", "pr"]);
  p.cov = 0;
  expect(queue().map((x) => x.category)).toEqual(["ci", "coverage", "pr"]);
});

test("expired approvals preserve workflow links and separate real failures", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.triage = undefined;
  const signals = {
    draft: false,
    merge: "BLOCKED",
    review: null,
    unresolved: 0,
    moreThreads: false,
    checks: "SUCCESS",
    incomplete: false,
    failed: [] as { id: number; name: string }[],
    required: [],
    expired: [{ id: 44, name: "Testing" }],
  };
  p.prs = [{ num: 42, title: "Update", bot: false, signals }];
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("actions/?category=pr");
  const item = page.getByRole("article");
  await expect(item).toContainText("1 likely expired approval (0 jobs)");
  await expect(item).not.toContainText(/failed workflow|Checks failed/);
  await item.getByRole("button", { name: /Next step/ }).click();
  await expect(item).toContainText("Update the PR branch");
  await expect(
    item.getByRole("link", { name: /Likely expired approval Testing/ }),
  ).toHaveAttribute("href", /actions\/runs\/44$/);
  signals.failed.push({ id: 45, name: "Linting" });
  const row = buildQueue(d, "https://github.com/klaasnicolaas").find(
    (r) => r.category === "pr",
  );
  expect(row?.reason).toContain("1 failed workflow");
  expect(row?.reason).toContain("1 likely expired approval");
});

test("filter public issues and preserve links across refresh", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.triage = {
    items: [
      { num: 42, title: "Meter timeout", kind: "bug" },
      { num: 43, title: "Support request", kind: "first" },
      { num: 44, title: "Idea", kind: "feature" },
    ],
    partial: false,
  };
  d.template = {
    sha: "abc",
    checks: "SUCCESS",
    prs: [],
    triage: {
      items: [{ num: 7, title: "More details", kind: "waiting" }],
      partial: true,
    },
  };
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("actions/");
  await page.getByRole("combobox", { name: "Action type" }).click();
  await page.getByRole("option", { name: "Issues", exact: true }).click();
  await expect(page).toHaveURL(/category=issue/);
  await page.reload();
  await expect(page.getByRole("article")).toHaveCount(5);
  const row = (title: string) => page.getByRole("article").filter({ hasText: title });
  await expect(row("Meter timeout")).toContainText("Needs attention");
  await expect(row("Meter timeout").getByRole("link")).toHaveAttribute(
    "href",
    `https://github.com/klaasnicolaas/python-${p.n}/issues/42`,
  );
  await expect(row("Support request")).toContainText("First response needed");
  await expect(row("More details").getByRole("link")).toHaveAttribute(
    "href",
    "https://github.com/klaasnicolaas/pypackage-template/issues/7",
  );
  await expect(page.getByText("Partial issue list")).toBeVisible();
  await page.getByRole("button", { name: /Monitor/ }).click();
  await expect(page.getByRole("article")).toHaveCount(2);
  await page.getByRole("searchbox").fill("#44");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("Feature request");
});
