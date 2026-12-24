import {
  FileCode2,
  FilePenLine,
  GitCommitHorizontal,
  GitPullRequest,
  LockKeyhole,
} from "lucide-react";
import { useState } from "react";
import { classify, filters, type Report, reportSchema } from "../src/releases";
import { type Search, useFilters } from "../src/search";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";
import { Badge } from "./badge";
import { Button } from "./button";
import { Empty, Link, Panel, Select, Tools } from "./common";
import { Input } from "./input";
import { dt, fmt, repo, useFleet } from "./model";

function ReleaseDetails({ row }: { row: ReturnType<typeof classify> }) {
  const { p, pulls, local } = row;
  const url = repo(p);
  const diff = p.comparison;
  return (
    <div className="space-y-3 pb-2">
      <div className="flex flex-wrap gap-2">
        {diff.base && diff.state !== "identical" && (
          <Link href={`${url}/compare/${diff.base}...${diff.head}`}>Compare commits</Link>
        )}
        <Link href={`${url}/releases`}>GitHub releases</Link>
        {p.drafter && (
          <Link href={`${url}/actions/runs/${p.drafter.id}`}>
            Draft workflow · {p.drafter.status.toLowerCase()}
          </Link>
        )}
      </div>
      {diff.state === "unknown" ? (
        <p>Tag or comparison unavailable. Check the release on GitHub.</p>
      ) : diff.state === "new" ? (
        <p>
          No published baseline. Review the default branch before planning a first
          release.
        </p>
      ) : diff.state === "diverged" || diff.state === "behind" ? (
        <p>
          The release is outside the current branch history. Verify the base before
          planning a release.
        </p>
      ) : diff.state === "identical" ? (
        <p>The published tag matches the current branch head.</p>
      ) : (
        <p>
          {diff.sourceFiles == null
            ? "File comparison unavailable."
            : `${diff.sourceFiles}${diff.partial ? "+" : ""} changed file${diff.sourceFiles === 1 ? "" : "s"} under src/.`}{" "}
          {diff.partial ? "The file comparison may be incomplete. " : ""}Review packaging
          and dependency changes too.
        </p>
      )}
      {diff.commits.length > 0 && (
        <div className="space-y-1">
          <p className="font-semibold">Latest unreleased commits</p>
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
      <p className="text-muted-foreground">
        {local == null
          ? "Draft count unknown. Check GitHub releases or load a local report."
          : `Local release drafts · ${local}`}
      </p>
    </div>
  );
}
const cards = [
  ["source", FileCode2],
  ["ahead", GitCommitHorizontal],
  ["pr", GitPullRequest],
  ["draft", FilePenLine],
] as const;
export function Releases() {
  const { A } = useFleet();
  const { state, update, q, search } = useFilters();
  const [report, setReport] = useState<Report>();
  const [error, setError] = useState(false);
  const rows = A.map((p) => classify(p, report)).sort(
    (a, b) =>
      Number(b.flags.source) - Number(a.flags.source) || a.p.n.localeCompare(b.p.n),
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
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map(([id, Icon]) => (
          <Button
            variant="outline"
            aria-pressed={selected === id}
            key={id}
            onClick={() => filter(selected === id ? "all" : id)}
            className="h-auto p-4 flex-col items-start gap-1 rounded-xl aria-pressed:outline-2 aria-pressed:outline-primary"
          >
            <span className="flex w-full items-center gap-2 justify-between text-muted-foreground text-xs sm:text-sm whitespace-normal text-left">
              {filters[id]}
              <Icon className="text-primary" />
            </span>
            <strong className="text-2xl">{rows.filter((r) => r.flags[id]).length}</strong>
          </Button>
        ))}
      </div>
      <Panel
        title={`Packages · ${visible.length} of ${A.length}`}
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
        <p className="text-muted-foreground mb-2 text-sm">
          Counts show packages. Source changes include files under <code>src/</code>.
          Commit counts also include maintenance work.
        </p>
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
                    <span className="grid flex-1 min-w-0 items-center gap-2 sm:grid-cols-[1.4fr_1fr_1fr_1fr]">
                      <span className="font-semibold wrap-anywhere">{p.n}</span>
                      <span className="text-muted-foreground font-normal wrap-anywhere">
                        {p.release || "—"}
                        {p.date && (
                          <span className="ml-2 sm:ml-0 sm:block text-xs">
                            {dt(p.date)}
                          </span>
                        )}
                      </span>
                      <span className="tabular-nums">
                        {count == null
                          ? "—"
                          : `${fmt(count)} commit${count === 1 ? "" : "s"}`}
                      </span>
                      <span className="flex flex-wrap gap-1">
                        <Badge
                          variant="secondary"
                          className={
                            flags.unknown
                              ? "warning"
                              : flags.source
                                ? "brand"
                                : flags.identical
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
        <p className="text-sm text-muted-foreground">
          A successful draft workflow does not confirm an unpublished release. Run{" "}
          <code className="wrap-anywhere">
            python3 drafts.py &gt; ~/pyfleet-drafts.json
          </code>{" "}
          in a local PyFleet checkout with GitHub CLI access. Counts stay in this tab
          until you leave the page.
        </p>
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
            className="mt-3 max-w-sm cursor-pointer"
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
