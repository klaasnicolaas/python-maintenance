import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { assess } from "../src/health";
import { snapshot } from "../src/schema";

const gh = "https://github.com/klaasnicolaas";
test("health distinguishes threshold boundaries, missing evidence and pending checks", async ({
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.updated = "2026-04-01T10:00:00Z";
  d.auditDate = "2026-03-18T00:00:00Z";
  p.history[0] = ["abc", "2026-01-01", "SUCCESS", "Change"];
  p.findings = [];
  p.min = 95;
  p.cov = 95;
  const result = () => assess(p, d, gh);
  expect(result().state).toBe("healthy");
  p.history[0][1] = "2025-12-31";
  expect(result().state).toBe("review");
  p.history[0][1] = "2026-04-01";
  p.findings = ["Review workflow"];
  expect(result().state).toBe("review");
  d.auditDate = "2026-03-17";
  expect(result().state).toBe("unknown");
  expect(result().signals[2].evidence).toContain("Review workflow");
  d.auditDate = d.updated;
  p.findings = ["data unavailable"];
  expect(result().state).toBe("unknown");
  p.findings = [];
  p.history[0][2] = "EXPECTED";
  expect(result().state).toBe("pending");
  p.cov = null;
  expect(result().state).toBe("unknown");
  p.history[0][2] = "ERROR";
  expect(result().state).toBe("fix");
  p.history[0] = ["abc", "", "UNKNOWN", "Change"];
  d.auditDate = "invalid";
  expect(result().signals.map((s) => s.state)).toEqual([
    "unknown",
    "unknown",
    "unknown",
    "unknown",
  ]);
  for (const cov of [0, 94.99]) {
    p.cov = cov;
    expect(result().state).toBe("fix");
  }
});

test("package health links evidence and filtered actions", async ({
  page,
  request,
}, info) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.cov = 0;
  p.min = 95;
  p.history[0][2] = "PENDING";
  p.findings = ["data unavailable"];
  await page.route("**/data.json", (route) => route.fulfill({ json: d }));
  await page.goto("packages/?filter=incomplete&sort=health");
  await page.getByRole("button", { name: p.n }).first().click();
  const region = page.getByRole("region", { name: "Package health" });
  await expect(region).toContainText("Needs attention");
  await expect(region).toContainText("Pending");
  await expect(region).toContainText("0% · Minimum 95%");
  await expect(region).toContainText("Package data unavailable");
  await expect(region.getByRole("link", { name: "Checks" })).toHaveAttribute(
    "href",
    `${gh}/python-${p.n}/commit/${p.history[0][0]}/checks`,
  );
  await expect(region.getByRole("link", { name: "Audit" })).toHaveAttribute(
    "href",
    `${gh}/.github/issues/30`,
  );
  const explanation = region.getByRole("button", { name: "How health is assessed" });
  await explanation.press("Enter");
  await expect(explanation).toHaveAttribute("aria-expanded", "true");
  await expect(region.getByText(/Failures take priority/)).toBeVisible();
  await explanation.press("Space");
  await expect(explanation).toHaveAttribute("aria-expanded", "false");
  await region.scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath("health.png") });
  expect(await region.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const axe = await new AxeBuilder({ page })
    .include('section[aria-label="Package health"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  await region.getByRole("link", { name: "View in Action Center" }).click();
  await expect(page.locator("h1")).toHaveText("Action Center");
  await expect(page.getByRole("searchbox")).toHaveValue(p.n);
  await expect(page.getByText("Test coverage").first()).toBeVisible();
});
