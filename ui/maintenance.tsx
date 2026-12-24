import type { ColumnDef } from "@tanstack/react-table";
import { Check, ChevronRight, Clock3, Package } from "lucide-react";
import { useMemo } from "react";
import { type Search, useFilters } from "../src/search";
import { Badge } from "./badge";
import { Button } from "./button";
import {
  Empty,
  Events,
  Link,
  Panel,
  Pulls,
  Row,
  Select,
  Stat,
  Tools,
  useDetail,
} from "./common";
import { ColumnMenu, DataTable, useDataTable } from "./data-table";
import { gh, useFleet } from "./model";
import { Progress } from "./progress";

export function Maintenance() {
  const { E, prs, titles, closed, opened } = useFleet();
  const { state, update, q, search } = useFilters();
  const sort = state.order ?? "recent";
  const set = (order: string) => update({ order: order as Search["order"] });
  const list = E.filter((e) =>
    `${titles[e.id]} ${e.title} #${e.id}`.toLowerCase().includes(q.toLowerCase()),
  );
  if (sort === "old") list.sort((a, b) => a.date.localeCompare(b.date));
  if (sort === "size") list.sort((a, b) => b.total - a.total);
  return (
    <>
      <Panel
        title={`Open pull requests · ${prs.length}`}
        action={<Link href={`${gh}/.github/issues/30`}>GitHub audit</Link>}
      >
        <Pulls items={prs} />
      </Panel>
      <Panel
        title={
          <span className="flex gap-2 items-center">
            Epics
            {q ? (
              <Badge variant="secondary">
                {list.length}/{E.length}
              </Badge>
            ) : (
              <>
                <Badge variant="secondary" className="info">
                  <Stat icon={Clock3} label="Open">
                    {opened.length}
                  </Stat>
                </Badge>
                <Badge variant="secondary" className="success">
                  <Stat icon={Check} label="Completed">
                    {closed.length}
                  </Stat>
                </Badge>
              </>
            )}
          </span>
        }
        action={
          <Tools q={q} search={search} hint="Search by title or #…">
            <Select
              label="Sort epics"
              value={sort}
              set={set}
              options={{
                recent: "Newest first",
                old: "Oldest first",
                size: "Most tasks",
              }}
            />
          </Tools>
        }
      >
        {list.length ? <Events items={list} /> : <Empty reset={() => search("")} />}
      </Panel>
    </>
  );
}

const requirement = (variants: string[]) =>
  variants.length > 1 ? `${variants.length} variants` : variants[0];
const columns: ColumnDef<{
  k: string;
  types: string;
  count: number;
  variants: string[];
}>[] = [
  {
    accessorKey: "k",
    header: "Name",
    enableHiding: false,
    sortDescFirst: false,
    cell: ({ getValue }) => (
      <Button variant="link" className="p-0">
        {getValue<string>()}
      </Button>
    ),
  },
  { accessorKey: "types", header: "Type", sortDescFirst: false },
  { accessorKey: "count", header: "Packages", sortDescFirst: true },
  {
    id: "requirements",
    header: "Version requirements",
    accessorFn: (x) => requirement(x.variants),
    sortDescFirst: false,
    cell: ({ getValue }) => <Badge variant="secondary">{getValue<string>()}</Badge>,
  },
];
export function Dependencies() {
  const { A, deps, sameCodecov, sameMock, data } = useFleet();
  const { state, update, q, search } = useFilters();
  const kind = state.kind ?? "all";
  const set = (kind: string) => update({ kind: kind as Search["kind"] });
  const open = useDetail();
  const list = useMemo(
    () =>
      Object.entries(deps)
        .filter(([k]) => k.includes(q.toLowerCase()))
        .map(([k, arr]) => {
          const a = arr.filter((x) => ["all", "diff", x.kind].includes(kind));
          const variants = [...new Set(a.map((x) => x.range))];
          return {
            k,
            count: new Set(a.map((x) => x.p)).size,
            variants,
            types: [...new Set(a.map((x) => x.kind))].join(", "),
          };
        })
        .filter((x) => x.count && (kind !== "diff" || x.variants.length > 1))
        .sort((a, b) => a.k.localeCompare(b.k)),
    [q, kind, deps],
  );
  const table = useDataTable(list, columns, { id: "count", desc: true });
  return (
    <>
      <section aria-label="Template matches">
        <h2 className="mb-2 text-sm text-muted-foreground">Template matches</h2>
        <div className="grid grid-cols-2 gap-3">
          {(
            [
              ["aresponses", data.baseline.aresponses?.replace("==", ""), sameMock],
              ["Codecov", data.codecov?.[1], sameCodecov],
            ] as const
          ).map(([name, value, count]) => (
            <Button
              key={name}
              variant="outline"
              className="block text-left h-auto p-3 sm:p-4 bg-card rounded-xl"
              onClick={() =>
                name === "Codecov" ? open("codecov") : open("dependency", name)
              }
            >
              <span className="flex items-center justify-between font-semibold">
                {name}
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </span>
              <span className="flex gap-1 items-center justify-between text-xs my-2 text-muted-foreground">
                <span>{value || "—"}</span>
                <span>
                  {count}/{A.length}
                  <span className="sr-only"> match the template</span>
                </span>
              </span>
              <Progress
                aria-label={`${name} template matches`}
                value={(100 * count) / A.length}
                className={count === A.length ? "h-1.5 [&>div]:bg-(--green)" : "h-1.5"}
              />
            </Button>
          ))}
        </div>
      </section>
      <Panel
        title={`pyproject.toml · ${list.length}`}
        action={
          <Tools q={q} search={search} hint="Search dependencies…">
            <Select
              label="Dependency type"
              value={kind}
              set={set}
              options={{
                all: "All types",
                Runtime: "Runtime",
                Development: "Development",
                Optional: "Optional",
                diff: "Multiple requirements",
              }}
            />
            <ColumnMenu table={table} />{" "}
          </Tools>
        }
      >
        {!list.length ? (
          <Empty
            reset={() => {
              update({ q: undefined, kind: undefined });
            }}
          />
        ) : (
          <DataTable
            table={table}
            label="Dependencies"
            onOpen={(x) => open("dependency", x.k)}
            compact={({ k, count, variants, types }) => (
              <Row
                key={k}
                title={k}
                sub={
                  <span className="flex items-center gap-2 flex-wrap">
                    <Stat icon={Package} label="Packages">
                      {count}
                    </Stat>
                    <span>{requirement(variants)}</span>· {types}
                  </span>
                }
                onClick={() => open("dependency", k)}
              />
            )}
          />
        )}
      </Panel>
    </>
  );
}
