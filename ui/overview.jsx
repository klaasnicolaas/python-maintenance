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
  const options = { tests: "Tests", stars: "Sterren", deps: "Dependencies" };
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
      title={options[metric] + " per pakket"}
      action={
        <Select
          label="Grafiekwaarde"
          options={options}
          set={set}
          value={metric}
        />
      }
    >
      <div className="hidden md:block">
        <ChartContainer
          className="h-68 w-full aspect-auto"
          config={{ value: { label: options[metric], color: "var(--purple)" } }}
        >
          <BarChart data={values} margin={{ top: 8, right: 8, left: -16 }}>
            <CartesianGrid vertical={false} />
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
              fill="var(--color-value)"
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
          {fmt(values.reduce((s, x) => s + x.value, 0))}{" "}
          {metric === "deps" ? "vermeldingen" : options[metric].toLowerCase()}
          {metric === "tests" && measured.length < A.length
            ? " · " + measured.length + " metingen"
            : ""}
        </span>
        <Button variant="link" asChild>
          <a href={"#pakketten/" + metric}>
            Bekijk ranglijst <ArrowRight />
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
      "Pakketten",
      A.length,
      issues ? issues + " auditmeldingen" : "Conform de audit",
      () => (location.hash = "pakketten"),
    ],
    [
      CircleCheck,
      "CI geslaagd",
      green + " / " + A.length,
      "Laatste commit op main",
      () => open("ci"),
    ],
    [
      ShieldCheck,
      "Gem. coverage",
      pct(avg),
      passed + " van " + A.length + " op norm",
      () => (location.hash = "pakketten/cov"),
    ],
    [
      GitPullRequest,
      "Open PR’s",
      prs.length,
      bots + " automatische updates",
      () => open("pulls"),
    ],
  ];
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
        {metrics.map(([Icon, label, value, caption, click]) => (
          <Card key={label} className="py-0">
            <CardContent className="px-0">
              <Button
                variant="ghost"
                onClick={click}
                className="block w-full text-left h-auto whitespace-normal p-3 sm:p-5 rounded-xl"
              >
                <span className="flex items-center justify-between gap-1 text-[13px] sm:text-sm">
                  {label}
                  <Icon className="text-muted-foreground size-4" />
                </span>
                <strong className="block text-2xl sm:text-3xl tracking-tight font-semibold my-2">
                  {value}
                </strong>
                <span className="block font-normal text-xs text-muted-foreground">
                  {caption}
                </span>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      {issues > 0 && (
        <Link href={gh + "/.github/issues/30"}>Bekijk auditmeldingen</Link>
      )}
      {opened.length > 0 && (
        <Panel title="Lopend onderhoud">
          <Events items={opened} />
        </Panel>
      )}
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <Distribution />
        <Panel
          title="Recent afgerond"
          action={
            <Button asChild variant="ghost" size="sm">
              <a href="#onderhoud">
                Alle epics <ArrowRight />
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
