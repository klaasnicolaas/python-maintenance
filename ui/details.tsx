import { Link as RouteLink } from "@tanstack/react-router";
import { ArrowLeft, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import type { Pack } from "../src/schema";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";
import { Badge } from "./badge";
import { Button } from "./button";
import type { Detail } from "./common";
import { History, Link, Pulls, Row, State, useDetail } from "./common";
import { dt, gh, hist, pct, repo, useFleet } from "./model";
import { Progress } from "./progress";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "./sheet";

function PackageDetails({ p }: { p: Pack }) {
  const { E, titles, prs } = useFleet();
  const open = useDetail();
  return (
    <>
      <State commit={p.history[0]} />
      <p>{p.desc}</p>
      <div className="flex flex-wrap gap-2">
        <Link href={repo(p)}>Repository</Link>
        <Button asChild variant="outline">
          <RouteLink to="/trends/" search={{ project: p.n }}>
            View trends
          </RouteLink>
        </Button>
        <Button asChild variant="outline">
          <RouteLink to="/releases/" search={{ q: p.n, project: p.n }}>
            Review release
          </RouteLink>
        </Button>
        {p.release && (
          <Link href={`${repo(p)}/releases/tag/${encodeURIComponent(p.release)}`}>
            {p.release} · {dt(p.date)}
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[
          ["Coverage", pct(p.cov), `Minimum ${p.min}%`],
          ["Tests passed", p.tests ?? "—", `Python ${p.pin}`],
          ["Python", p.pin, `Requires ${p.py}`],
          [
            "GitHub stars",
            p.stars,
            p.issues + (p.issues === 1 ? " open issue" : " open issues"),
          ],
        ].map(([label, v, hint]) => (
          <div key={label} className="p-3 bg-muted rounded-lg text-xs">
            {label}
            <strong className="block my-1 text-xl">{v}</strong>
            {hint}
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between">
        <h2>CI on main</h2>
        {p.job ? <Link href={p.job}>Test log</Link> : "No test log"}
      </div>
      <History p={p} n={40} />
      <p>
        {hist(p)} of {p.history.length} commits passed · Latest on the right
        <br />
        Python {p.matrix.join(" / ")}
      </p>
      {p.findings.length > 0 && (
        <div>
          {p.findings.join(" · ")} <Link href={`${gh}/.github/issues/30`}>Audit</Link>
        </div>
      )}
      {p.prs.length > 0 && (
        <>
          <h2>Open pull requests</h2>
          <Pulls items={prs.filter((r) => r.p === p)} />
        </>
      )}
      <Accordion type="multiple" defaultValue={["Runtime"]}>
        {Object.entries({
          Runtime: p.deps,
          Optional: Object.values(p.optional).flat(),
          Development: p.dev,
        }).map(
          ([kind, items]) =>
            items.length > 0 && (
              <AccordionItem key={kind} value={kind}>
                <AccordionTrigger>
                  {kind} ({items.length})
                </AccordionTrigger>
                <AccordionContent>
                  <div className="flex flex-wrap gap-2">
                    {items.map((item) => (
                      <Button
                        key={item}
                        size="sm"
                        className="whitespace-normal h-auto py-2"
                        variant="outline"
                        onClick={() =>
                          open(
                            "dependency",
                            item
                              .split(/[^\w.-]/)[0]
                              .toLowerCase()
                              .replaceAll("_", "-"),
                          )
                        }
                      >
                        {item}
                      </Button>
                    ))}
                  </div>
                </AccordionContent>
              </AccordionItem>
            ),
        )}
        <AccordionItem value="epics">
          <AccordionTrigger>Maintenance by epic</AccordionTrigger>
          <AccordionContent>
            {E.flatMap((e) =>
              e.links
                .filter(([pkg]) => pkg === `python-${p.n}`)
                .map(([_pkg, num]) => (
                  <Row
                    key={`${e.id}-${num}`}
                    href={`${repo(p)}/pull/${num}`}
                    title={`${titles[e.id]} · #${num}`}
                  />
                )),
            )}
          </AccordionContent>
        </AccordionItem>
      </Accordion>
      <h2>Recent commits and earlier CI issues</h2>
      <div className="divide-y">
        {p.history
          .filter((h, i) => i < 3 || h[2] !== "SUCCESS")
          .map((h) => (
            <Row
              key={h[0]}
              title={h[3]}
              sub={`${h[0]} · ${dt(h[1])}`}
              href={`${repo(p)}/commit/${h[0]}/checks`}
            >
              <State commit={h} />
            </Row>
          ))}
      </div>
    </>
  );
}
function Content({ type, item: x }: Detail) {
  const { A, green, prs, checkedAt, deps, sameCodecov, measured, data } = useFleet();
  const open = useDetail();
  if (type === "package") return <PackageDetails p={x} />;
  if (type === "epic")
    return (
      <>
        <Badge variant="secondary">
          {x.open ? "Open" : "Completed"} · {dt(x.date)}
        </Badge>
        <p>{x.title}</p>
        <p>
          {x.done} of {x.total} {x.total === 1 ? "task" : "tasks"} completed
        </p>
        {x.total > 0 && (
          <Progress aria-label="Task completion" value={(100 * x.done) / x.total} />
        )}
        <Link href={`${gh}/.github/issues/${x.id}`}>Epic #{x.id}</Link>
        <h2>Pull requests · {x.links.length}</h2>
        <div className="divide-y">
          {x.links.map(([n, num]) => (
            <Row key={n + num} href={`${gh}/${n}/pull/${num}`} title={`${n} #${num}`} />
          ))}
        </div>
      </>
    );
  if (type === "dependency") {
    const matches = deps[x] || [];
    const count = new Set(matches.map((a) => a.p)).size;
    return (
      <>
        <p>
          {count} {count === 1 ? "package" : "packages"} · All types
        </p>
        <p>Template · {data.baseline[x] || "No default requirement"}</p>
        {[...new Set(matches.map((a) => a.range))].map((range) => (
          <div key={range}>
            <h2>{range}</h2>
            {matches
              .filter((a) => a.range === range)
              .map(({ p, kind }) => (
                <Row
                  key={p.n + kind}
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
          {green} of {A.length} packages passed CI. Each bar shows up to 40 commits, with
          the latest on the right.
        </p>
        {[...A]
          .sort((a, b) => hist(a) - hist(b))
          .map((p) => (
            <div key={p.n}>
              <Row
                title={`${p.n} · ${hist(p)}/${p.history.length}`}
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
          <RouteLink to="/packages/" search={{ filter: "pr" }}>
            View packages
          </RouteLink>
        </Button>
      </>
    );
  if (type === "codecov")
    return (
      <>
        <p>
          {sameCodecov} of {A.length} packages use the same commit as the template.
        </p>
        <code>{data.codecov?.[0] || "No pin"}</code>
        <Link
          href={`${gh}/pypackage-template/blob/main/template/.github/workflows/tests.yaml`}
        >
          Template
        </Link>
      </>
    );
  return (
    <>
      <p>{checkedAt} · Europe/Amsterdam</p>
      <p>
        PyFleet refreshes public GitHub data four times a day. If a refresh fails, the
        last successful update stays visible.
      </p>
      <h2>Audit</h2>
      <p>
        {A.length} active packages and the template. The weekly audit from{" "}
        {dt(data.auditDate)} may not reflect the latest pull requests.
      </p>
      <h2>Tests and coverage</h2>
      <p>
        We use the first pytest run from the successful CI job for the development Python
        version on main. Each package with a measurement counts equally towards average
        coverage ({measured.length} of {A.length}
        ). A dash indicates missing data.
      </p>
      <h2>CI on main</h2>
      <p>
        Each mark represents a commit. Green means passed, orange means failed and grey
        means pending or unknown. The latest commit is on the right.
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={`${gh}/.github/issues/30`}>Audit #30</Link>
        <Link href={`${gh}/python-maintenance/actions`}>Refresh history</Link>
      </div>
    </>
  );
}
export function Details({
  stack,
  set,
}: {
  stack: Detail[];
  set: (next: Detail[]) => void;
}) {
  const { titles, data } = useFleet();
  const current = stack.at(-1),
    ref = useRef<HTMLDivElement>(null);
  const scroll = current?.scroll ?? 0;
  const key = current?.item ?? current?.type;
  useLayoutEffect(() => {
    if (ref.current && key) ref.current.scrollTop = scroll;
  }, [key, scroll]);
  const name = !current
    ? undefined
    : current.type === "package"
      ? current.item.n
      : current.type === "epic"
        ? titles[current.item.id]
        : current.type === "dependency"
          ? current.item
          : {
              ci: "CI on main",
              pulls: "Open pull requests",
              codecov: `Codecov v${data.codecov?.[1]}`,
              info: "Data sources",
            }[current.type];
  return (
    <Sheet
      open={!!current}
      onOpenChange={(v) => {
        if (!v) set([]);
      }}
    >
      <SheetContent showCloseButton={false} className="w-full sm:max-w-lg gap-0">
        <div className="flex items-center border-b gap-2 p-3">
          {stack.length > 1 && (
            <Button
              variant="ghost"
              aria-label="Back"
              onClick={() => set(stack.slice(0, -1))}
            >
              <ArrowLeft />
            </Button>
          )}
          <SheetTitle className="flex-1 wrap-anywhere px-1">
            {name || "Details"}
          </SheetTitle>
          <SheetDescription className="sr-only">PyFleet details</SheetDescription>
          <SheetClose asChild>
            <Button variant="ghost" className="size-11" aria-label="Close">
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
