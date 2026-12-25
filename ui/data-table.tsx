import type {
  ColumnDef,
  ColumnSort,
  Table as Instance,
  RowData,
} from "@tanstack/react-table";
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
} from "lucide-react";
import type { ReactNode } from "react";
import { useMemo, useRef } from "react";
import { useFilters } from "../src/search";
import { Button } from "./button";
import { Select } from "./common";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "./table";

export function useDataTable<T>(
  data: T[],
  columns: ColumnDef<T>[],
  initialSort: ColumnSort,
  preview = false,
) {
  const { state, update } = useFilters();
  const { id, desc } = initialSort;
  const sorting = useMemo(
    () => [
      state.sort &&
      columns.some(
        (c) => (c.id ?? ("accessorKey" in c ? c.accessorKey : null)) === state.sort,
      )
        ? { id: state.sort, desc: state.desc ?? false }
        : { id, desc },
    ],
    [state.sort, state.desc, columns, id, desc],
  );
  return useReactTable({
    data,
    columns,
    state: { sorting },
    onSortingChange: (change) => {
      const [next] = typeof change === "function" ? change(sorting) : change;
      update({ sort: next.id, desc: next.desc });
    },
    initialState: {
      pagination: { pageIndex: 0, pageSize: 10 },
    },
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    manualPagination: preview,
    enableSortingRemoval: false,
    enableMultiSort: false,
    defaultColumn: { sortingFn: "alphanumeric", sortUndefined: "last" },
  });
}

export function ColumnMenu<T>({ table }: { table: Instance<T> }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" className="hidden lg:inline-flex">
          <Columns3 />
          Columns
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48 rounded-xl">
        <DropdownMenuLabel>Visible columns</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {table
          .getAllLeafColumns()
          .filter((c) => c.getCanHide())
          .map((c) => (
            <DropdownMenuCheckboxItem
              key={c.id}
              checked={c.getIsVisible()}
              onSelect={(e) => e.preventDefault()}
              onCheckedChange={(visible) => {
                if (!visible && c.getIsSorted())
                  table.getAllLeafColumns()[0].toggleSorting(false);
                c.toggleVisibility(visible);
              }}
            >
              {c.columnDef.header as string}
            </DropdownMenuCheckboxItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Pages<T>({
  table,
  onPageChange,
}: {
  table: Instance<T>;
  onPageChange: (index: number) => void;
}) {
  const { pageIndex, pageSize } = table.getState().pagination;
  const total = table.getPrePaginationRowModel().rows.length;
  if (total <= 10) return null;
  const start = pageIndex * pageSize;
  return (
    <div className="flex items-center justify-between flex-wrap gap-2 pt-4 border-t text-muted-foreground text-xs">
      <div className="flex items-center gap-2">
        Rows
        <Select
          label="Rows per page"
          options={{ 10: "10", 25: "25", all: "All" }}
          value={pageSize === Number.MAX_SAFE_INTEGER ? "all" : String(pageSize)}
          set={(v) => {
            table.setPageSize(v === "all" ? Number.MAX_SAFE_INTEGER : Number(v));
            table.firstPage();
          }}
        />
      </div>
      <div className="flex items-center gap-2">
        <span aria-live="polite">
          {start + 1}–{Math.min(start + pageSize, total)} of {total}
        </span>
        <Button
          variant="outline"
          size="icon"
          className="max-md:size-11"
          aria-label="Previous page"
          disabled={!table.getCanPreviousPage()}
          onClick={() => onPageChange(pageIndex - 1)}
        >
          <ChevronLeft />
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="max-md:size-11"
          aria-label="Next page"
          disabled={!table.getCanNextPage()}
          onClick={() => onPageChange(pageIndex + 1)}
        >
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    numeric?: boolean;
  }
}

export function DataTable<T>({
  table,
  label,
  onOpen,
  compact,
  preview = false,
  limit,
}: {
  table: Instance<T>;
  label: string;
  onOpen: (item: T) => void;
  compact: (item: T, key: string) => ReactNode;
  preview?: boolean;
  limit?: number;
}) {
  const results = useRef<HTMLElement>(null);
  function changePage(index: number) {
    table.setPageIndex(index);
    // Keep the first result in view when paging through long lists.
    requestAnimationFrame(() => {
      const section = results.current;
      if (section && section.getBoundingClientRect().top < 0) {
        section.focus({ preventScroll: true });
        section.scrollIntoView({ block: "start" });
      }
    });
  }
  const rows = table.getRowModel().rows.slice(0, limit);
  const sort = table.getState().sorting[0];
  const mobileSort = sort ?? {
    id: table.getAllLeafColumns()[0].id,
    desc: false,
  };
  const sorted = table.getColumn(mobileSort.id);
  const choices = Object.fromEntries(
    table.getAllLeafColumns().map((c) => [c.id, c.columnDef.header as string]),
  );
  return (
    <section
      ref={results}
      tabIndex={-1}
      aria-label={`${label} results`}
      className="scroll-mt-3 outline-none"
    >
      <div className="lg:hidden">
        <div className="flex items-center gap-2 pb-2 border-b">
          <span className="mr-auto text-muted-foreground">Sort by</span>
          <Select
            label="Sort by"
            options={choices}
            value={mobileSort.id}
            set={(key) => {
              const column = table.getColumn(key);
              if (!column) return;
              column.toggleVisibility(true);
              column.toggleSorting(column.getFirstSortDir() === "desc");
            }}
          />
          <Button
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Reverse order"
            onClick={() => sorted?.toggleSorting(!mobileSort.desc)}
          >
            {mobileSort.desc ? <ArrowDown /> : <ArrowUp />}
          </Button>
        </div>
        <div className="divide-y">
          {rows.map((row) => compact(row.original, mobileSort.id))}
        </div>
      </div>
      <div className="hidden lg:block">
        <Table aria-label={label}>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map(({ id, column }) => {
                  const order = column.getIsSorted();
                  return (
                    <TableHead
                      className={
                        column.columnDef.meta?.numeric ? "text-right" : undefined
                      }
                      key={id}
                      aria-sort={
                        order ? (order === "asc" ? "ascending" : "descending") : undefined
                      }
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        className={
                          column.columnDef.meta?.numeric
                            ? "flex-row-reverse px-0 has-[>svg]:px-0"
                            : "px-0 has-[>svg]:px-0"
                        }
                        onClick={column.getToggleSortingHandler()}
                      >
                        {column.columnDef.header as string}
                        {order === "desc" ? (
                          <ArrowDown />
                        ) : order === "asc" ? (
                          <ArrowUp />
                        ) : (
                          <ArrowUpDown className="opacity-40" />
                        )}
                      </Button>
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow
                key={row.id}
                className="cursor-pointer"
                onClick={() => onOpen(row.original)}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell
                    key={cell.id}
                    className={
                      cell.column.columnDef.meta?.numeric ? "text-right" : undefined
                    }
                  >
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {!preview && <Pages table={table} onPageChange={changePage} />}
    </section>
  );
}
