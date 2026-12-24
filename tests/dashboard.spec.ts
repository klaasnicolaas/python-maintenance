import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { snapshot } from "../src/schema";

test("navigation, sorting, filters and nested details", async ({
  page,
  request,
}, testInfo) => {
  const data = snapshot.parse(await (await request.get("data.json")).json());
  await page.goto("./");
  await page.getByRole("button", { name: /^Data sources ·/ }).click();
  const sources = page.getByRole("dialog");
  await expect(sources).toContainText(`${data.packs.length} Python packages`);
  await sources.getByRole("button", { name: "Releases", exact: true }).click();
  await expect(sources.getByText(/Publishing is manual/)).toBeVisible();
  await sources.getByRole("button", { name: "Close", exact: true }).click();
  await expect(sources).toBeHidden();
  const mobile = testInfo.project.name === "390";
  if (mobile) await page.getByLabel("Open navigation").click();
  else await page.getByRole("button", { name: "Fleet", exact: true }).click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByRole("link", { name: /^Packages/ })
    .click();
  await expect(page.locator("h1")).toHaveText("Packages");
  if (mobile) await page.getByLabel("Reverse order").click();
  else await page.getByRole("button", { name: "Stars", exact: true }).click();
  await expect(page).toHaveURL(/sort=/);
  const name = data.packs[0].n;
  await page.getByRole("searchbox").fill(name);
  await expect(page).toHaveURL(new RegExp(`q=${name}`));
  await page
    .getByRole("button", { name: new RegExp(`^${name}`, "i") })
    .first()
    .click();
  await expect(page).toHaveURL(new RegExp(`package=${name}`));
  await page.reload();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(name);
  await dialog.getByText(data.packs[0].deps[0], { exact: true }).first().click();
  await expect(page).toHaveURL(/dependency=/);
  await dialog.getByLabel("Back", { exact: true }).click();
  await expect(dialog).toContainText(name);
  await dialog.getByLabel("Close", { exact: true }).click();
  await expect(page.getByRole("searchbox")).toHaveValue(name);
  await page.goto("./#pakketten/pr");
  await expect(page).toHaveURL(/packages\/\?filter=pr/);
  await page.goto(`maintenance/?epic=${data.epics[0].id}`);
  await expect(dialog).toContainText(data.epics[0].title);
  await page.goto("dependencies/?dependency=aiohttp");
  await expect(dialog).toContainText("aiohttp");
});
for (const title of [
  "Overview",
  "Action Center",
  "Trends",
  "Releases",
  "Packages",
  "PyPI",
  "Maintenance",
  "Dependencies",
]) {
  test(title, async ({ page }, info) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.goto(
      title === "Action Center"
        ? "actions/"
        : title === "Overview"
          ? "./"
          : `${title.toLowerCase()}/`,
    );
    await expect(page.locator("h1")).toHaveText(title);
    if (title === "Trends")
      await expect(page.getByRole("table", { name: "Daily measurements" })).toBeVisible();
    await expect(page).toHaveTitle(`${title} · PyFleet`);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    ).toBe(true);
    if (title === "Overview") {
      await expect(page.locator("header")).toHaveScreenshot("header.png", {
        maxDiffPixelRatio: 0.025,
      });
    }
    await page.screenshot({ path: info.outputPath("page.png") });
    for (const theme of ["light", "dark"]) {
      if (theme === "dark") await page.getByLabel("Toggle colour theme").click();
      const result = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      for (const v of result.violations)
        console.log(
          title,
          theme,
          v.id,
          v.nodes[0].html.slice(0, 100),
          v.nodes[0].failureSummary,
        );
      expect.soft(result.violations.map((v) => v.id)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}
test("an invalid snapshot offers a working retry", async ({ page }) => {
  await page.route("**/data.json", (route) => route.fulfill({ json: { packs: [] } }));
  await page.goto("./");
  await expect(page.getByText("Dashboard unavailable")).toBeVisible();
  await page.unroute("**/data.json");
  await page.getByText("Retry").click();
  await expect(page.locator("h1")).toHaveText("Overview");
});

test("grouped navigation at the desktop breakpoint", async ({ page }, info) => {
  const desktop = info.project.name === "1300";
  await page.setViewportSize({ width: desktop ? 1024 : 1023, height: 720 });
  await page.goto("releases/");
  await expect(page.locator("h1")).toHaveText("Releases");
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  if (desktop) {
    const planning = nav.getByRole("button", { name: "Planning" });
    await expect(planning).toHaveAttribute("data-current", "true");
    await planning.press("Enter");
    await planning.press("ArrowDown");
    await expect(nav.getByRole("link", { name: /Releases/ })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(planning).toBeFocused();
    await expect(planning).toHaveAttribute("aria-expanded", "false");
    await planning.press("Enter");
  } else {
    await page.getByLabel("Open navigation").click();
    await expect(nav.getByRole("link")).toHaveCount(8);
  }
  await expect(nav.getByRole("link", { name: /Releases/ })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const maintenance = nav.getByRole("link", { name: /Maintenance/ });
  await expect(maintenance).toBeInViewport({ ratio: 1 });
  await maintenance.click();
  await expect(page.locator("h1")).toHaveText("Maintenance");
  await expect(maintenance).toBeHidden();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(page.viewportSize()?.width ?? 0);
});
