const $ = (s) => document.querySelector(s),
  A = data.packs,
  E = data.epics,
  gh = "https://github.com/klaasnicolaas",
  repo = (p) => gh + "/python-" + p.n,
  modal = $("dialog");
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const I = (k, w = 17) =>
  `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k]}</svg>`;
const fmt = (x) => x.toLocaleString("nl-NL", { maximumFractionDigits: 2 }),
  dt = (x) =>
    new Date(x).toLocaleDateString("nl-NL", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Europe/Amsterdam",
    });
const ext = (url, t, cl = "text") =>
  `<a class="${cl}" target="_blank" rel="noopener noreferrer" href="${esc(url)}">${t} ${I("arrow-up-right", 14)}</a>`;
const btn = (a, t, c = "text") =>
    `<button data-a="${a}" class="${c}">${t}</button>`,
  tile = (ico, c = "") => `<span class="tile ${c}">${I(ico, 21)}</span>`;
const search = (hint) =>
  `<label class="search">${I("search", 16)}<input type="search" aria-label="${hint}" placeholder="${hint}" value="${esc(q)}"><kbd class="optional">/</kbd></label>`;
const select = (key, obj, val, label) =>
  `<select aria-label="${label}" data-select="${key}">${Object.entries(obj)
    .map(
      ([v, t]) =>
        `<option value="${v}" ${v == val ? "selected" : ""}>${t}</option>`,
    )
    .join("")}</select>`;
const nav = {
  overzicht: ["Overzicht", "layout-dashboard"],
  pakketten: ["Pakketten", "package"],
  onderhoud: ["Onderhoud", "list-checks"],
  dependencies: ["Dependencies", "workflow"],
};
const titles = {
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
for (const e of E) titles[e.id] ??= esc(e.title);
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
let view,
  q = "",
  filter = "all",
  sort = "n",
  dir = 1,
  metric = "tests",
  epicSort = "recent",
  depKind = "all",
  back = "";
function header() {
  $("nav").innerHTML = Object.entries(nav)
    .map(
      ([id, [label, icon]]) =>
        `<a href="#${id}" class="${id == view ? "on" : ""}" ${id == view ? 'aria-current="page"' : ""}>${I(icon)}${label}</a>`,
    )
    .join("");
  $(".tools").innerHTML =
    `<button class="icon" aria-label="Wissel kleurthema" title="Wissel kleurthema" data-a="theme">${I(document.documentElement.classList.contains("dark") ? "sun" : "moon", 20)}</button>` +
    ext(
      gh,
      '<span class="avatar">KN</span><span>klaasnicolaas</span>',
      "logoUser",
    );
  $("footer").innerHTML =
    `<div class="foot"><div class="row">${I("database", 15)} GitHub · ${checkedAt} ${btn("info", "Bronnen")}</div><div class="row">${ext(gh + "/.github/issues/30", "Audit #30")} ${ext(gh + "/pypackage-template", "Template")} ${ext(gh + "/python-maintenance", "Broncode")}</div></div>`;
}
function heading(t, sub, buttons = "", badge = "") {
  return `<div class="heading"><div><div class="row"><h1>${t}</h1>${badge}</div><p>${sub}</p></div><div class="actions">${buttons}</div></div>`;
}
function card(a, label, val, sub, ico, c = "", good = false) {
  return `<button data-a="${a}" class="card">${tile(ico, c)}<span class="label">${label}</span><div class="num">${val}</div><small class="${good ? "good" : ""}">${good ? I("circle-check", 15) : ""}${sub}</small></button>`;
}
function home() {
  return (
    heading(
      "Overzicht",
      "Onderhoud van " + A.length + " Python-pakketten en de template.",
      `<button class="btn" aria-label="Gegevensbronnen" data-a="info">${I("clock-3")} <span class="mini">${checkedAt}</span></button>`,
      `<span class="pill ${healthy ? "" : "orange"}"><span class="dot"></span> ${healthy ? "Alles op orde" : "Aandacht nodig"}</span>`,
    ) +
    `<div class="cards">${card("packs", "Pakketten", A.length, issues ? "Audit · " + issues + " met meldingen" : "Conform de audit", "package", "", !issues)}${card("ci", "CI geslaagd", green + " <span>/ " + A.length + "</span>", "Laatste commit op main", "circle-check", green === A.length ? "green" : "orange")}${card("cov", "Gem. coverage", pct(avg), passed + " van " + A.length + " op norm", "shield-check", "blue", passed === A.length)}${card("pulls", "Open PR’s", prs.length, bots + " automatische updates", "git-pull-request", "orange")}</div>
 ${issues ? '<section class="panel pad notice">Bekijk de afwijkingen in ' + ext(gh + "/.github/issues/30", "de laatste pakketaudit") + "</section>" : ""}
 ${opened.length ? '<section class="panel pad notice"><h2>Lopend onderhoud</h2>' + opened.slice(0, 3).map(eventRow).join("") + "</section>" : ""}
 <div class="mid"><section id="chart" class="panel">${chart()}</section>
 <section class="panel"><div class="panelhead"><h2>Recent afgerond</h2>${btn("epics", "Alle epics " + I("arrow-right", 15))}</div><div class="timeline">${closed.slice(0, 5).map(eventRow).join("")}</div></section></div>` +
    packagePanel()
  );
}
function eventRow(e) {
  return `<button class="event" data-e="${e.id}"><span class="status ${e.open ? "blue" : "green"}">${I(e.open ? "clock-3" : "check", 15)}</span><span class="copy"><b>${titles[e.id]}</b><small>#${e.id} · ${dt(e.date)}${e.total ? " · " + e.done + "/" + e.total + " " + (e.total == 1 ? "taak" : "taken") : ""}</small></span>${I("chevron-right", 16)}</button>`;
}
function chart() {
  const options = { tests: "Tests", stars: "Sterren", deps: "Dependencies" },
    value = (p) => (metric == "deps" ? p.deps.length : p[metric]),
    max = Math.max(1, ...A.map(value)),
    step = Math.ceil(max / 4 / (max > 100 ? 10 : 1)) * (max > 100 ? 10 : 1);
  const hint = {
    tests: "Geslaagde tests op de ontwikkelversie van Python",
    stars: "Sterren op GitHub",
    deps: "Directe runtime-dependencies",
  };
  return `<div class="panelhead"><div><h2>${options[metric]} per pakket</h2><p>${hint[metric]}</p></div>${select("metric", options, metric, "Grafiekwaarde")}</div>
 <div class="chart">${[0, 1, 2, 3, 4].map((i) => `<div class="line" style="bottom:${i * 25}%"><span>${i * step}</span></div>`).join("")}
 <div class="bars">${A.map((p, i) => {
   const label =
     p.n + " · " + (value(p) ?? "—") + " " + options[metric].toLowerCase();
   return `<button data-p="${p.n}" data-tip="${label}" aria-label="${label}"><i style="height:${((value(p) ?? 0) * 25) / step}%"></i>${[1, 5, 10, 15, 20, 25].includes(i) ? "<span>" + p.n.replace("odp-", "") + "</span>" : ""}</button>`;
 }).join("")}</div></div>
 <div class="legend"><i></i>${fmt(A.reduce((s, p) => s + value(p), 0))} ${metric == "deps" ? "vermeldingen" : options[metric].toLowerCase()} in totaal${metric == "tests" && measured.length < A.length ? " · " + measured.length + " metingen" : ""} ${btn("rank", "Bekijk ranglijst " + I("arrow-right", 14))}</div>`;
}
function ticks(p, num = 20) {
  return `<div class="ticks" role="img" aria-label="${p.history.slice(0, num).filter((x) => x[2] == "SUCCESS").length} van ${Math.min(num, p.history.length)} commits groen">${p.history
    .slice(0, num)
    .reverse()
    .map(
      (x) =>
        `<i class="${statusClass(x) == "green" ? "" : statusClass(x) == "blue" ? "pending" : "failed"}" title="${x[1]} · ${status(x)} · ${esc(x[3])}"></i>`,
    )
    .join("")}</div>`;
}
const filterNames = {
  all: "Alle pakketten",
  pr: "Open PR’s",
  cov: "Coverage onder 100%",
  ci: "Eerder CI-falen",
  extra: "Optionele dependencies",
  high: "Drempel 95%",
};
function packagePanel() {
  return `<section class="panel"><div class="panelhead"><h2>${view == "overzicht" ? "Pakketten" : "Alle pakketten"}<span class="count" id="counter"></span></h2><div class="toolbar">${search("Zoek pakket…")}${select("filter", filterNames, filter, "Filter pakketten")}</div></div><div id="results"></div></section>`;
}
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
const colClass = (k) =>
  ({
    release: "mini",
    ci: "optional",
    stars: "collapse",
    deps: "collapse",
    tests: "mini",
  })[k] || "";
function filtered() {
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
          ci: hist(p) < p.history.length,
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
const empty = () =>
  `<div class="empty">Geen resultaten. ${btn("reset", "Wis filters")}</div>`;
function rows() {
  const items = filtered(),
    short = view == "overzicht" && filter == "all" && !q,
    visible = short ? items.slice(0, 6) : items;
  $("#counter").textContent = items.length;
  const keys = Object.keys(cols).filter((k) => !short || k != "deps");
  const cell = (p, k) =>
    ({
      n: `<span class="pkg"><span class="tile">${I("package", 16)}</span><button data-p="${p.n}"><b>${p.n}</b></button></span>`,
      release: `<span class="chip">${esc(p.release || "—")}</span>`,
      ci: ticks(p),
      cov: `<div class="cov"><div class="track"><div style="width:${p.cov}%"></div></div>${pct(p.cov)}</div>`,
      tests: p.tests ?? "—",
      stars: `<span class="muted">${I("star", 14)}</span> ${p.stars}`,
      deps: p.deps.length,
      prs: p.prs.length
        ? `<span class="chip blue">${p.prs.length}</span>`
        : '<span class="muted">0</span>',
    })[k];
  return !items.length
    ? empty()
    : `<div class="scroll"><table><thead><tr>${keys.map((k) => `<th class="${colClass(k)}" ${sort == k ? 'aria-sort="' + (dir > 0 ? "ascending" : "descending") + '"' : ""}><button data-sort="${k}">${cols[k]} ${sort == k ? (dir > 0 ? "↑" : "↓") : I("chevrons-up-down", 13)}</button></th>`).join("")}<th></th></tr></thead><tbody>${visible.map((p) => `<tr data-p="${p.n}">${keys.map((k) => `<td class="${colClass(k)}">${cell(p, k)}</td>`).join("")}<td class="end muted">${I("chevron-right", 15)}</td></tr>`).join("")}</tbody></table></div>${short ? btn("all", "Alle " + A.length + " pakketten bekijken " + I("arrow-right", 15), "all text") : ""}`;
}
function prlist(list) {
  return list
    .map(
      (r) =>
        `<a class="listrow" href="${repo(r.p)}/pull/${r.num}" target="_blank" rel="noopener">${tile("git-pull-request", "green")}<span class="prtitle"><strong>${esc(r.title)}</strong><small>${r.p.n} #${r.num}</small></span>${I("arrow-up-right")}</a>`,
    )
    .join("");
}
function maintenance() {
  return (
    heading(
      "Onderhoud",
      closed.length + " afgeronde epics · " + opened.length + " open",
      ext(gh + "/.github/issues/30", "GitHub-audit", "btn"),
    ) +
    `<section class="panel pad"><h2>Open pull requests <span class="count">${prs.length}</span></h2>${prlist(prs) || "<p>Geen open PR’s.</p>"}</section><section class="panel margin"><div class="panelhead"><h2>Epics <span id="counter" class="count"></span></h2><div class="toolbar">${search("Zoek op titel of #…")}${select("epicSort", { recent: "Nieuwste eerst", old: "Oudste eerst", size: "Meeste taken" }, epicSort, "Sorteer epics")}</div></div><div id="results"></div></section>`
  );
}
function epicRows() {
  let items = E.filter((e) =>
    (titles[e.id] + " " + e.title + " #" + e.id)
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  if (epicSort == "old") items.reverse();
  if (epicSort == "size") items.sort((a, b) => b.total - a.total);
  $("#counter").textContent = items.length;
  return !items.length
    ? empty()
    : `<div class="timeline">${items.map(eventRow).join("")}</div>`;
}
function dependencies() {
  return (
    heading(
      "Dependencies",
      "Vergelijk opgegeven versie-eisen van alle pakketten.",
      btn("depinfo", I("info") + " Toelichting", "btn"),
    ) +
    `<div class="grid">${[
      [
        "aresponses",
        data.baseline.aresponses?.replace("==", "") || "—",
        "Testdependency",
        "flask-conical",
      ],
      ["Codecov", data.codecov?.[1] || "—", "GitHub Action", "shield-check"],
    ]
      .map(
        ([n, v, t, i]) =>
          `<button class="card" data-a="${n == "Codecov" ? "codecov" : "aresponses"}">${tile(i)}<span class="label">${t}</span><h2 class="margin">${n} · ${esc(v)}</h2><small>${n === "Codecov" ? sameCodecov : sameMock}/${A.length} gelijk aan template</small></button>`,
      )
      .join("")}</div>
 <section class="panel"><div class="panelhead"><h2>Dependencies <span class="count" id="counter"></span></h2><div class="toolbar">${search("Zoek dependency…")}${select("kind", { all: "Alle soorten", Runtime: "Runtime", Ontwikkeling: "Ontwikkeling", Optioneel: "Optioneel", diff: "Meerdere eisen" }, depKind, "Soort dependency")}</div></div><div id="results"></div></section>`
  );
}
const uniq = (x) => [...new Set(x)];
function depRows() {
  let items = Object.entries(deps)
    .filter(([k]) => k.includes(q.toLowerCase()))
    .map(([k, arr]) => [
      k,
      arr.filter(
        (x) => depKind == "all" || depKind == "diff" || x.kind == depKind,
      ),
    ])
    .filter(
      ([k, a]) =>
        a.length &&
        (depKind != "diff" || uniq(a.map((x) => x.range)).length > 1),
    )
    .sort(
      (a, b) =>
        new Set(b[1].map((x) => x.p)).size -
          new Set(a[1].map((x) => x.p)).size || a[0].localeCompare(b[0]),
    );
  $("#counter").textContent = items.length;
  if (!items.length) return empty();
  return `<div class="scroll"><table><thead><tr><th>Naam</th><th class="mini">Soort</th><th>Pakketten</th><th>Versie-eisen</th><th></th></tr></thead><tbody>${items
    .map(([k, a]) => {
      let variants = uniq(a.map((x) => x.range));
      return `<tr data-dep="${k}"><td><button data-dep="${k}"><b>${k}</b></button></td><td class="mini">${uniq(a.map((x) => x.kind)).join(", ")}</td><td>${uniq(a.map((x) => x.p)).length}</td><td><span class="chip ${variants.length > 1 ? "blue" : ""}">${variants.length > 1 ? variants.length + " varianten" : esc(variants[0])}</span></td><td class="muted">${I("chevron-right", 15)}</td></tr>`;
    })
    .join("")}</tbody></table></div>`;
}

let previous = [];
modal.addEventListener("close", () => (previous = []));
function show(title, html) {
  if (modal.open) previous.push([modal.innerHTML, modal.scrollTop]);
  $("#tip").hidden = true;
  modal.innerHTML = `<div class="drawerhead"><div class="row">${previous.length ? btn("back", I("arrow-left") + " Terug") : ""}<strong>${title}</strong></div><button class="icon" aria-label="Sluiten" data-a="close">${I("x", 21)}</button></div><div class="drawer">${html}</div>`;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
}
function pack(n) {
  const p = A.find((x) => x.n == n);
  const release = repo(p) + "/releases/tag/" + encodeURIComponent(p.release);
  const list = (items, t) =>
    items.length
      ? `<h3>${t}</h3>${items
          .map(
            (item) =>
              `<button class="chip" data-dep="${item
                .match(/^[\w.-]+/)[0]
                .toLowerCase()
                .replaceAll("_", "-")}">${esc(item)}</button>`,
          )
          .join("")}`
      : "";
  const recent = p.history.filter((h, i) => i < 3 || h[2] != "SUCCESS");
  show(
    "Pakketdetails",
    `<div class="split"><h1>${p.n}</h1><span class="pill ${statusClass(p.history[0])}">CI · ${status(p.history[0])}</span></div><p>${esc(p.desc)}</p>
 <div class="actions">${ext(repo(p), "Repository", "btn primary")} ${p.release ? ext(release, esc(p.release) + " · " + dt(p.date), "btn") : ""}</div>
 <div class="grid">${[
   ["Coverage", pct(p.cov), "Minimum " + p.min + "%"],
   ["Tests geslaagd", p.tests ?? "—", "Python " + p.pin],
   ["Python", p.pin, "Vereist " + esc(p.py)],
   [
     "GitHub-sterren",
     p.stars,
     p.issues + " open issue" + (p.issues == 1 ? "" : "s"),
   ],
 ]
   .map(
     (v) =>
       `<div><small>${v[0]}</small><b>${v[1]}</b><small>${v[2]}</small></div>`,
   )
   .join("")}</div>
 <div class="split"><strong>CI op main</strong>${p.job ? ext(p.job, "Testlog") : "Geen testlog"}</div>${ticks(p, 40)}<div class="split muted small"><span>${hist(p)} van ${p.history.length} commits groen</span><span>Nieuwste rechts →</span></div>
 <p class="small">Geteste Python-versies · ${p.matrix.join(" / ")}</p>${p.findings.length ? '<div class="note">' + p.findings.map(esc).join("<br>") + " · " + ext(gh + "/.github/issues/30", "Audit") + "</div>" : ""}
 ${p.prs.length ? "<h3>Open pull requests</h3>" + prlist(prs.filter((r) => r.p === p)) : ""}
 ${list(p.deps, "Runtime-dependencies")}${list(Object.values(p.optional).flat(), "Optionele dependencies")}
 <details class="margin"><summary>Ontwikkeling (${p.dev.length})</summary>${list(p.dev, "Test- en ontwikkeltools")}</details>
 <details class="margin"><summary>Onderhoud per epic</summary>${E.flatMap((e) => e.links.filter(([pkg]) => pkg == "python-" + p.n).map(([pkg, num]) => ext(repo(p) + "/pull/" + num, titles[e.id] + " · #" + num, "listrow"))).join("")}</details><h3>Laatste commits en eerdere fouten</h3>${recent.map((h) => `<a class="listrow" href="${repo(p)}/commit/${h[0]}/checks" target="_blank" rel="noopener"><span class="prtitle"><strong>${esc(h[3])}</strong><small>${h[0]} · ${dt(h[1])}</small></span><span class="chip ${statusClass(h)}">${status(h)}</span></a>`).join("")}`,
  );
}
function dep(k) {
  const a = deps[k],
    list = uniq(a.map((x) => x.range));
  show(
    "Dependencydetails",
    `<h1>${k}</h1><p>${uniq(a.map((x) => x.p)).length} pakketten · Alle soorten</p><div class="note">Template · <b>${esc(data.baseline[k] || "Geen standaardvereiste")}</b><br>Dit zijn de eisen in pyproject.toml. Verschillende grenzen kunnen dezelfde installatie toestaan.</div>${list
      .map(
        (v) =>
          `<h3>${esc(v)}</h3>${a
            .filter((x) => x.range == v)
            .map(
              (x) =>
                `<button data-p="${x.p.n}" class="listrow"><strong>${x.p.n}</strong><small>${x.kind} ${I("chevron-right", 14)}</small></button>`,
            )
            .join("")}`,
      )
      .join("")}`,
  );
}
function epic(id) {
  const e = E.find((x) => x.id == id);
  show(
    "Onderhoud · #" + id,
    `<span class="pill ${e.open ? "blue" : ""}">${e.open ? "Open" : "Afgerond"}</span><h1 class="margin">${titles[id]}</h1><p>${esc(e.title)}</p><div class="listrow margin"><span>${e.open ? "Bijgewerkt op" : "Afgerond op"}</span><strong>${dt(e.date)}</strong></div><div class="listrow"><span>Gekoppelde taken</span><strong>${e.total ? e.done + " van " + e.total : "Geen subtaken"}</strong></div><div class="actions">${ext(gh + "/.github/issues/" + e.id, "Bekijk epic en bewijs", "btn primary")}</div>${e.links.length ? "<h3>Vermelde PR’s (" + e.links.length + ")</h3>" + e.links.map(([n, num]) => ext(gh + "/" + n + "/pull/" + num, n + " #" + num, "listrow")).join("") : ""}`,
  );
}
function info() {
  show(
    "Bronnen en definities",
    `<h1>GitHub-gegevens</h1><p>${checkedAt} · Europe/Amsterdam</p><div class="note">PyFleet haalt vier keer per dag openbare gegevens op via GitHub Actions. De laatste geslaagde publicatie blijft zichtbaar bij een mislukte update.</div>
 <h3>Scope</h3><p>${A.length} actieve pakketten uit de openbare inventaris. De template telt niet mee in de pakketstatistieken. De aparte audit in #30 is voor het laatst bijgewerkt op ${dt(data.auditDate)}. Meldingen over PR’s kunnen daar langer blijven staan.</p>
 <h3>Tests en coverage</h3><p>Per pakket de eerste pytest-run van de geslaagde Python-job voor de ontwikkelversie op de vastgelegde main-commit. De aparte test met minimale dependencies telt niet mee. De gemiddelde coverage is het ongewogen gemiddelde van beschikbare percentages (${measured.length} van ${A.length}). Een streepje betekent dat de meting ontbreekt.</p>
 <h3>CI-geschiedenis</h3><p>Elke streep is de gecombineerde GitHub-checkstatus van één commit op main, met de nieuwste rechts. Groen is geslaagd, oranje is mislukt en grijs is nog niet bevestigd. De tabel toont 20 commits, het detailpaneel 40.</p>
 <h3>Updates en onderhoud</h3><p>Alle open PR’s uit de GitHub-inventaris zijn zichtbaar. De audit telt alleen automatische updates. Open epics staan vooraan, daarna volgen afgeronde epics op sluitingsdatum.</p>
 <div class="actions">${ext(gh + "/.github/issues/30", "Dashboard #30", "btn")}${ext(gh + "/python-maintenance/actions", "Verversingen", "btn")}</div>`,
  );
}
function exportCsv() {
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
    ...filtered().map((p) => [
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
function results() {
  $("#results").innerHTML =
    view == "onderhoud"
      ? epicRows()
      : view == "dependencies"
        ? depRows()
        : rows();
}
function render() {
  header();
  $("main").innerHTML =
    view == "overzicht"
      ? home()
      : view == "pakketten"
        ? heading(
            "Pakketten",
            "Vergelijk releases, coverage en CI op main.",
            `<button class="btn" aria-label="Exporteer CSV" data-a="csv">${I("download")} Exporteer CSV</button>`,
          ) + packagePanel()
        : view == "onderhoud"
          ? maintenance()
          : dependencies();
  results();
  document.title = nav[view][0] + " · PyFleet";
}
function route() {
  modal.close();
  const [page, mode] = location.hash.slice(1).split("/");
  view = Object.hasOwn(nav, page) ? page : "overzicht";
  q = "";
  filter = "all";
  sort = "n";
  dir = 1;
  epicSort = "recent";
  depKind = "all";
  if (["cov", "tests", "stars", "deps", "ci"].includes(mode)) {
    sort = mode;
    dir = ["ci", "cov"].includes(mode) ? 1 : -1;
  }
  if (mode == "pr") filter = "pr";
  render();
  window.scrollTo(0, 0);
}
function go(path) {
  if (location.hash == "#" + path) route();
  else location.hash = path;
}
const handlers = {
  back: () => {
    const [html, y] = previous.pop();
    modal.innerHTML = html;
    modal.scrollTop = y;
  },
  theme: () => {
    document.documentElement.classList.toggle("dark");
    header();
  },
  info,
  packs: () => go("pakketten"),
  epics: () => go("onderhoud"),
  all: () => go("pakketten"),
  cov: () => go("pakketten/cov"),
  rank: () => go("pakketten/" + metric),
  close: () => modal.close(),
  csv: exportCsv,
  pulls: () =>
    show(
      "Open pull requests",
      `<h1>${prs.length} open PR’s</h1><p>${bots} automatische updates.</p>${prlist(prs)}<div class="actions">${btn("prfilter", "Bekijk pakketten", "btn")}</div>`,
    ),
  prfilter: () => go("pakketten/pr"),
  ci: () =>
    show(
      "Continuous integration",
      `<h1>${green} van ${A.length} groen</h1><p>De balken tonen de laatste 40 commits per pakket, nieuwste rechts.</p><div class="note">${A.reduce((s, p) => s + p.history.length - hist(p), 0)} commits zonder groene status, verdeeld over ${A.filter((p) => hist(p) < p.history.length).length} pakketten.</div>${[
        ...A,
      ]
        .sort((a, b) => hist(a) - hist(b))
        .map(
          (p) =>
            `<button class="listrow" data-p="${p.n}"><strong>${p.n}</strong><span>${hist(p)}/${p.history.length}</span></button>${ticks(p, 40)}`,
        )
        .join("")}`,
    ),
  aresponses: () => dep("aresponses"),
  codecov: () =>
    show(
      "GitHub Action",
      `<h1>Codecov v${data.codecov?.[1] || "—"}</h1><p>${sameCodecov} van ${A.length} pakketten gebruiken de commit uit de template.</p><div class="note" style="overflow-wrap:anywhere">${data.codecov?.[0] || "Geen pin"}</div>${ext(gh + "/pypackage-template/blob/main/template/.github/workflows/tests.yaml", "Workflow in de template", "btn")}${A.map((p) => ext(repo(p) + "/blob/main/.github/workflows/tests.yaml", p.n + " · " + (p.codecov?.[1] || "—"), "listrow")).join("")}`,
    ),
  depinfo: () =>
    show(
      "Versie-eisen",
      "<h1>Dependencies vergelijken</h1><p>De tabel groepeert packages op naam en de versie-eis uit pyproject.toml. De versies in uv.lock kunnen afwijken van de minimale versie.</p><p>Filter op meerdere eisen om verschillen in ondergrenzen te bekijken. Open een dependency om de pakketten per eis te zien.</p>",
    ),
  reset: () => {
    q = "";
    filter = depKind = "all";
    render();
  },
};
document.addEventListener("click", (e) => {
  $("#tip").hidden = true;
  if (e.target === modal) {
    if (e.clientX < modal.getBoundingClientRect().left) modal.close();
    return;
  }
  let t = e.target.closest("[data-a],[data-sort],[data-p],[data-e],[data-dep]");
  if (!t) return;
  let a = t.dataset;
  if (a.a) handlers[a.a]();
  if (a.p) pack(a.p);
  if (a.e) epic(+a.e);
  if (a.dep) dep(a.dep);
  if (a.sort) {
    dir = sort == a.sort ? -dir : ["ci", "n"].includes(a.sort) ? 1 : -1;
    sort = a.sort;
    results();
  }
});
document.addEventListener("input", (e) => {
  if (e.target.type == "search") {
    q = e.target.value;
    results();
  }
});
document.addEventListener("change", (e) => {
  const k = e.target.dataset.select,
    v = e.target.value;
  if (k == "metric") {
    metric = v;
    $("#chart").innerHTML = chart();
    return;
  }
  if (k == "filter") filter = v;
  if (k == "epicSort") epicSort = v;
  if (k == "kind") depKind = v;
  if (k) results();
});
document.addEventListener("keydown", (e) => {
  if (
    e.key == "/" &&
    !modal.open &&
    document.activeElement.tagName != "INPUT"
  ) {
    e.preventDefault();
    $("input").focus();
  }
});
const tip = $("#tip");
document.addEventListener("pointerover", (e) => {
  let t = e.target.closest("[data-tip]");
  if (!t) {
    tip.hidden = true;
    return;
  }
  tip.textContent = t.dataset.tip;
  tip.hidden = false;
  let r = t.querySelector("i").getBoundingClientRect();
  tip.style.left =
    Math.max(
      8,
      Math.min(
        innerWidth - tip.offsetWidth - 8,
        r.left + (r.width - tip.offsetWidth) / 2,
      ),
    ) + "px";
  tip.style.top = Math.max(5, r.top - tip.offsetHeight - 8) + "px";
});
window.addEventListener("scroll", () => (tip.hidden = true));
window.addEventListener("hashchange", route);
route();
