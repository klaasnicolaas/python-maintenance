import { useQuery } from "@tanstack/react-query";
import {
  Box,
  CalendarDays,
  FlaskConical,
  ShieldCheck,
  Star,
  Workflow,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { type Search, useFilters } from "../src/search";
import {
  type Archive,
  changes,
  historySchema,
  type Metric,
  metrics,
  regressions,
  regressionText,
  series,
  shift,
  statuses,
} from "../src/trends";
import { Button } from "./button";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./chart";
import { Panel, Select } from "./common";
import { Input } from "./input";
import { dt, fmt, useFleet } from "./model";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

const icons = {
  coverage: ShieldCheck,
  tests: FlaskConical,
  ci: Workflow,
  stars: Star,
  dependencies: Box,
};
const keys = Object.keys(metrics) as Metric[];
const ranges = { "7": "7 days", "30": "30 days", "90": "90 days", "365": "365 days" };
type Point = ReturnType<typeof series>[number];
function display(point: Point, key: Metric) {
  const value = point[key];
  if (value == null) return "—";
  if (typeof value === "string") return statuses[value];
  return fmt(value) + (key === "coverage" ? "%" : "");
}
export function Trends() {
  const { data, A } = useFleet();
  const { state, update } = useFilters();
  const pack = A.find((p) => p.n === state.project) ?? A[0];
  const days = state.days ?? "30";
  const today = data.updated.slice(0, 10);
  const min = shift(today, -364);
  const end =
    state.until && state.until >= min && state.until <= today ? state.until : today;
  const requested = shift(end, 1 - Number(days));
  const start = requested.localeCompare(min) < 0 ? min : requested;
  const id = pack.repositoryId;
  const history = useQuery({
    queryKey: ["history", id, data.updated],
    queryFn: async ({ signal }) => {
      const res = await fetch(
        `${import.meta.env.BASE_URL}history/${id}.json?v=${encodeURIComponent(data.updated)}`,
        { signal },
      );
      if (!res.ok) throw Error("History unavailable");
      return historySchema.parse(await res.json());
    },
    staleTime: 300000,
    retry: 1,
  });
  return (
    <>
      <div className="flex flex-wrap gap-3 items-end">
        <div className="space-y-1">
          <span className="block text-xs text-muted-foreground">Package</span>
          <Select
            label="Package"
            value={pack.n}
            options={Object.fromEntries(A.map((p) => [p.n, p.n]))}
            set={(project) => update({ project })}
          />
        </div>
        <div className="space-y-1">
          <span className="block text-xs text-muted-foreground">Period</span>
          <Select
            label="Period"
            value={days}
            options={ranges}
            set={(v) => update({ days: v as Search["days"] })}
          />
        </div>
        <label htmlFor="until" className="text-xs text-muted-foreground">
          Ending on
          <Input
            id="until"
            className="mt-1 text-foreground"
            type="date"
            min={min}
            max={today}
            value={end}
            onChange={(e) => {
              if (e.target.validity.valid) update({ until: e.target.value || undefined });
            }}
          />
        </label>
        {end !== today && (
          <Button variant="ghost" onClick={() => update({ until: undefined })}>
            Today
          </Button>
        )}
      </div>
      {history.data ? (
        <HistoryView rows={history.data} start={start} end={end} name={pack.n} />
      ) : history.isError ? (
        <Panel title="History unavailable">
          <Button onClick={() => history.refetch()}>Retry</Button>
        </Panel>
      ) : (
        <p role="status">Loading measurements…</p>
      )}
    </>
  );
}
function HistoryView({
  rows,
  start,
  end,
  name,
}: {
  rows: Archive;
  start: string;
  end: string;
  name: string;
}) {
  const { state, update } = useFilters();
  const metric = state.trend ?? "coverage";
  const points = series(rows, start, end);
  const observed = points.filter((p) => rows[p.date]);
  const last = observed.at(-1);
  if (!last)
    return (
      <Panel title="No measurements">
        No snapshots for {name} in this period. Choose another date range.
      </Panel>
    );
  const delta = changes(rows, start, end);
  const signals = regressions(rows, end);
  const runtimeChanges = delta.filter((change) =>
    [...change.added, ...change.removed].some((item) =>
      /^(runtime|Python|extra\/[^:]+):/.test(item),
    ),
  );
  return (
    <>
      {(signals.length > 0 ||
        (metric !== "dependencies" && runtimeChanges.length > 0)) && (
        <div className="flex flex-wrap gap-2">
          {signals.map((signal) => (
            <Button
              variant="outline"
              key={signal.metric}
              className="warning whitespace-normal h-auto"
              onClick={() => update({ trend: signal.metric })}
            >
              {regressionText(signal)}
            </Button>
          ))}
          {metric !== "dependencies" && runtimeChanges.length > 0 && (
            <Button
              variant="outline"
              className="whitespace-normal h-auto"
              onClick={() => update({ trend: "dependencies" })}
            >
              Runtime or Python changes · {runtimeChanges.length}
            </Button>
          )}
        </div>
      )}
      <div className="grid gap-2 sm:gap-3 grid-cols-2 sm:grid-cols-3 lg:grid-cols-5">
        {keys.map((key) => {
          const Icon = icons[key];
          const active = key === metric;
          return (
            <Button
              key={key}
              variant="outline"
              aria-pressed={active}
              onClick={() => update({ trend: key })}
              className={`block h-auto text-left rounded-xl p-3 sm:p-4 last:max-sm:col-span-2 ${active ? "outline-2 outline-primary text-primary" : ""}`}
            >
              <span className="flex gap-2 items-center text-muted-foreground text-xs sm:text-sm">
                <Icon className={active ? "text-primary" : ""} />
                {metrics[key]}
              </span>
              <strong className="block text-2xl tracking-tight mt-2">
                {display(last, key)}
              </strong>
            </Button>
          );
        })}
      </div>
      <Panel
        title={`${metrics[metric]} · ${name}`}
        action={
          <span className="text-xs text-muted-foreground flex items-center gap-1">
            <CalendarDays className="size-4" />
            {dt(start)} – {dt(end)} UTC
          </span>
        }
      >
        <p className="text-sm text-muted-foreground mb-4">
          {last.date !== end && <>Latest {dt(last.date)} · </>}
          {observed.length} of {points.length} days recorded
        </p>
        {metric === "ci" ? (
          <div className="flex flex-wrap gap-1" aria-label="Daily CI results" role="img">
            {points.map((p) => (
              <span
                key={p.date}
                title={`${dt(p.date)} · ${display(p, "ci")}`}
                className={`h-8 flex-1 min-w-2 rounded-sm ${p.ci === "SUCCESS" ? "bg-(--green)" : p.ci === "FAILURE" || p.ci === "ERROR" ? "bg-(--amber)" : p.ci === "PENDING" || p.ci === "EXPECTED" ? "bg-(--blue)" : "bg-border"}`}
              />
            ))}
          </div>
        ) : observed.length === 1 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-sm">
              <span>First snapshot</span>
              <strong>
                {display(last, metric) === "—" ? "Unavailable" : display(last, metric)}
              </strong>
            </div>
            <div aria-hidden className="flex gap-0.5">
              {points.map((p) => (
                <span
                  key={p.date}
                  className={`h-6 flex-1 rounded-sm ${p[metric] == null ? "bg-border" : "bg-primary"}`}
                />
              ))}
            </div>
          </div>
        ) : points.some((p) => p[metric] != null) ? (
          <ChartContainer
            className="h-56 w-full aspect-auto"
            config={{ [metric]: { label: metrics[metric], color: "var(--primary)" } }}
          >
            <LineChart data={points} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickFormatter={(v) => dt(v).slice(0, -5)}
                minTickGap={28}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis
                width={48}
                domain={metric === "coverage" ? [0, 100] : [0, "auto"]}
                unit={metric === "coverage" ? "%" : ""}
                allowDecimals={metric === "coverage"}
                tickLine={false}
                axisLine={false}
              />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Line
                dataKey={metric}
                stroke="var(--primary)"
                strokeWidth={2}
                dot={{ r: 3, fill: "var(--primary)", strokeWidth: 0 }}
                connectNulls={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        ) : (
          <p>No measurements for this metric.</p>
        )}
        {metric === "ci" && (
          <div className="flex flex-wrap gap-x-4 gap-y-2 mt-3 text-xs text-muted-foreground">
            {[
              ["Passed", "bg-(--green)"],
              ["Failed", "bg-(--amber)"],
              ["Pending", "bg-(--blue)"],
              ["Unknown / missing", "bg-border"],
            ].map(([label, tone]) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <span className={`size-2.5 rounded-xs ${tone}`} />
                {label}
              </span>
            ))}
          </div>
        )}
        {metric === "dependencies" && (
          <p className="mt-2 text-xs text-muted-foreground">
            Runtime + development + optional
          </p>
        )}
        {observed.length === 1 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Trend available after the next snapshot.
          </p>
        )}
      </Panel>
      {metric === "dependencies" && (
        <Panel title="Requirement changes">
          {delta.length
            ? delta.map((change) => (
                <div key={change.day} className="py-2 space-y-1 wrap-anywhere">
                  <strong>
                    {runtimeChanges.includes(change) ? "Runtime / Python · " : ""}
                    {dt(change.day)} vs {dt(change.previous)}
                  </strong>
                  {change.removed.map((item) => (
                    <div key={item}>Removed · {item}</div>
                  ))}
                  {change.added.map((item) => (
                    <div key={item}>Added · {item}</div>
                  ))}
                </div>
              ))
            : observed.length === 1
              ? "Waiting for a second snapshot."
              : "No changes detected."}
        </Panel>
      )}
      <Panel title="Daily snapshots">
        <section
          aria-label="Snapshot history"
          // biome-ignore lint/a11y/noNoninteractiveTabindex: Allow keyboard scrolling through long histories.
          tabIndex={0}
          className="max-h-80 overflow-auto"
        >
          <Table aria-label="Daily measurements">
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                {keys.map((k) => (
                  <TableHead
                    key={k}
                    className={metric === k ? "text-primary" : "max-sm:hidden"}
                  >
                    {metrics[k]}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {observed.reverse().map((p) => (
                <TableRow key={p.date}>
                  <TableCell>{dt(p.date)}</TableCell>
                  {keys.map((k) => (
                    <TableCell
                      key={k}
                      className={metric === k ? "font-semibold" : "max-sm:hidden"}
                    >
                      {display(p, k)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </Panel>
    </>
  );
}
