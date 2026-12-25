import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { snapshot } from "../src/schema";

test("group deviations and link source evidence and existing work", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const [a, b] = d.packs;
  const project = "pyproject.toml";
  const issue = {
    package: a.n,
    path: project,
    source: project,
    actual: "ruff==1",
    prs: [42],
    incomplete: false,
  };
  const workflow = ".github/workflows/release.yaml";
  d.pins = [
    {
      name: "ruff",
      source: project,
      expected: "ruff==2",
      issues: [issue, { ...issue, package: b.n, prs: [] }],
    },
    { name: "coverage", source: project, expected: "coverage[toml]==7", issues: [] },
    {
      name: "actions/checkout",
      source: `${workflow}.j2`,
      expected: "a".repeat(40),
      issues: [
        {
          ...issue,
          source: `${workflow}.j2`,
          path: workflow,
          actual: "v3",
          prs: [],
          incomplete: true,
        },
      ],
    },
  ];
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("dependencies/");
  const region = page.getByRole("region", { name: "Template matches" });
  await expect(region.getByRole("button", { name: "Development 1/2" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await expect(region.getByText("ruff", { exact: true })).toHaveCount(1);
  await expect(region.getByText("Review", { exact: true })).toHaveCount(1);
  await expect(region.getByText("Renovate #42")).toHaveAttribute(
    "href",
    `https://github.com/klaasnicolaas/python-${a.n}/pull/42`,
  );
  await expect(region.getByText(`${b.n} · pyproject.toml`)).toHaveAttribute(
    "href",
    `https://github.com/klaasnicolaas/python-${b.n}/blob/${b.comparison.head}/pyproject.toml`,
  );
  await expect(region.getByText("==2")).toHaveAttribute("href", /\/versions.json$/);
  await region.getByRole("button", { name: "GitHub Actions 0/1" }).click();
  await expect(region.getByText("Check open PRs")).toBeVisible();
  await expect(region.getByText("aaaaaaaa")).toHaveAttribute(
    "href",
    /\/template\/\.github\/workflows\/release.yaml.j2$/,
  );
  await expect(region.getByText("Review", { exact: true })).not.toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  ).toBe(true);
  const results = await new AxeBuilder({ page })
    .include('section[aria-label="Template matches"]')
    .analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});
