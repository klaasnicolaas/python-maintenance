import { useRef } from "react";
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
  Columns3,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

export function useDataTable(data, columns, initialSort, preview = false) {
  return useReactTable({
    data,
    columns,
    initialState: {
      sorting: [initialSort],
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

export function ColumnMenu({ table }) {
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
              {c.columnDef.header}
            </DropdownMenuCheckboxItem>
          ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Pages({ table, onPageChange }) {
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
          value={
            pageSize === Number.MAX_SAFE_INTEGER ? "all" : String(pageSize)
          }
          set={(v) => {
            table.setPageSize(
              v === "all" ? Number.MAX_SAFE_INTEGER : Number(v),
            );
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

export function DataTable({
  table,
  label,
  onOpen,
  compact,
  preview = false,
  limit,
}) {
  const results = useRef(null);
  function changePage(index) {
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
    table.getAllLeafColumns().map((c) => [c.id, c.columnDef.header]),
  );
  return (
    <section
      ref={results}
      tabIndex={-1}
      aria-label={label + " results"}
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
              column.toggleVisibility(true);
              column.toggleSorting(column.getFirstSortDir() === "desc");
            }}
          />
          <Button
            variant="outline"
            size="icon"
            className="size-11"
            aria-label="Reverse order"
            onClick={() => sorted.toggleSorting(!mobileSort.desc)}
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
                      key={id}
                      aria-sort={
                        order
                          ? order === "asc"
                            ? "ascending"
                            : "descending"
                          : undefined
                      }
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        className="px-0 has-[>svg]:px-0"
                        onClick={column.getToggleSortingHandler()}
                      >
                        {column.columnDef.header}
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
                  <TableCell key={cell.id}>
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
