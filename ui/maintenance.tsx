import type { ColumnDef } from "@tanstack/react-table";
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
  Tools,
  useDetail,
} from "./common";
import { ColumnMenu, DataTable, useDataTable } from "./data-table";

import { gh, useFleet } from "./model";

export function Maintenance() {
  const { E, prs, titles } = useFleet();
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
        title={`Epics · ${list.length}`}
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
      <div className="grid gap-3 sm:grid-cols-2">
        {(
          [
            ["aresponses", data.baseline.aresponses?.replace("==", ""), sameMock],
            ["Codecov", data.codecov?.[1], sameCodecov],
          ] as const
        ).map(([name, value, count]) => (
          <Panel
            key={name}
            title={`${name} · ${value || "—"}`}
            action={
              <Button
                variant="outline"
                onClick={() =>
                  name === "Codecov" ? open("codecov") : open("dependency", name)
                }
              >
                View
              </Button>
            }
          >
            {count} of {A.length} match the template
          </Panel>
        ))}
      </div>
      <Panel
        title={`Dependencies · ${list.length}`}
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
        <p className="text-muted-foreground mb-4">
          These requirements come from pyproject.toml. Versions in uv.lock may differ.
        </p>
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
                  count +
                  (count === 1 ? " package · " : " packages · ") +
                  requirement(variants) +
                  " · " +
                  types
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
