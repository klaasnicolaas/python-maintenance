import { useRef, useLayoutEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetClose,
  SheetDescription,
} from "./sheet";
import { ArrowLeft, X } from "lucide-react";
import { Button } from "./button";
import { Badge } from "./badge";
import { Link, Row, State, Pulls, History, useDetail } from "./common";
import {
  A,
  E,
  gh,
  repo,
  green,
  hist,
  prs,
  dt,
  pct,
  titles,
  checkedAt,
  deps,
  sameCodecov,
  measured,
} from "./model";

function PackageDetails({ p }) {
  const open = useDetail();
  return (
    <>
      <State commit={p.history[0]} />
      <p>{p.desc}</p>
      <div className="flex flex-wrap gap-2">
        <Link href={repo(p)}>Repository</Link>
        {p.release && (
          <Link
            href={repo(p) + "/releases/tag/" + encodeURIComponent(p.release)}
          >
            {p.release} · {dt(p.date)}
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[
          ["Coverage", pct(p.cov), "Minimum " + p.min + "%"],
          ["Geslaagde tests", p.tests ?? "—", "Python " + p.pin],
          ["Python", p.pin, "Vereist " + p.py],
          ["GitHub-sterren", p.stars, p.issues + " open issues"],
        ].map(([label, v, hint]) => (
          <div key={label} className="p-3 bg-muted rounded-lg text-xs">
            {label}
            <strong className="block my-1 text-xl">{v}</strong>
            {hint}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <h2>CI op main</h2>
        {p.job ? <Link href={p.job}>Testlog</Link> : "Geen testlog"}
      </div>
      <History p={p} n={40} />
      <p>
        {hist(p)} van {p.history.length} commits groen · Nieuwste rechts
        <br />
        Python {p.matrix.join(" / ")}
      </p>
      {p.findings.length > 0 && (
        <div>
          {p.findings.join(" · ")}{" "}
          <Link href={gh + "/.github/issues/30"}>Audit</Link>
        </div>
      )}
      {p.prs.length > 0 && (
        <>
          <h2>Open pull requests</h2>
          <Pulls items={prs.filter((r) => r.p === p)} />
        </>
      )}
      {Object.entries({
        Runtime: p.deps,
        Optioneel: Object.values(p.optional).flat(),
        Ontwikkeling: p.dev,
      }).map(
        ([kind, items]) =>
          items.length > 0 && (
            <details key={kind} open={kind === "Runtime"}>
              <summary className="font-medium cursor-pointer py-2">
                {kind} ({items.length})
              </summary>
              <div className="flex flex-wrap gap-2">
                {items.map((item, i) => (
                  <Button
                    key={i}
                    size="sm"
                    className="whitespace-normal h-auto py-2"
                    variant="outline"
                    onClick={() =>
                      open(
                        "dependency",
                        item
                          .match(/^[\w.-]+/)[0]
                          .toLowerCase()
                          .replaceAll("_", "-"),
                      )
                    }
                  >
                    {item}
                  </Button>
                ))}
              </div>
            </details>
          ),
      )}
      <details>
        <summary className="cursor-pointer py-2 font-medium">
          Onderhoud per epic
        </summary>
        {E.flatMap((e) =>
          e.links
            .filter(([pkg]) => pkg === "python-" + p.n)
            .map(([pkg, num]) => (
              <Row
                key={e.id + "-" + num}
                href={repo(p) + "/pull/" + num}
                title={titles[e.id] + " · #" + num}
              />
            )),
        )}
      </details>
      <h2>Laatste commits en eerdere afwijkingen</h2>
      <div className="divide-y">
        {p.history
          .filter((h, i) => i < 3 || h[2] !== "SUCCESS")
          .map((h) => (
            <Row
              key={h[0]}
              title={h[3]}
              sub={h[0] + " · " + dt(h[1])}
              href={repo(p) + "/commit/" + h[0] + "/checks"}
            >
              <State commit={h} />
            </Row>
          ))}
      </div>
    </>
  );
}
function Content({ type, item: x }) {
  const open = useDetail();
  if (type === "package") return <PackageDetails p={x} />;
  if (type === "epic")
    return (
      <>
        <Badge variant="secondary">
          {x.open ? "Open" : "Afgerond"} · {dt(x.date)}
        </Badge>
        <p>{x.title}</p>
        <p>
          {x.done} van {x.total} taken afgerond
        </p>
        <Link href={gh + "/.github/issues/" + x.id}>Epic #{x.id}</Link>
        <h2>Pull requests · {x.links.length}</h2>
        <div className="divide-y">
          {x.links.map(([n, num]) => (
            <Row
              key={n + num}
              href={gh + "/" + n + "/pull/" + num}
              title={n + " #" + num}
            />
          ))}
        </div>
      </>
    );
  if (type === "dependency") {
    const matches = deps[x] || [];
    return (
      <>
        <p>{new Set(matches.map((a) => a.p)).size} pakketten · Alle soorten</p>
        <p>Template · {data.baseline[x] || "Geen standaardvereiste"}</p>
        {[...new Set(matches.map((a) => a.range))].map((range) => (
          <div key={range}>
            <h2>{range}</h2>
            {matches
              .filter((a) => a.range === range)
              .map(({ p, kind }, i) => (
                <Row
                  key={i}
                  title={p.n}
                  sub={kind}
                  onClick={() => open("package", p)}
                />
              ))}
          </div>
        ))}
      </>
    );
  }
  if (type === "ci")
    return (
      <>
        <p>
          {green} van {A.length} groen. De balken tonen maximaal 40 commits per
          pakket, nieuwste rechts.
        </p>
        {[...A]
          .sort((a, b) => hist(a) - hist(b))
          .map((p) => (
            <div key={p.n}>
              <Row
                title={p.n + " · " + hist(p) + "/" + p.history.length}
                onClick={() => open("package", p)}
              />
              <History p={p} n={40} />
            </div>
          ))}
      </>
    );
  if (type === "pulls")
    return (
      <>
        <Pulls items={prs} />
        <Button asChild>
          <a href="#pakketten/pr">Bekijk pakketten</a>
        </Button>
      </>
    );
  if (type === "codecov")
    return (
      <>
        <p>
          {sameCodecov} van {A.length} pakketten gebruiken de commit uit de
          template.
        </p>
        <code>{data.codecov?.[0] || "Geen pin"}</code>
        <Link
          href={
            gh +
            "/pypackage-template/blob/main/template/.github/workflows/tests.yaml"
          }
        >
          Template
        </Link>
      </>
    );
  return (
    <>
      <p>{checkedAt} · Europe/Amsterdam</p>
      <p>
        PyFleet leest vier keer per dag openbare GitHub-gegevens. Bij een
        mislukte update blijft de vorige publicatie zichtbaar.
      </p>
      <h2>Audit</h2>
      <p>
        {A.length} actieve pakketten en de template. De wekelijkse audit van{" "}
        {dt(data.auditDate)} kan achterlopen op de actuele PR’s.
      </p>
      <h2>Tests en coverage</h2>
      <p>
        We gebruiken de eerste pytest-run van de geslaagde Python-job voor de
        ontwikkelversie op main. Het gemiddelde telt elk gemeten pakket één keer
        mee ({measured.length} van {A.length}). Een streepje betekent dat de
        meting ontbreekt.
      </p>
      <h2>CI op main</h2>
      <p>
        Elke streep is één commit. Groen is geslaagd, oranje is mislukt en grijs
        is onbekend of nog bezig. De nieuwste commit staat rechts.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={gh + "/.github/issues/30"}>Audit #30</Link>
        <Link href={gh + "/python-maintenance/actions"}>Verversingen</Link>
      </div>
    </>
  );
}
export function Details({ stack, set }) {
  const current = stack.at(-1),
    ref = useRef(null);
  useLayoutEffect(() => {
    if (ref.current) ref.current.scrollTop = current?.scroll || 0;
  }, [current]);
  const { type, item } = current || {};
  const name = {
    package: item?.n,
    epic: titles[item?.id],
    dependency: item,
    ci: "CI op main",
    pulls: "Open pull requests",
    codecov: "Codecov v" + data.codecov?.[1],
    info: "Gegevensbronnen",
  }[type];
  return (
    <Sheet
      open={!!current}
      onOpenChange={(v) => {
        if (!v) set([]);
      }}
    >
      <SheetContent
        showCloseButton={false}
        className="w-full sm:max-w-lg gap-0"
      >
        <div className="flex items-center border-b gap-2 p-3">
          {stack.length > 1 && (
            <Button
              variant="ghost"
              aria-label="Terug"
              onClick={() => set(stack.slice(0, -1))}
            >
              <ArrowLeft />
            </Button>
          )}
          <SheetTitle className="flex-1 wrap-anywhere px-1">
            {name || "Details"}
          </SheetTitle>
          <SheetDescription className="sr-only">
            Details van PyFleet
          </SheetDescription>
          <SheetClose asChild>
            <Button variant="ghost" className="size-11" aria-label="Sluiten">
              <X />
            </Button>
          </SheetClose>
        </div>
        <div
          ref={ref}
          id="details"
          className="overflow-y-auto overscroll-contain p-5 space-y-4 wrap-anywhere pb-[calc(2rem+env(safe-area-inset-bottom))]"
        >
          {current && <Content {...current} />}
        </div>
      </SheetContent>
    </Sheet>
  );
}
