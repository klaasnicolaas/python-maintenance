import { expect, test } from "@playwright/test";
import { buildQueue } from "../src/actions";
import { distribution } from "../src/pypi";
import { classify } from "../src/releases";
import { snapshot } from "../src/schema";

test("PyPI distinguishes changes, reordered constraints, zero downloads and gaps", async ({
  page,
  request,
}, info) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const [a, b] = d.packs;
  d.packs = [a, b];
  a.audit = undefined;
  a.publication = undefined;
  b.publication = undefined;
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

test("reviewed Python changes require matching wheel evidence", async ({
  page,
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.release = "v1.0";
  p.py = ">=3.13";
  p.history[0][2] = "SUCCESS";
  p.comparison = { ...p.comparison, state: "ahead", partial: false, sourceFiles: 1 };
  p.pypi = { status: "verified", version: "1.0", requires: ">=3.12,<4", python: [] };
  p.publication = { state: "Artifacts only", files: ["sdist", "wheel"] };
  p.audit = {
    status: "maintenance",
    python: "<4, >=3.12",
    files: [],
    added: [],
    removed: [],
  };
  const queue = () =>
    buildQueue(d, "https://github.com/klaasnicolaas").filter(
      (i) => i.category === "publication",
    );
  expect(queue()).toHaveLength(0);
  await page.route("**/data.json", (r) => r.fulfill({ json: d }));
  await page.goto("pypi/?registry=expected");
  await expect(
    page.getByText("Expected change", { exact: true }).filter({ visible: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: new RegExp(p.name) })
    .first()
    .click();
  await expect(page.getByRole("region", { name: "PyPI distribution" })).toContainText(
    "Maintenance only",
  );
  p.audit.status = "recommended";
  expect(distribution(p).flags.expected).toBe(true);
  p.audit.status = undefined;
  expect(queue()).toHaveLength(1);
  p.audit.status = "maintenance";
  p.audit.python = ">=3.11";
  expect(distribution(p).label).toBe("Metadata differs");
  expect(classify(p).flags.review).toBe(true);
  expect(queue()).toHaveLength(1);
});

test("one publication action at most through withdrawal, outage and recovery", async ({
  request,
}) => {
  const d = snapshot.parse(await (await request.get("data.json")).json());
  const p = d.packs[0];
  d.packs = [p];
  p.audit = undefined;
  p.release = "v2";
  const verified = {
    status: "verified" as const,
    version: "1",
    requires: ">=3.11",
    python: [],
  };
  p.pypi = verified;
  p.py = ">=3.13";
  const actions = () =>
    buildQueue(d, "https://github.com/klaasnicolaas").filter(
      (i) => i.category === "publication",
    );
  for (const [state, kind, count] of [
    ["Running", "pending", 0],
    ["Propagating", "pending", 0],
    ["Missing artifacts", "absent", 1],
    ["Version mismatch", "mismatch", 1],
    ["Run failed", "failed", 1],
    ["Yanked", "yanked", 1],
  ] as const) {
    p.publication = { state, files: [], run: 123 };
    expect(distribution(p).kind).toBe(kind);
    expect(actions()).toHaveLength(count);
  }
  expect(classify(p).flags.blocked).toBe(true);
  p.consumers = [
    { repo: "demo/consumer", path: "pyproject.toml", prs: [], state: "Unknown" },
  ];
  const downstream = () =>
    buildQueue(d, "https://github.com/klaasnicolaas").filter(
      (i) => i.category === "downstream",
    );
  p.pypi = { ...verified, version: "2" };
  expect(downstream()).toHaveLength(0);
  p.publication = { state: "Unknown", files: null };
  p.pypi = { status: "unavailable" };
  expect(distribution(p).flags.unknown).toBe(true);
  expect(downstream()).toHaveLength(0);
  expect(actions()).toHaveLength(0);
  p.publication = { state: "Published", files: ["sdist", "wheel"] };
  p.pypi = { ...verified, version: "2", requires: p.py };
  expect(distribution(p).kind).toBe("match");
  expect(downstream()).toHaveLength(1);
  expect(actions()).toHaveLength(0);
});
