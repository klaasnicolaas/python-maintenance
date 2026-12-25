import { useSuspenseQuery } from "@tanstack/react-query";
import { buildQueue } from "../src/actions";
import { assess, healthLabels } from "../src/health";
import { type Commit, type Pack, type Snapshot, snapshot } from "../src/schema";

const gh = "https://github.com/klaasnicolaas",
  repo = (p: Pack) => `${gh}/python-${p.n}`;
const fmt = (x: number) => x.toLocaleString("en-GB", { maximumFractionDigits: 2 }),
  dt = (x: string) =>
    new Date(x).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Europe/Amsterdam",
    });
const nav = {
  overview: ["Overview", "layout-dashboard"],
  actions: ["Action Center", "list-todo"],
  trends: ["Trends", "chart-line"],
  releases: ["Releases", "tags"],
  pypi: ["PyPI", "download"],
  packages: ["Packages", "package"],
  maintenance: ["Maintenance", "list-checks"],
  dependencies: ["Dependencies", "workflow"],
};
const status = (h: Commit) =>
  (
    ({
      SUCCESS: "Passed",
      FAILURE: "Failed",
      ERROR: "Error",
      PENDING: "Running",
      EXPECTED: "Pending",
    }) as Record<string, string>
  )[h[2]] || "Unknown";
const statusClass = (h: Commit) =>
  h[2] === "SUCCESS" ? "green" : ["FAILURE", "ERROR"].includes(h[2]) ? "orange" : "blue";
const pct = (x?: number | null) => (x == null ? "—" : `${fmt(x)}%`);
const hist = (p: Pack, num = 40) =>
  p.history.slice(0, num).filter((x) => x[2] === "SUCCESS").length;

const filterNames = {
  all: "All packages",
  attention: "Health · Attention or review",
  incomplete: "Health · Unknown or pending",
  pr: "Open PRs",
  cov: "Coverage below 100%",
  ci: "Past CI failures",
  extra: "Optional dependencies",
  high: "95% threshold",
};

function makeModel(data: Snapshot) {
  const A = data.packs,
    E = data.epics;
  const titles: Record<number, string> = {
    52: "Action Center",
    53: "Historical data",
    54: "Release management",
    55: "Package health",
    56: "PyPI integration",
    57: "GitHub integration",
    51: "Modernise PyFleet",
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
    ? measured.reduce((s, p) => s + (p.cov ?? 0), 0) / measured.length
    : null;
  const prs = A.flatMap((p) => p.prs.map((x) => ({ ...x, p })));
  const bots = prs.filter((r) => r.bot).length;
  const green = A.filter((p) => p.history[0][2] === "SUCCESS").length;
  const passed = A.filter((p) => p.cov != null && p.cov >= p.min).length;
  const issues =
    A.filter((p) => p.findings.length).length + Number(data.templateFindings.length > 0);
  const health = Object.fromEntries(A.map((p) => [p.n, assess(p, data, gh)]));
  const queue = buildQueue(data, gh);
  const healthy =
    queue.every(
      (item) =>
        (item.category === "issue" || item.category === "downstream") &&
        item.priority === "watch",
    ) && A.every((p) => health[p.n].state === "healthy");
  const checkedAt = new Date(data.updated).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  });
  const sameCodecov = A.filter(
    (p) => data.codecov && p.codecov?.[0] === data.codecov[0],
  ).length;
  const sameMock = A.filter((p) =>
    p.dev.includes(`aresponses${data.baseline.aresponses}`),
  ).length;
  const deps: Record<string, { p: Pack; kind: string; range: string }[]> =
    Object.create(null);
  for (const p of A)
    for (const [kind, items] of Object.entries({
      Runtime: p.deps,
      Development: p.dev,
      Optional: Object.values(p.optional).flat(),
    }))
      for (const item of items) {
        const match = item.match(/^([\w.-]+)(.*)$/);
        if (!match) continue;
        const [, name, range] = match,
          key = name.toLowerCase().replaceAll("_", "-");
        deps[key] ??= [];
        deps[key].push({
          p,
          kind,
          range: range || "No version constraint",
        });
      }
  function filtered(q: string, filter: keyof typeof filterNames) {
    return A.filter(
      (p) => p.n.includes(q.toLowerCase()) || p.name.includes(q.toLowerCase()),
    ).filter(
      (p) =>
        ({
          all: true,
          attention: ["fix", "review"].includes(health[p.n].state),
          incomplete: health[p.n].signals.some(
            (s) => s.state === "unknown" || s.state === "pending",
          ),
          pr: p.prs.length,
          cov: p.cov != null && p.cov < 100,
          ci: p.history.some((h) => statusClass(h) === "orange"),
          extra: Object.keys(p.optional).length,
          high: p.min === 95,
        })[filter],
    );
  }
  function exportCsv(items: Pack[]) {
    const lines = [
      [
        "Package",
        "Health",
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
        healthLabels[health[p.n].state],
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
    const url = URL.createObjectURL(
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
    const a = document.createElement("a");
    a.href = url;
    a.download = `PyFleet-${data.updated.slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  return {
    data,
    A,
    E,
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
    health,
    queue,
    checkedAt,
    sameCodecov,
    sameMock,
    deps,
    filtered,
    exportCsv,
  };
}
export function useFleet() {
  return useSuspenseQuery({
    queryKey: ["snapshot"],
    queryFn: async ({ signal }) => {
      const res = await fetch(`${import.meta.env.BASE_URL}data.json`, {
        signal,
      });
      if (!res.ok) throw Error("Snapshot unavailable");
      return makeModel(snapshot.parse(await res.json()));
    },
    staleTime: 300000,
    retry: 1,
  }).data;
}
export { dt, filterNames, fmt, gh, hist, nav, pct, repo, status, statusClass };
