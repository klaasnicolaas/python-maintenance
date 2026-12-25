import { Link as RouteLink, useRouterState } from "@tanstack/react-router";
import { ArrowLeft, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { sourceWarnings, timestamp } from "../src/freshness";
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
import { Distribution } from "./distribution";
import { PackageHealth } from "./health";
import { dt, gh, hist, pct, repo, useFleet } from "./model";
import { Progress } from "./progress";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle } from "./sheet";

function PackageDetails({ p }: { p: Pack }) {
  const registry = useRouterState({
    select: (s) => s.matches.at(-1)?.routeId === "/pypi",
  });
  const { E, titles, prs } = useFleet();
  const open = useDetail();
  return (
    <>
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
      {registry && <Distribution p={p} />}
      <PackageHealth p={p} />
      {!registry && (
        <Accordion type="single" collapsible>
          <AccordionItem value="pypi">
            <AccordionTrigger className="py-2">
              PyPI · {p.pypi?.status === "verified" ? p.pypi.version : "Unknown"}
            </AccordionTrigger>
            <AccordionContent>
              <Distribution p={p} />
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
      {!!p.consumers?.length && (
        <Accordion type="single" collapsible>
          <AccordionItem value="consumers">
            <AccordionTrigger className="py-2">
              Downstream · {p.consumers.filter((c) => c.state === "Adopted").length}/
              {p.consumers.length} adopted
            </AccordionTrigger>
            <AccordionContent className="space-y-3">
              {p.consumers.map((c) => (
                <div
                  key={c.repo}
                  className="flex flex-wrap gap-2 items-center text-xs wrap-anywhere"
                >
                  <Link href={`https://github.com/${c.repo}/blob/HEAD/${c.path}`}>
                    {c.repo}
                  </Link>
                  <Badge variant="outline">{c.state}</Badge>
                  {c.version ?? "?"} · {c.requires ?? "?"}
                  {c.prs.map((pr) => (
                    <Link
                      key={pr.num}
                      href={`https://github.com/${c.repo}/pull/${pr.num}`}
                    >
                      #{pr.num} · {pr.status.join(" · ")}
                    </Link>
                  ))}
                </div>
              ))}
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
      <div className="grid grid-cols-2 gap-3">
        {[
          ["Coverage", pct(p.cov), `Minimum ${p.min}%`],
          ["Tests passed", p.tests ?? "—", `Python ${p.pin}`],
          ["Python", p.pin, `Requires ${p.py}`],
          [
            "GitHub stars",
            p.stars,
            p.triage
              ? `${p.triage.items.length}${p.triage.partial ? "+" : ""} in issue triage`
              : p.issues + (p.issues === 1 ? " open issue" : " open issues"),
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
        <Badge variant="secondary">
          {hist(p)}/{p.history.length} passed
        </Badge>
      </div>
      <History p={p} n={40} />
      <div className="flex gap-2 flex-wrap items-center text-xs">
        Python{" "}
        {p.matrix.map((v) => (
          <Badge key={v} variant="outline">
            {v}
          </Badge>
        ))}
      </div>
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
                              .trim()
                              .split(/[^\w.-]/)[0]
                              .toLowerCase()
                              .replace(/[-_.]+/g, "-"),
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
      <h2>Recent commits & CI issues</h2>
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
          {x.done}/{x.total} tasks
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
          {count} {count === 1 ? "package" : "packages"}
        </p>
        <p>Template · {data.baseline[x] || "No pin"}</p>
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
        <Badge variant="secondary">
          {green}/{A.length} passed
        </Badge>
        <p className="text-xs text-muted-foreground">Last 40 commits · Latest →</p>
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
          {sameCodecov}/{A.length} match the template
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
      <dl className="divide-y">
        {[
          ...sourceWarnings(data, Date.now()).map((w) => ["Check", w]),
          ["Updated", `${checkedAt} · Amsterdam`],
          ["Refresh checks", "4× daily"],
          ["Inventory", `${A.length} Python packages + template`],
          ["Weekly audit", timestamp(data.auditDate)],
          ["Epic activity", timestamp(data.epicUpdated)],
          ["Coverage", `${measured.length}/${A.length} measured`],
          ["Downloads", "PyPI Stats · Daily"],
          ["Unavailable", "—"],
        ].map(([label, value]) => (
          <div key={label + value} className="flex justify-between gap-3 py-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium text-right">{value}</dd>
          </div>
        ))}
      </dl>
      <Accordion type="multiple">
        {[
          [
            "Refresh & audit",
            "Times are in Amsterdam. Unchanged checks can skip a build. A failed refresh keeps the last snapshot. Epic edits do not renew the weekly audit.",
          ],
          [
            "Tests & coverage",
            "First pytest run from the successful development Python job on main. Each measured package has equal weight.",
          ],
          [
            "CI history",
            "One mark per commit, latest on the right. Green means passed, orange failed, grey pending or unknown.",
          ],
          [
            "Releases",
            "Source changes count files under src/. Commits include maintenance. A successful draft workflow does not confirm a private draft. Publishing is manual.",
          ],
          [
            "Dependencies",
            "Requirements come from pyproject.toml and may differ from uv.lock.",
          ],
          [
            "PyPI",
            "Published versions are compared with GitHub releases. Python requirements are compared with the default branch. Download counts exclude known mirrors.",
          ],
        ].map(([label, body]) => (
          <AccordionItem value={label} key={label}>
            <AccordionTrigger>{label}</AccordionTrigger>
            <AccordionContent>{body}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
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
