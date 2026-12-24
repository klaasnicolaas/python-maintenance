import { defineConfig } from "@playwright/test";

const baseURL = process.env.PYFLEET_URL ?? "http://127.0.0.1:4174/python-maintenance/";
export default defineConfig({
  testDir: "tests",
  snapshotPathTemplate: "{testDir}/visual/{projectName}-{arg}{ext}",
  timeout: 60000,
  reporter: "list",
  workers: 2,
  webServer: process.env.PYFLEET_URL
    ? undefined
    : { command: "npm run preview", url: baseURL, reuseExistingServer: !process.env.CI },
  use: {
    baseURL,
    reducedMotion: "reduce",
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
  projects: [390, 1300].map((width) => ({
    name: String(width),
    use: { viewport: { width, height: 950 } },
  })),
});
