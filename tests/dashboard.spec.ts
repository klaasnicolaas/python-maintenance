import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { snapshot } from "../src/schema";

test("navigation, sorting, filters and nested details", async ({
  page,
  request,
}, testInfo) => {
  const data = snapshot.parse(await (await request.get("data.json")).json());
  await page.goto("./");
  await expect(page.locator("main")).toContainText(
    `${data.packs.length} Python packages`,
  );
  const mobile = testInfo.project.name === "390";
  if (mobile) await page.getByLabel("Open navigation").click();
  await page
    .getByRole("navigation", { name: "Main navigation" })
    .getByText("Packages", { exact: true })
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
      // Desktop navigation text has different font metrics on macOS and Linux.
      const snapshot =
        process.platform === "darwin" && info.project.name === "1300"
          ? "header-darwin.png"
          : "header.png";
      await expect(page.locator("header")).toHaveScreenshot(snapshot, {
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
