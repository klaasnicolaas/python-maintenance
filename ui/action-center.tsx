import {
  ArrowUpRight,
  CheckCircle2,
  CircleAlert,
  ClipboardCheck,
  Clock3,
} from "lucide-react";
import { categories, priorities } from "../src/actions";
import { type Search, useFilters } from "../src/search";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";
import { Badge } from "./badge";
import { Button } from "./button";
import { Card } from "./card";
import { Empty, Link, Panel, resultCount, Select, Tools } from "./common";
import { useFleet } from "./model";

const groups = [
  ["fix", CircleAlert, "bg-(--sand) text-amber-900 dark:text-amber-200"],
  ["review", ClipboardCheck, "brand"],
  ["watch", Clock3, "bg-muted text-muted-foreground"],
] as const;
export function ActionCenter() {
  const { queue } = useFleet();
  const { state, update, q, search } = useFilters();
  const priority = state.priority ?? "all";
  const category = state.category ?? "all";
  const filtered = queue.filter(
    (item) =>
      (category === "all" ||
        item.category === category ||
        (category === "regression" && item.trend)) &&
      [
        item.title,
        item.scope,
        item.reason,
        item.next,
        ...(item.runs ?? []).map((r) => r.name),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const visible = filtered.filter(
    (item) => priority === "all" || priority === item.priority,
  );
  const reset = () => update({ category: undefined, priority: undefined, q: undefined });
  return (
    <>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {groups.map(([id, Icon, color]) => {
          const pressed = priority === id;
          return (
            <Card
              key={id}
              className={`p-0 gap-0 ${pressed ? "ring-2 ring-primary" : ""}`}
            >
              <Button
                variant="ghost"
                aria-pressed={pressed}
                onClick={() => update({ priority: pressed ? undefined : id })}
                className="grid h-full max-sm:content-start grid-cols-[auto_1fr] sm:grid-cols-[auto_1fr_auto] items-center gap-2 rounded-xl p-3 sm:p-4 text-left whitespace-normal"
              >
                <span className={`p-1.5 sm:p-2 rounded-lg ${color}`}>
                  <Icon className="size-4 sm:size-5" />
                </span>
                <span className="max-sm:col-span-2 max-sm:row-start-2 text-xs sm:text-sm text-muted-foreground">
                  {priorities[id]}
                </span>
                <strong className="text-xl sm:text-2xl">
                  {filtered.filter((a) => a.priority === id).length}
                </strong>
              </Button>
            </Card>
          );
        })}
      </div>
      <Panel
        title={
          <span aria-live="polite">
            Actions · {resultCount(visible.length, queue.length)}
          </span>
        }
        action={
          <Tools q={q} search={search} hint="Search actions…">
            <Select
              label="Action type"
              value={category}
              options={{ all: "All types", ...categories }}
              set={(v) => update({ category: v as Search["category"] })}
            />
            {(q || priority !== "all" || category !== "all") && visible.length > 0 && (
              <Button variant="ghost" onClick={reset}>
                Clear filters
              </Button>
            )}
          </Tools>
        }
      >
        {!queue.length ? (
          <div className="flex items-center justify-center py-10 gap-2">
            <CheckCircle2 className="size-5 text-(--green)" />
            No open actions
          </div>
        ) : !visible.length ? (
          <Empty reset={reset} />
        ) : (
          <div className="divide-y">
            {visible.map((item) => (
              <article
                key={item.scope + item.category}
                className="py-4 first:pt-1 last:pb-1 grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-1.5 items-center"
              >
                <div className="flex flex-wrap gap-2 items-center wrap-anywhere">
                  <Badge
                    variant="secondary"
                    className={groups.find(([id]) => id === item.priority)?.[2]}
                  >
                    {priorities[item.priority]}
                  </Badge>
                  <span className="font-semibold text-sm">{item.scope}</span>
                </div>
                <h2 className="col-span-2 text-base leading-snug wrap-anywhere">
                  {item.title}
                </h2>
                <p className="col-span-2 text-sm text-muted-foreground wrap-anywhere">
                  {item.reason}
                </p>
                <Accordion className="col-span-2" type="single" collapsible>
                  <AccordionItem value="next">
                    <AccordionTrigger className="w-fit flex-none items-center gap-1 py-2 text-primary [&>svg]:translate-y-0">
                      Next step
                      {item.runs?.length
                        ? ` · ${item.runs.length} ${item.runs.length === 1 ? "check" : "checks"}`
                        : ""}
                    </AccordionTrigger>
                    <AccordionContent className="pb-1 space-y-3">
                      <p>{item.next}</p>
                      {item.trend && <Link href={item.trend}>View trend</Link>}
                      {!!item.runs?.length && (
                        <div className="col-span-2 flex gap-2 flex-wrap">
                          {item.runs.map((run) => (
                            <Button
                              key={run.id}
                              size="sm"
                              variant="outline"
                              className="max-sm:min-h-11 max-w-full h-auto py-2 whitespace-normal"
                              asChild
                            >
                              <a
                                href={`${item.base}/actions/runs/${run.id}`}
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                <span className="sr-only">{run.state} </span>
                                {run.name}
                                <ArrowUpRight />
                              </a>
                            </Button>
                          ))}
                        </div>
                      )}
                    </AccordionContent>
                  </AccordionItem>
                </Accordion>
                <div className="row-start-1 col-start-2">
                  <Link href={item.href}>
                    {
                      {
                        pr: "Open PR",
                        issue: "View issue",
                        publication: "Inspect release",
                        downstream: item.href.includes("/pull/")
                          ? "Open PR"
                          : "View file",
                        ci: "View checks",
                        coverage: "Inspect job",
                        regression: "View trend",
                        audit: "View audit",
                      }[item.category]
                    }
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
