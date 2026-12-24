const A = data.packs,
  E = data.epics,
  gh = "https://github.com/klaasnicolaas",
  repo = (p) => gh + "/python-" + p.n;
const fmt = (x) => x.toLocaleString("en-GB", { maximumFractionDigits: 2 }),
  dt = (x) =>
    new Date(x).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Europe/Amsterdam",
    });
const nav = {
  overview: ["Overview", "layout-dashboard"],
  packages: ["Packages", "package"],
  maintenance: ["Maintenance", "list-checks"],
  dependencies: ["Dependencies", "workflow"],
};
const titles = {
  50: "PyFleet on GitHub Pages",
  47: "Automatic epic tracking",
  46: "Codecov and aresponses",
  45: "Standardise pytest output",
  43: "GitHub Actions permissions",
  41: "Redesign the maintenance dashboard",
  38: "Detect workflow variants",
  34: "Local workflow differences",
  33: "Audit accuracy",
  32: "Modernise the package template",
  28: "CI job names and coverage",
  27: "Automated package audit",
  26: "Test minimum versions",
  25: "Prevent duplicate CI runs",
  24: "Test wheels in clean environments",
  23: "Time zones and local time",
  22: "Set Python 3.15 as the default",
  21: "Update dev containers",
  14: "Python 3.15 support",
  8: "Migrate from Poetry to uv",
};
for (const e of E) titles[e.id] ??= e.title;
const closed = E.filter((e) => !e.open),
  opened = E.filter((e) => e.open);
const measured = A.filter((p) => p.cov != null);
const avg = measured.length
  ? measured.reduce((s, p) => s + p.cov, 0) / measured.length
  : null;
const prs = A.flatMap((p) => p.prs.map((x) => ({ ...x, p })));
const bots = prs.filter((r) => r.bot).length;
const green = A.filter((p) => p.history[0][2] == "SUCCESS").length;
const passed = A.filter((p) => p.cov != null && p.cov >= p.min).length;
const issues =
  A.filter((p) => p.findings.length).length +
  Number(data.templateFindings.length > 0);
const healthy = green === A.length && !issues && !bots && passed === A.length;
const checkedAt = new Date(data.updated).toLocaleString("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Amsterdam",
});
const status = (h) =>
  ({
    SUCCESS: "Passed",
    FAILURE: "Failed",
    ERROR: "Error",
    PENDING: "Running",
    EXPECTED: "Pending",
  })[h[2]] || "Unknown";
const statusClass = (h) =>
  h[2] == "SUCCESS"
    ? "green"
    : ["FAILURE", "ERROR"].includes(h[2])
      ? "orange"
      : "blue";
const pct = (x) => (x == null ? "—" : fmt(x) + "%");
const sameCodecov = A.filter(
  (p) => data.codecov && p.codecov?.[0] === data.codecov[0],
).length;
const sameMock = A.filter((p) =>
  p.dev.includes("aresponses" + data.baseline.aresponses),
).length;
const hist = (p, num = 40) =>
  p.history.slice(0, num).filter((x) => x[2] == "SUCCESS").length;

const deps = Object.create(null);
for (const p of A)
  for (const [kind, items] of Object.entries({
    Runtime: p.deps,
    Development: p.dev,
    Optional: Object.values(p.optional).flat(),
  }))
    for (const item of items) {
      const [, name, range] = item.match(/^([\w.-]+)(.*)$/),
        key = name.toLowerCase().replaceAll("_", "-");
      (deps[key] ??= []).push({
        p,
        kind,
        range: range || "No version constraint",
      });
    }
const filterNames = {
  all: "All packages",
  pr: "Open PRs",
  cov: "Coverage below 100%",
  ci: "Past CI failures",
  extra: "Optional dependencies",
  high: "95% threshold",
};
const cols = {
  n: "Package",
  release: "Release",
  ci: "CI · 20 commits",
  cov: "Coverage",
  tests: "Tests",
  stars: "Stars",
  deps: "Runtime",
  prs: "PRs",
};
function filtered(q, filter, sort, dir) {
  const get = (p) =>
    ({
      deps: p.deps.length,
      prs: p.prs.length,
      ci: hist(p, 20),
      release: p.date,
    })[sort] ?? p[sort];
  return A.filter(
    (p) => p.n.includes(q.toLowerCase()) || p.name.includes(q.toLowerCase()),
  )
    .filter(
      (p) =>
        ({
          all: true,
          pr: p.prs.length,
          cov: p.cov != null && p.cov < 100,
          ci: p.history.some((h) => statusClass(h) === "orange"),
          extra: Object.keys(p.optional).length,
          high: p.min == 95,
        })[filter],
    )
    .sort(
      (a, b) =>
        dir *
          (typeof get(a) == "string"
            ? get(a).localeCompare(get(b))
            : get(a) - get(b)) || a.n.localeCompare(b.n),
    );
}
function exportCsv(items) {
  let lines = [
    [
      "Package",
      "Release",
      "Release date",
      "Python",
      "CI on main",
      "Coverage %",
      "Threshold %",
      "Tests",
      "Stars",
      "PRs",
      "Repository",
    ],
    ...items.map((p) => [
      p.n,
      p.release,
      p.date,
      p.pin,
      status(p.history[0]),
      p.cov == null ? "" : fmt(p.cov),
      p.min,
      p.tests,
      p.stars,
      p.prs.length,
      repo(p),
    ]),
  ];
  let url = URL.createObjectURL(
    new Blob(
      [
        "\ufeff" +
          lines
            .map((x) =>
              x
                .map(
                  (v) =>
                    '"' +
                    String(v ?? "")
                      .replace(/^([=+@-])/, "'$1")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(";"),
            )
            .join("\r\n"),
      ],
      { type: "text/csv;charset=utf-8" },
    ),
  );
  let a = document.createElement("a");
  a.href = url;
  a.download = "PyFleet-" + data.updated.slice(0, 10) + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
export {
  A,
  E,
  gh,
  repo,
  fmt,
  dt,
  nav,
  titles,
  closed,
  opened,
  measured,
  avg,
  prs,
  bots,
  green,
  passed,
  issues,
  healthy,
  checkedAt,
  status,
  statusClass,
  pct,
  sameCodecov,
  sameMock,
  hist,
  deps,
  filterNames,
  cols,
  filtered,
  exportCsv,
};
