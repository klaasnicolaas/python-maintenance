import { mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

import lighthouse from "lighthouse";

const port = 9222;
const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
try {
  const result = await lighthouse("http://127.0.0.1:4174/python-maintenance/", {
    port,
    onlyCategories: ["performance", "accessibility", "best-practices"],
    output: "html",
  });
  if (!result || result.lhr.runtimeError)
    throw Error(result?.lhr.runtimeError?.message ?? "No Lighthouse report");
  mkdirSync("reports", { recursive: true });
  writeFileSync("reports/lighthouse.html", String(result.report));
  for (const [key, min] of Object.entries({
    accessibility: 0.95,
    performance: 0.7,
    "best-practices": 0.9,
  })) {
    const score = result.lhr.categories[key].score;
    console.log(key, score);
    if (score === null || score < min) process.exitCode = 1;
  }
} finally {
  await browser.close();
}
