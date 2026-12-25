import {
  BadgeCheck,
  CircleCheck,
  CircleX,
  GitCommitHorizontal,
  LockKeyhole,
  ScanSearch,
  Wrench,
} from "lucide-react";
import { useState } from "react";
import { classify, filters, guidance, type Report, reportSchema } from "../src/releases";
import { type Search, useFilters } from "../src/search";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";
import { Badge } from "./badge";
import { Button } from "./button";
import { Empty, Link, Panel, resultCount, Select, Stat, Tools } from "./common";
import { Input } from "./input";
import { dt, fmt, repo, useFleet } from "./model";

function ReleaseDetails({ row }: { row: ReturnType<typeof classify> }) {
  const { p, pulls, local } = row;
  const url = repo(p);
  const diff = p.comparison;
  const pub = p.publication;
  const validation = p.validation;
  const next = guidance(p);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-x-4">
        {diff.base && diff.state !== "identical" && (
          <Link variant="link" href={`${url}/compare/${diff.base}...${diff.head}`}>
            Compare commits
          </Link>
        )}
        <Link variant="link" href={`${url}/releases`}>
          GitHub releases
        </Link>
      </div>
      {(p.drafter || pub) && (
        <dl className="grid grid-cols-[auto_1fr] lg:grid-cols-[repeat(3,auto_auto)] lg:w-fit lg:[&>dd]:mr-4 items-center gap-x-3 text-xs sm:text-sm [&>dt]:text-muted-foreground [&>dd]:min-w-0">
          {p.drafter && (
            <>
              <dt>Draft workflow</dt>
              <dd>
                <Link variant="link" href={`${url}/actions/runs/${p.drafter.id}`}>
                  <span className="capitalize">{p.drafter.status.toLowerCase()}</span>
                </Link>
              </dd>
            </>
          )}
          {pub && (
            <>
              <dt>Publication</dt>
              <dd>
                {pub.run ? (
                  <Link variant="link" href={`${url}/actions/runs/${pub.run}`}>
                    {pub.state}
                  </Link>
                ) : (
                  pub.state
                )}
              </dd>
              {pub.files && (
                <>
                  <dt>PyPI</dt>
                  <dd>
                    <Link
                      variant="link"
                      href={`https://pypi.org/project/${p.name}/${p.release.replace(/^v/i, "")}/#files`}
                    >
                      {pub.files.join(" + ") || "No files"}
                    </Link>
                  </dd>
                </>
              )}
            </>
          )}
        </dl>
      )}
      {(validation || next) && (
        <div className="space-y-1 text-sm wrap-anywhere">
          <Link href={`${url}/commit/${diff.head}`}>
            Validation · {diff.head.slice(0, 8)}
          </Link>
          {next && <p>{next}</p>}
          <p>
            {!validation
              ? "Downstream · Not tested"
              : validation.state === "Expired"
                ? "Downstream · Revalidate this commit"
                : `${validation.state} · ${validation.scope} · ${validation.version}`}
          </p>
        </div>
      )}
      {diff.state === "unknown" ? (
        <p>Tag or comparison unavailable.</p>
      ) : diff.state === "new" ? (
        <p>No published baseline.</p>
      ) : diff.state === "diverged" || diff.state === "behind" ? (
        <p>Release outside branch history. Verify the base.</p>
      ) : diff.state === "ahead" ? (
        <p>
          {diff.sourceFiles == null
            ? "File comparison unavailable."
            : `${fmt(diff.sourceFiles)}${diff.partial ? "+" : ""} changed file${diff.sourceFiles === 1 ? "" : "s"} in src/`}{" "}
          {diff.partial && "Partial comparison."}
        </p>
      ) : null}
      {p.audit && diff.state === "ahead" && (
        <div className="space-y-1 text-sm wrap-anywhere">
          <p className="font-semibold">PyPI wheel → default branch</p>
          <p>
            Python · {p.audit.python ?? "Unknown"} → {p.py}
          </p>
          <p>Package files · {p.audit.files.join(", ") || "Identical"}</p>
          {p.audit.removed.map((dep) => (
            <div key={dep}>
              <span className="text-muted-foreground">Published · </span>
              <code>{dep}</code>
            </div>
          ))}
          {p.audit.added.map((dep) => (
            <div key={dep}>
              <span className="text-muted-foreground">Branch · </span>
              <code>{dep}</code>
            </div>
          ))}
        </div>
      )}
      {diff.commits.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold">Unreleased commits</p>
          {diff.commits.map(([sha, title]) => (
            <a
              target="_blank"
              rel="noopener noreferrer"
              key={sha}
              className="block text-primary hover:underline wrap-anywhere py-1"
              href={`${url}/commit/${sha}`}
            >
              <code>{sha.slice(0, 7)}</code> {title}
            </a>
          ))}
        </div>
      )}
      {diff.state === "ahead" && !diff.commits.length && (
        <Link href={`${url}/commit/${diff.head}`}>
          Latest commit · {diff.head.slice(0, 7)}
        </Link>
      )}
      {pulls.map((pr) => (
        <a
          key={pr.num}
          href={`${url}/pull/${pr.num}`}
          target="_blank"
          rel="noopener noreferrer"
          className="block text-primary wrap-anywhere hover:underline"
        >
          {pr.signals?.draft ? "Draft" : "Open"} release PR #{pr.num} · {pr.title}
        </a>
      ))}
      {local === 0 && <p className="text-muted-foreground">Local drafts · {local}</p>}
    </div>
  );
}
const cards = [
  ["recommended", CircleCheck],
  ["blocked", CircleX],
  ["review", ScanSearch],
  ["maintenance", Wrench],
  ["identical", BadgeCheck],
] as const;
export function Releases() {
  const { A } = useFleet();
  const { state, update, q, search } = useFilters();
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState(false);
  const rows = A.map((p) => classify(p, report)).sort(
    (a, b) => a.priority - b.priority || a.p.n.localeCompare(b.p.n),
  );
  const selected = state.release ?? "all";
  const visible = rows.filter(
    ({ flags, p }) =>
      flags[selected] &&
      `${p.n} ${p.release}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  const filter = (release: Search["release"]) =>
    update({ release: release === "all" ? undefined : release, project: undefined });
  const reset = () => update({ release: undefined, project: undefined, q: undefined });
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {cards.map(([id, Icon]) => (
          <Button
            variant="outline"
            aria-pressed={selected === id}
            key={id}
            onClick={() => filter(selected === id ? "all" : id)}
            className="last:col-span-2 lg:last:col-span-1 h-auto p-4 flex-col justify-start items-start gap-1 rounded-xl aria-pressed:outline-2 aria-pressed:outline-primary"
          >
            <span className="flex w-full items-start gap-2 justify-between text-muted-foreground text-xs sm:text-sm whitespace-normal text-left">
              {filters[id]}
              <Icon className="text-primary" />
            </span>
            <strong className="mt-auto text-2xl">
              {rows.filter((r) => r.flags[id]).length}
            </strong>
          </Button>
        ))}
      </div>
      <Panel
        title={`Packages · ${resultCount(visible.length, A.length)}`}
        action={
          <Tools q={q} search={search} hint="Search package or tag…">
            <Select
              label="Release status"
              options={filters}
              value={selected}
              set={(v) => filter(v as Search["release"])}
            />
            {(selected !== "all" || q) && visible.length > 0 && (
              <Button variant="ghost" onClick={reset}>
                Clear filters
              </Button>
            )}
          </Tools>
        }
      >
        {selected === "local" && !report ? (
          <p className="py-4">Load a report below to view local drafts.</p>
        ) : !visible.length ? (
          <Empty reset={reset} />
        ) : (
          <Accordion
            type="single"
            collapsible
            value={state.project ?? ""}
            onValueChange={(v) => update({ project: v || undefined })}
          >
            {visible.map((row) => {
              const { p, label, flags } = row;
              const count = p.comparison.ahead;
              return (
                <AccordionItem key={p.n} value={p.n}>
                  <AccordionTrigger className="items-center gap-2 hover:no-underline">
                    <span className="grid flex-1 min-w-0 items-center grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1 sm:grid-cols-[2fr_1fr_5rem_1fr]">
                      <span className="font-semibold wrap-anywhere">
                        <span>{p.n}</span>
                        {row.reason && (
                          <span className="hidden sm:block text-xs font-normal text-muted-foreground">
                            {row.reason}
                          </span>
                        )}
                      </span>
                      <span className="max-sm:row-start-2 text-muted-foreground font-normal wrap-anywhere text-xs sm:text-sm">
                        {p.release || "—"}
                        {p.date && (
                          <span className="ml-2 sm:ml-0 sm:block text-xs">
                            {dt(p.date)}
                          </span>
                        )}
                      </span>
                      <span className="max-sm:row-start-2 text-right text-xs sm:text-sm">
                        <Stat icon={GitCommitHorizontal} label="Commits">
                          {count == null ? "—" : fmt(count)}
                        </Stat>
                      </span>
                      <span className="flex flex-wrap gap-1 max-sm:max-w-32 justify-end">
                        <Badge
                          variant={flags.blocked ? "destructive" : "secondary"}
                          className={
                            flags.review
                              ? "warning"
                              : flags.recommended || flags.identical
                                ? "success"
                                : ""
                          }
                        >
                          {label}
                        </Badge>
                        {flags.pr && <Badge variant="outline">Release PR</Badge>}
                        {flags.draft && <Badge variant="outline">Draft PR</Badge>}
                        {flags.local && (
                          <Badge variant="outline">
                            {row.local} local draft{row.local === 1 ? "" : "s"}
                          </Badge>
                        )}
                      </span>
                      {row.warnings && (
                        <span className="col-span-full text-xs font-medium">
                          {row.warnings}
                        </span>
                      )}
                      {row.reason && (
                        <span className="col-span-2 text-xs text-muted-foreground font-normal sm:hidden">
                          {row.reason}
                        </span>
                      )}
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>
                    <ReleaseDetails row={row} />
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        )}
      </Panel>
      <Panel
        title="Private release drafts"
        action={<LockKeyhole className="size-4 text-muted-foreground" />}
      >
        <Accordion type="single" collapsible className="max-w-xl">
          <AccordionItem value="report">
            <AccordionTrigger>Generate a local report</AccordionTrigger>
            <AccordionContent className="text-muted-foreground">
              <p>
                Run from PyFleet with GitHub CLI access. The report stays in this tab.
              </p>
              <code className="block wrap-anywhere bg-muted p-2 mt-2 rounded-md">
                python3 drafts.py &gt; ~/pyfleet-drafts.json
              </code>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        {report ? (
          <div className="flex gap-2 flex-wrap items-center mt-3">
            <span>
              Report from {dt(report.generated)} ·{" "}
              {rows.filter((r) => r.flags.local).length} packages with drafts ·{" "}
              {rows.filter((r) => r.local == null).length} unknown
            </span>
            <Button
              variant="outline"
              onClick={() => {
                setReport(undefined);
                if (selected === "local") filter("all");
              }}
            >
              Remove report
            </Button>
          </div>
        ) : (
          <Input
            aria-label="Load local draft counts"
            type="file"
            className="max-w-sm cursor-pointer"
            accept=".json"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              e.target.value = "";
              try {
                if (file.size > 100000) throw Error();
                const parsed = reportSchema.parse(JSON.parse(await file.text()));
                setReport(parsed);
                setError(false);
                update({ release: "local", project: undefined, q: undefined });
                window.scrollTo(0, 0);
              } catch {
                setError(true);
              }
            }}
          />
        )}
        {error && (
          <p role="alert">Invalid report. Choose a JSON file generated by drafts.py.</p>
        )}
      </Panel>
    </>
  );
}
