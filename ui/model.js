const A = data.packs,
  E = data.epics,
  gh = "https://github.com/klaasnicolaas",
  repo = (p) => gh + "/python-" + p.n;
const fmt = (x) => x.toLocaleString("nl-NL", { maximumFractionDigits: 2 }),
  dt = (x) =>
    new Date(x).toLocaleDateString("nl-NL", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Europe/Amsterdam",
    });
const nav = {
  overzicht: ["Overzicht", "layout-dashboard"],
  pakketten: ["Pakketten", "package"],
  onderhoud: ["Onderhoud", "list-checks"],
  dependencies: ["Dependencies", "workflow"],
};
const titles = {
  50: "PyFleet op GitHub Pages",
  47: "Automatische epictracking",
  46: "Codecov en aresponses",
  45: "Pytest-uitvoer gelijktrekken",
  43: "GitHub Actions-rechten",
  41: "Onderhoudsdashboard vernieuwen",
  38: "Workflowvarianten herkennen",
  34: "Lokale workflowverschillen",
  33: "Nauwkeurigheid van de audit",
  32: "Pakkettemplate moderniseren",
  28: "CI-jobnamen en coverage",
  27: "Automatische pakketaudit",
  26: "Minimumversies testen",
  25: "Dubbele CI-runs voorkomen",
  24: "Wheels in schone omgevingen testen",
  23: "Tijdzones en lokale tijd",
  22: "Python 3.15 als standaard",
  21: "Devcontainers vernieuwen",
  14: "Ondersteuning voor Python 3.15",
  8: "Migratie van Poetry naar uv",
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
const checkedAt = new Date(data.updated).toLocaleString("nl-NL", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "Europe/Amsterdam",
});
const status = (h) =>
  ({
    SUCCESS: "Geslaagd",
    FAILURE: "Mislukt",
    ERROR: "Fout",
    PENDING: "Bezig",
    EXPECTED: "Wacht",
  })[h[2]] || "Onbekend";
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
    Ontwikkeling: p.dev,
    Optioneel: Object.values(p.optional).flat(),
  }))
    for (const item of items) {
      const [, name, range] = item.match(/^([\w.-]+)(.*)$/),
        key = name.toLowerCase().replaceAll("_", "-");
      (deps[key] ??= []).push({ p, kind, range: range || "Geen versiepin" });
    }
const filterNames = {
  all: "Alle pakketten",
  pr: "Open PR’s",
  cov: "Coverage onder 100%",
  ci: "Eerder CI-falen",
  extra: "Optionele dependencies",
  high: "Drempel 95%",
};
const cols = {
  n: "Pakket",
  release: "Release",
  ci: "CI · 20 commits",
  cov: "Coverage",
  tests: "Tests",
  stars: "Sterren",
  deps: "Runtime",
  prs: "PR’s",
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
      "Pakket",
      "Release",
      "Release datum",
      "Python",
      "CI main",
      "Coverage %",
      "Drempel %",
      "Tests",
      "Sterren",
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
