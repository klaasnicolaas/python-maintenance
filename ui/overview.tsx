import { Link as RouteLink, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  CircleCheck,
  GitPullRequest,
  ListTodo,
  Package,
  ShieldCheck,
} from "lucide-react";
import { lazy, Suspense, useSyncExternalStore } from "react";
import { type Search, useFilters } from "../src/search";
import { Button } from "./button";
import { Card, CardContent } from "./card";
import { Events, Panel, Select, useDetail } from "./common";
import { fmt, pct, useFleet } from "./model";
import { Packages } from "./packages";

const DistributionChart = lazy(() => import("./distribution-chart"));
const desktop = "(min-width: 48rem)";
function watchWidth(notify: () => void) {
  const media = matchMedia(desktop);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}
function Distribution() {
  const wide = useSyncExternalStore(
    watchWidth,
    () => matchMedia(desktop).matches,
    () => false,
  );
  const { A, measured } = useFleet();
  const { state, update } = useFilters();
  const metric = state.metric ?? "tests",
    set = (metric: string) => update({ metric: metric as Search["metric"] }),
    open = useDetail();
  const options = { tests: "Tests", stars: "Stars", deps: "Dependencies" };
  const values = A.map((p) => ({
    p,
    name: p.n,
    value: metric === "deps" ? p.deps.length : p[metric],
  }));
  const top = values
    .filter((x): x is typeof x & { value: number } => x.value != null)
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  return (
    <Panel
      title={
        <>
          {options[metric]} by package
          <span className="block text-[13px] font-normal text-muted-foreground mt-1 tracking-normal">
            {
              {
                tests: "Tests passed on the development Python version",
                stars: "Stars on GitHub",
                deps: "Direct runtime dependencies",
              }[metric]
            }
          </span>
        </>
      }
      action={<Select label="Chart metric" options={options} set={set} value={metric} />}
    >
      <div className="hidden md:block">
        {wide && (
          <Suspense fallback={<div className="h-64" />}>
            <DistributionChart values={values} label={options[metric]} />
          </Suspense>
        )}
      </div>
      <div className="md:hidden">
        <p className="text-muted-foreground text-xs">Top 5</p>
        {top.map(({ p, value }) => (
          <Button
            variant="ghost"
            key={p.n}
            className="grid grid-cols-[1fr_34%_36px] w-full px-0 text-left whitespace-normal wrap-anywhere"
            onClick={() => open("package", p)}
          >
            <span>{p.n}</span>
            <span className="h-2 rounded-full bg-muted">
              <span
                className="block h-full rounded-full bg-(--purple)"
                style={{
                  width: `${(100 * value) / Math.max(1, top[0].value)}%`,
                }}
              />
            </span>
            <span className="text-right">{fmt(value)}</span>
          </Button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between text-muted-foreground mt-3 text-xs">
        <span>
          <span className="inline-block size-2.5 mr-2 bg-(--purple) rounded-xs" />
          {fmt(values.reduce((s, x) => s + (x.value ?? 0), 0))}{" "}
          {metric === "deps" ? "dependency entries" : options[metric].toLowerCase()}
          {metric === "tests" && measured.length < A.length
            ? ` · ${measured.length} measurements`
            : ""}
        </span>
        <Button variant="link" asChild>
          <RouteLink to="/packages/" search={{ sort: metric, desc: true }}>
            View ranking <ArrowRight />
          </RouteLink>
        </Button>
      </div>
    </Panel>
  );
}
export function Overview() {
  const open = useDetail();
  const { A, closed, opened, avg, green, passed, prs, bots, issues, queue } = useFleet();
  const navigate = useNavigate();
  const metrics = [
    [
      Package,
      "Packages",
      A.length,
      issues
        ? issues + (issues === 1 ? " audit finding" : " audit findings")
        : "Audit passed",
      () => navigate({ to: "/packages/" }),
    ],
    [
      CircleCheck,
      "CI passed",
      <>
        {green}
        <span className="text-muted-foreground text-base sm:text-xl font-medium">
          {" "}
          / {A.length}
        </span>
      </>,
      "Latest commit on main",
      () => open("ci"),
    ],
    [
      ShieldCheck,
      "Avg. coverage",
      pct(avg),
      `${passed} of ${A.length} meet target`,
      () => navigate({ to: "/packages/", search: { sort: "cov", desc: false } }),
    ],
    [
      GitPullRequest,
      "Open PRs",
      prs.length,
      bots + (bots === 1 ? " automated update" : " automated updates"),
      () => open("pulls"),
    ],
  ] as const;
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
        {metrics.map(([Icon, label, value, caption, click], i) => {
          const good = (i === 0 && !issues) || (i === 2 && passed === A.length);
          return (
            <Card key={label} className="metric py-0">
              <CardContent className="px-0">
                <Button
                  variant="ghost"
                  onClick={click}
                  className="relative block w-full text-left h-full whitespace-normal p-3 sm:p-5 rounded-[15px]"
                >
                  <span className="block pr-6 text-muted-foreground font-semibold text-xs sm:text-sm">
                    {label}
                    <span
                      className={
                        "metric-icon " +
                        [
                          "brand",
                          green === A.length ? "success" : "warning",
                          "info",
                          "warning",
                        ][i]
                      }
                    >
                      <Icon className="size-4 sm:size-5" />
                    </span>
                  </span>
                  <strong className="block text-2xl sm:text-[32px] tracking-tight font-bold my-2">
                    {value}
                  </strong>
                  <span
                    className={
                      "flex items-center gap-1 font-normal text-xs sm:text-[13px] " +
                      (good ? "text-(--green)" : "text-muted-foreground")
                    }
                  >
                    {good && <CircleCheck className="size-3.5" />}
                    {caption}
                  </span>
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <RouteLink
        to="/actions/"
        className="flex items-center gap-3 p-4 sm:px-5 rounded-xl border bg-card hover:border-primary/50"
      >
        <span className="brand rounded-lg p-2">
          <ListTodo className="size-5" />
        </span>
        <span className="flex-1">
          <strong>Action Center · {queue.length}</strong>
          <span className="block text-muted-foreground text-sm">
            {queue.length ? `${queue[0].scope} · ${queue[0].reason}` : "No open actions"}
          </span>
        </span>
        <ArrowRight className="size-4" />
      </RouteLink>
      {opened.length > 0 && (
        <Panel title="Ongoing maintenance">
          <Events items={opened} />
        </Panel>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <Distribution />
        <Panel
          title="Recently completed"
          action={
            <Button asChild variant="link" size="sm">
              <RouteLink to="/maintenance/">
                All epics <ArrowRight />
              </RouteLink>
            </Button>
          }
        >
          <Events items={closed.slice(0, 5)} />
        </Panel>
      </div>
      <Packages preview />
    </>
  );
}
