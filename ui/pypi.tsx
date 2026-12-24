import type { ColumnDef } from "@tanstack/react-table";
import { useMemo } from "react";
import { distribution } from "../src/pypi";
import { type Search, useFilters } from "../src/search";
import { Button } from "./button";
import { Card } from "./card";
import { Empty, Panel, Row, Select, Tools, useDetail } from "./common";
import { DataTable, useDataTable } from "./data-table";
import { Comparison, count, periods } from "./distribution";
import { useFleet } from "./model";

type Entry = ReturnType<typeof distribution>;
const filters = {
  all: "All distributions",
  version: "Version differs",
  python: "Python differs",
  missing: "Missing metadata",
  stats: "Missing statistics",
};
const columns: ColumnDef<Entry>[] = [
  {
    id: "name",
    header: "Distribution",
    accessorFn: (r) => r.p.name,
    cell: ({ row }) => (
      <Button variant="link" className="px-0">
        {row.original.p.name}
      </Button>
    ),
  },
  {
    id: "version",
    header: "PyPI",
    accessorFn: (r) => r.info?.version,
    cell: ({ row }) => row.original.info?.version ?? "—",
  },
  { id: "release", header: "GitHub", accessorFn: (r) => r.p.release || "—" },
  { id: "python", header: "Python on PyPI", accessorFn: (r) => r.info?.requires || "—" },
  {
    id: "branch",
    header: "Python in repo",
    accessorFn: (r) => r.p.py || "—",
  },
  {
    id: "comparison",
    header: "Comparison",
    accessorFn: (r) => r.label,
    cell: ({ row }) => <Comparison row={row.original} />,
  },
  ...Object.entries(periods).map(
    ([id, header]): ColumnDef<Entry> => ({
      id,
      header,
      sortDescFirst: true,
      sortingFn: "basic",
      accessorFn: (r) => r.stats?.[id as keyof typeof periods] ?? undefined,
      cell: ({ getValue }) => (
        <span className="tabular-nums">{count(getValue<number>())}</span>
      ),
    }),
  ),
];
export function PyPI() {
  const { A } = useFleet();
  const { state, update, q, search } = useFilters();
  const open = useDetail();
  const filter = state.registry ?? "all";
  const rows = useMemo(() => A.map(distribution), [A]);
  const visible = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.flags[filter] &&
          [r.p.name, r.p.n].some((n) => n.toLowerCase().includes(q.trim().toLowerCase())),
      ),
    [rows, filter, q],
  );
  const table = useDataTable(visible, columns, { id: "month", desc: true });
  const measured = rows.flatMap((r) => r.stats?.month ?? []);
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          [
            "Verified distributions",
            `${rows.filter((r) => r.info).length} / ${A.length}`,
          ],
          ["Version differences", rows.filter((r) => r.flags.version).length],
          ["Python differences", rows.filter((r) => r.flags.python).length],
          [
            "Downloads last month",
            measured.length ? count(measured.reduce((a, b) => a + b, 0)) : "—",
          ],
        ].map(([title, value]) => (
          <Card key={title} className="p-4 gap-1">
            <span className="text-sm text-muted-foreground">{title}</span>
            <strong className="text-2xl">{value}</strong>
          </Card>
        ))}
      </div>
      <Panel
        title={`Distributions · ${visible.length} of ${A.length}`}
        action={
          <Tools q={q} search={search} hint="Search distributions…">
            <Select
              label="Compare distributions"
              options={filters}
              value={filter}
              set={(v) => update({ registry: v as Search["registry"] })}
            />
          </Tools>
        }
      >
        <p className="text-sm text-muted-foreground mb-4">
          Downloads from{" "}
          <a className="text-primary underline" href="https://pypistats.org/api/">
            PyPI Stats
          </a>{" "}
          exclude known mirrors. Last month covers {measured.length} of {A.length}{" "}
          distributions. A dash means unavailable.
        </p>
        {visible.length ? (
          <DataTable
            table={table}
            label="Distributions"
            onOpen={(r) => open("package", r.p)}
            compact={(r) => (
              <Row
                key={r.p.n}
                onClick={() => open("package", r.p)}
                title={
                  <span className="flex flex-wrap gap-2 justify-between">
                    {r.p.name}
                    <Comparison row={r} />
                  </span>
                }
                sub={
                  <>
                    <span className="block">
                      PyPI {r.info?.version ?? "—"} · GitHub {r.p.release || "—"}
                    </span>
                    <span className="block">
                      Python {r.info?.requires || "—"} · Repo {r.p.py}
                    </span>
                    {count(r.stats?.month)} downloads last month
                  </>
                }
              />
            )}
          />
        ) : (
          <Empty reset={() => update({ registry: undefined, q: undefined })} />
        )}
      </Panel>
    </>
  );
}
