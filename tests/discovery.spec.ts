import { expect, test } from "@playwright/test";

test("inventory changes stay outside the package table", async ({ page, request }) => {
  const d = await (await request.get("data.json")).json();
  d.inventoryReview = [
    { name: "python-alpha", repo: "python-alpha", status: "Candidate" },
    { name: "python-beta", repo: "python-renamed", status: "Renamed" },
    { name: "python-gamma", status: "Missing" },
  ];
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("packages/");
  const review = page.getByRole("region", { name: "Inventory review" });
  await expect(review.getByRole("link", { name: /python-beta/ })).toHaveAttribute(
    "href",
    "https://github.com/klaasnicolaas/python-renamed",
  );
  await expect(review.getByRole("link", { name: /python-gamma/ })).toHaveAttribute(
    "href",
    /packages\.txt$/,
  );
  await expect(review.getByText("Candidate")).toBeVisible();
  await expect(page.getByLabel("Packages results")).not.toContainText("alpha");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
  ).toBe(true);
});
