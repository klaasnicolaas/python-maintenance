import { expect, test } from "@playwright/test";
import { distribution } from "../src/pypi";
import { snapshot } from "../src/schema";

test("PyPI distinguishes changes, reordered constraints, zero downloads and gaps", async ({
  page,
  request,
}, info) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const [a, b] = d.packs;
  d.packs = [a, b];
  a.name = "renamed-dist";
  a.release = "v1.0.0";
  a.py = ">=3.13, <4";
  a.pypi = {
    status: "verified",
    version: "1.0.0",
    requires: "<4,>=3.13",
    python: ["3.13"],
    downloads: { day: 0, week: null, month: 12, fetched: "2026-12-24" },
  };
  expect(distribution(a).label).toBe("Matches");
  a.pypi.version = "2.0.0";
  expect(distribution(a).label).toBe("Version differs");
  a.py = ">=3.14";
  b.pypi = { status: "unverified" };
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("pypi/?registry=python");
  await expect(page.getByText("Distributions · 1 of 2")).toBeVisible();
  await page.getByRole("button", { name: /renamed-dist/ }).click();
  const panel = page.getByRole("region", { name: "PyPI distribution" });
  await expect(panel).toBeInViewport();
  await expect(panel).toContainText("Both differ");
  await expect(panel.getByText("0", { exact: true })).toBeVisible();
  await expect(panel.getByText("—", { exact: true })).toBeVisible();
  await expect(panel.getByRole("link", { name: "PyPI Stats" })).toHaveAttribute(
    "href",
    "https://pypistats.org/packages/renamed-dist",
  );
  await page.screenshot({ path: info.outputPath("distribution.png") });
  await page.goto("pypi/?registry=missing");
  await expect(page.getByText("Unverified").filter({ visible: true })).toBeVisible();
});
