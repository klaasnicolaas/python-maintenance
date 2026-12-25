import { Link as RouteLink } from "@tanstack/react-router";
import type { ColumnDef } from "@tanstack/react-table";
import {
  ArrowRight,
  Download,
  FlaskConical,
  GitPullRequest,
  Package,
  ShieldCheck,
  Star,
  Tag,
  Workflow,
} from "lucide-react";
import { useMemo } from "react";
import { healthOrder } from "../src/health";
import type { Pack } from "../src/schema";
import { type Search, useFilters } from "../src/search";
import { Badge } from "./badge";
import { Button } from "./button";

import { Empty, History, Panel, Row, Select, Stat, Tools, useDetail } from "./common";
import { ColumnMenu, DataTable, useDataTable } from "./data-table";
import { HealthBadge } from "./health";
import { filterNames, gh, hist, pct, useFleet } from "./model";
import { Progress } from "./progress";

const columns: ColumnDef<Pack>[] = [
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
        {getValue<string>()}
      </Button>
    ),
  },
  {
    id: "release",
    header: "Release",
    accessorFn: (p) => p.date || undefined,
    sortDescFirst: true,
    cell: ({ row }) => <Badge variant="secondary">{row.original.release || "—"}</Badge>,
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
    meta: { numeric: true },
    accessorFn: (p) => p.cov ?? undefined,
    sortingFn: "basic",
    sortDescFirst: false,
    cell: ({ getValue }) => (
      <div className="flex items-center justify-end gap-2">
        {getValue<number>() != null && (
          <Progress
            aria-label="Coverage"
            value={getValue<number>()}
            className="hidden xl:block w-14 h-1.5 bg-muted [&>div]:bg-(--heat)"
          />
        )}
        <span className="min-w-[7ch] text-right">{pct(getValue<number>())}</span>
      </div>
    ),
  },
  {
    id: "tests",
    header: "Tests",
    meta: { numeric: true },
    accessorFn: (p) => p.tests ?? undefined,
    sortDescFirst: true,
    cell: ({ getValue }) => getValue<number>() ?? "—",
  },
  {
    accessorKey: "stars",
    header: "Stars",
    meta: { numeric: true },
    sortDescFirst: true,
    cell: ({ getValue }) => (
      <>
        <Star className="inline size-3.5 text-muted-foreground mr-1" />
        {getValue<number>()}
      </>
    ),
  },
  {
    id: "deps",
    header: "Runtime",
    meta: { numeric: true },
    accessorFn: (p) => p.deps.length,
    sortDescFirst: true,
  },
  {
    id: "prs",
    header: "PRs",
    meta: { numeric: true },
    accessorFn: (p) => p.prs.length,
    sortDescFirst: true,
  },
];
export function Packages({ preview = false }: { preview?: boolean }) {
  const { data, health, A, filtered, exportCsv } = useFleet();
  const open = useDetail();
  const { state, update, q, search } = useFilters();
  const filter = state.filter ?? "all";
  const items = useMemo(() => filtered(q, filter), [q, filter, filtered]);
  const short = preview && !q && filter === "all";

  const packageColumns = useMemo<ColumnDef<Pack>[]>(
    () => [
      columns[0],
      {
        id: "health",
        header: "Health",
        accessorFn: (p) => healthOrder.indexOf(health[p.n].state),
        sortDescFirst: false,
        cell: ({ row }) => <HealthBadge state={health[row.original.n].state} />,
      },
      ...columns.slice(1),
    ],
    [health],
  );
  const table = useDataTable(items, packageColumns, { id: "n", desc: false }, preview);
  return (
    <Panel
      title={
        <>
          {preview ? "Packages" : "Inventory"}{" "}
          <Badge variant="secondary">{items.length}</Badge>
        </>
      }
      action={
        <Tools q={q} search={search} hint="Search packages…">
          <Select
            label="Filter packages"
            value={filter}
            set={(value) => update({ filter: value as Search["filter"] })}
            options={filterNames}
          />
          {!preview && <ColumnMenu table={table} />}
          {!preview && (
            <Button
              variant="outline"
              aria-label="Export CSV"
              onClick={() =>
                exportCsv(
                  table.getPrePaginationRowModel().rows.map((row) => row.original),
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
      {data.inventoryReview?.length ? (
        <section aria-label="Inventory review" className="mb-4 border-b pb-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Inventory review</h2>
            <Button asChild size="sm" variant="outline">
              <a href={`${gh}/.github/blob/main/scripts/packages.txt`}>Reviewed list</a>
            </Button>
          </div>
          {data.inventoryReview.map(({ name, repo, status }) => (
            <Row
              key={name}
              title={name}
              sub={repo && repo !== name ? repo : undefined}
              href={
                repo ? `${gh}/${repo}` : `${gh}/.github/blob/main/scripts/packages.txt`
              }
            >
              <Badge variant="secondary">{status}</Badge>
            </Row>
          ))}
        </section>
      ) : null}
      {!items.length ? (
        <Empty
          reset={() => {
            update({ q: undefined, filter: undefined });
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
                  <HealthBadge state={health[p.n].state} />
                </span>
              }
              sub={
                <>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stat icon={Tag} label="Release">
                      {p.release || "—"}
                    </Stat>
                    <Stat icon={ShieldCheck} label="Coverage">
                      {pct(p.cov)}
                    </Stat>
                    <Stat icon={FlaskConical} label="Tests">
                      {p.tests ?? "—"}
                    </Stat>
                    {sort === "stars" && (
                      <Stat icon={Star} label="Stars">
                        {p.stars}
                      </Stat>
                    )}
                    {sort === "deps" && (
                      <Stat icon={Workflow} label="Runtime dependencies">
                        {p.deps.length}
                      </Stat>
                    )}
                    {(sort === "prs" || p.prs.length > 0) && (
                      <Stat icon={GitPullRequest} label="Open PRs">
                        {p.prs.length}
                      </Stat>
                    )}
                  </span>
                  {sort === "ci" && <History p={p} />}
                </>
              }
            />
          )}
        />
      )}
      {short && (
        <Button variant="ghost" className="w-full border-t mt-2" asChild>
          <RouteLink to="/packages/">
            View all {A.length} packages <ArrowRight />
          </RouteLink>
        </Button>
      )}
    </Panel>
  );
}
