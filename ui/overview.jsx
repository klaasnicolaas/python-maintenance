import { useState } from "react";
import { BarChart, Bar, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./chart";
import {
  Package,
  CircleCheck,
  ShieldCheck,
  GitPullRequest,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent } from "./card";
import { Button } from "./button";
import { Panel, Select, Events, useDetail, Link } from "./common";
import {
  A,
  closed,
  opened,
  avg,
  pct,
  green,
  passed,
  prs,
  bots,
  issues,
  gh,
  fmt,
  measured,
} from "./model";
import { Packages } from "./packages";

function Distribution() {
  const [metric, set] = useState("tests"),
    open = useDetail();
  const options = { tests: "Tests", stars: "Stars", deps: "Dependencies" };
  const values = A.map((p) => ({
    p,
    name: p.n,
    value: metric === "deps" ? p.deps.length : p[metric],
  }));
  const top = values
    .filter((x) => x.value != null)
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
      action={
        <Select
          label="Chart metric"
          options={options}
          set={set}
          value={metric}
        />
      }
    >
      <div className="hidden md:block">
        <ChartContainer
          className="h-64 w-full aspect-auto"
          config={{ value: { label: options[metric], color: "var(--purple)" } }}
        >
          <BarChart data={values} margin={{ top: 8, right: 8, left: -16 }}>
            <defs>
              <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="var(--purple)" />
                <stop offset="1" stopColor="#6152de" />
              </linearGradient>
            </defs>
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 3"
              stroke="var(--border)"
            />
            <XAxis
              dataKey="name"
              tickLine={false}
              axisLine={false}
              minTickGap={20}
              tickMargin={10}
            />
            <YAxis tickLine={false} axisLine={false} allowDecimals={false} />
            <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
            <Bar
              dataKey="value"
              fill="url(#barGradient)"
              radius={[4, 4, 0, 0]}
              className="cursor-pointer"
              isAnimationActive={false}
              onClick={(entry) => open("package", entry.payload.p)}
            />
          </BarChart>
        </ChartContainer>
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
                  width: (100 * value) / Math.max(1, top[0].value) + "%",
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
          {fmt(values.reduce((s, x) => s + x.value, 0))}{" "}
          {metric === "deps"
            ? "dependency entries"
            : options[metric].toLowerCase()}
          {metric === "tests" && measured.length < A.length
            ? " · " + measured.length + " measurements"
            : ""}
        </span>
        <Button variant="link" asChild>
          <a href={"#packages/" + metric}>
            View ranking <ArrowRight />
          </a>
        </Button>
      </div>
    </Panel>
  );
}
export function Overview() {
  const open = useDetail();
  const metrics = [
    [
      Package,
      "Packages",
      A.length,
      issues
        ? issues + (issues === 1 ? " audit finding" : " audit findings")
        : "Audit passed",
      () => (location.hash = "packages"),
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
      passed + " of " + A.length + " meet target",
      () => (location.hash = "packages/cov"),
    ],
    [
      GitPullRequest,
      "Open PRs",
      prs.length,
      bots + (bots === 1 ? " automated update" : " automated updates"),
      () => open("pulls"),
    ],
  ];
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
      {issues > 0 && (
        <Link href={gh + "/.github/issues/30"}>View audit findings</Link>
      )}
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
              <a href="#maintenance">
                All epics <ArrowRight />
              </a>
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
