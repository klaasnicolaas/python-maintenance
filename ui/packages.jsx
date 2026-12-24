import { useMemo, useState } from "react";
import { Button } from "./button";
import { Badge } from "./badge";
import { ColumnMenu, DataTable, useDataTable } from "./data-table";

import {
  Panel,
  Tools,
  Select,
  Empty,
  Row,
  State,
  History,
  useDetail,
} from "./common";
import { A, hist, filterNames, pct, filtered, exportCsv } from "./model";
import { Download, Package, Star, ArrowRight } from "lucide-react";

import { Progress } from "./progress";
const columns = [
  {
    accessorKey: "n",
    header: "Package",
    enableHiding: false,
    sortDescFirst: false,
    cell: ({ getValue }) => (
      <Button variant="link" className="p-0 has-[>svg]:px-0">
        <span className="brand rounded-lg p-1.5">
          <Package className="size-4" />
        </span>
        {getValue()}
      </Button>
    ),
  },
  {
    id: "release",
    header: "Release",
    accessorFn: (p) => p.date || undefined,
    sortDescFirst: true,
    cell: ({ row }) => (
      <Badge variant="secondary">{row.original.release || "—"}</Badge>
    ),
  },
  {
    id: "ci",
    header: "CI · 20 commits",
    accessorFn: (p) => hist(p, 20),
    sortDescFirst: false,
    cell: ({ row }) => <History p={row.original} />,
  },
  {
    id: "cov",
    header: "Coverage",
    accessorFn: (p) => p.cov ?? undefined,
    sortingFn: "basic",
    sortDescFirst: false,
    cell: ({ getValue }) => (
      <div className="flex items-center gap-2">
        {getValue() != null && (
          <Progress
            aria-label="Coverage"
            value={getValue()}
            className="hidden xl:block w-14 h-1.5 bg-muted [&>div]:bg-(--heat)"
          />
        )}
        {pct(getValue())}
      </div>
    ),
  },
  {
    id: "tests",
    header: "Tests",
    accessorFn: (p) => p.tests ?? undefined,
    sortDescFirst: true,
    cell: ({ getValue }) => getValue() ?? "—",
  },
  {
    accessorKey: "stars",
    header: "Stars",
    sortDescFirst: true,
    cell: ({ getValue }) => (
      <>
        <Star className="inline size-3.5 text-muted-foreground mr-1" />
        {getValue()}
      </>
    ),
  },
  {
    id: "deps",
    header: "Runtime",
    accessorFn: (p) => p.deps.length,
    sortDescFirst: true,
  },
  {
    id: "prs",
    header: "PRs",
    accessorFn: (p) => p.prs.length,
    sortDescFirst: true,
  },
];
export function Packages({ mode, preview = false }) {
  const open = useDetail();
  const [q, search] = useState(""),
    [filter, setFilter] = useState(mode === "pr" ? "pr" : "all");
  const items = useMemo(() => filtered(q, filter), [q, filter]);
  const short = preview && !q && filter === "all";
  const id = columns.some((c) => (c.id ?? c.accessorKey) === mode) ? mode : "n";
  const table = useDataTable(
    items,
    columns,
    { id, desc: ["stars", "deps", "tests"].includes(id) },
    preview,
  );
  return (
    <Panel
      title={
        <>
          Packages <Badge variant="secondary">{items.length}</Badge>
        </>
      }
      action={
        <Tools q={q} search={search} hint="Search packages…">
          <Select
            label="Filter packages"
            value={filter}
            set={setFilter}
            options={filterNames}
          />
          {!preview && <ColumnMenu table={table} />}
          {!preview && (
            <Button
              variant="outline"
              aria-label="Export CSV"
              onClick={() =>
                exportCsv(
                  table
                    .getPrePaginationRowModel()
                    .rows.map((row) => row.original),
                )
              }
            >
              <Download />
              CSV
            </Button>
          )}
        </Tools>
      }
    >
      {!items.length ? (
        <Empty
          reset={() => {
            search("");
            setFilter("all");
          }}
        />
      ) : (
        <DataTable
          label="Packages"
          table={table}
          onOpen={(p) => open("package", p)}
          preview={preview}
          limit={short ? 6 : undefined}
          compact={(p, sort) => (
            <Row
              key={p.n}
              onClick={() => open("package", p)}
              title={
                <span className="flex items-center justify-between gap-2">
                  {p.n}
                  <State commit={p.history[0]} />
                </span>
              }
              sub={
                <>
                  {p.release || "—"} · {pct(p.cov)} coverage · {p.tests ?? "—"}{" "}
                  tests
                  {(p.prs.length > 0 ||
                    ["stars", "deps", "prs"].includes(sort)) && (
                    <span className="block mt-1">
                      {p.stars} {p.stars === 1 ? "star" : "stars"} ·{" "}
                      {p.deps.length} runtime · {p.prs.length}{" "}
                      {p.prs.length === 1 ? "PR" : "PRs"}
                    </span>
                  )}
                  {sort === "ci" && <History p={p} />}
                </>
              }
            />
          )}
        />
      )}
      {short && (
        <Button variant="ghost" className="w-full border-t mt-2" asChild>
          <a href="#packages">
            View all {A.length} packages <ArrowRight />
          </a>
        </Button>
      )}
    </Panel>
  );
}
