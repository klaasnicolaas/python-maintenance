import { expect, test } from "@playwright/test";
import { sourceWarnings, timestamp } from "../src/freshness";
import { snapshot } from "../src/schema";

test("missed refresh, incomplete audit and recovery", async ({ page, request }) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const now = Date.now();
  d.updated = new Date(now - 15 * 3600000).toISOString();
  d.epicUpdated = d.updated;
  d.auditDate = new Date(now - 16 * 86400000).toISOString();
  d.packs[0].cov = null;
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("./");
  await page.getByRole("button", { name: /Refresh overdue/ }).click();
  const info = page.getByRole("dialog");
  await expect(info).toContainText("Audit overdue");
  await expect(info).toContainText("Missing measurements");
  await expect(info).toContainText(timestamp(d.auditDate));
  await expect(info).toContainText(timestamp(d.epicUpdated));
  d.auditDate = "";
  expect(sourceWarnings(d, now)).toContain("Audit time unavailable");
  d.updated = d.auditDate = new Date(now).toISOString();
  d.templateFindings = [];
  for (const p of d.packs) {
    p.cov = 100;
    p.tests = 5;
    p.pypi = { status: "unverified" };
    p.findings = [];
  }
  expect(sourceWarnings(d, now)).toEqual([]);
  await page.reload();
  await expect(page.getByRole("button", { name: /Refresh overdue/ })).toHaveCount(0);
});
