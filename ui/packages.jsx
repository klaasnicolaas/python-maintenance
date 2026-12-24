import { useState } from "react";
import { Button } from "./button";
import { Badge } from "./badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";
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
import { A, cols, filterNames, pct, filtered, exportCsv } from "./model";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Download,
  Package,
  Star,
  ArrowRight,
} from "lucide-react";

export function Packages({ mode, preview = false }) {
  const open = useDetail();
  const [q, search] = useState(""),
    [filter, setFilter] = useState(mode === "pr" ? "pr" : "all");
  const [sort, setSort] = useState(Object.hasOwn(cols, mode) ? mode : "n");
  const [dir, direction] = useState(
    ["stars", "deps", "tests"].includes(mode) ? -1 : 1,
  );
  function change(key) {
    direction(key === sort ? -dir : ["ci", "n", "cov"].includes(key) ? 1 : -1);
    setSort(key);
  }
  const items = filtered(q, filter, sort, dir),
    short = preview && !q && filter === "all",
    rows = short ? items.slice(0, 6) : items;
  const arrow = dir === 1 ? <ArrowUp /> : <ArrowDown />;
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
          {!preview && (
            <Button
              variant="outline"
              aria-label="Export CSV"
              onClick={() => exportCsv(items)}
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
        <>
          <div className="lg:hidden">
            <div className="flex items-center gap-2 pb-2 border-b">
              <span className="mr-auto text-muted-foreground">Sort by</span>
              <Select
                label="Sort by"
                options={cols}
                value={sort}
                set={change}
              />
              <Button
                variant="outline"
                size="icon"
                className="size-11"
                aria-label="Reverse order"
                onClick={() => direction(-dir)}
              >
                {arrow}
              </Button>
            </div>
            <div className="divide-y">
              {rows.map((p) => (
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
                      {p.release || "—"} · {pct(p.cov)} coverage ·{" "}
                      {p.tests ?? "—"} tests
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
              ))}
            </div>
          </div>
          <div className="hidden lg:block">
            <Table>
              <TableHeader>
                <TableRow>
                  {Object.entries(cols).map(([k, t]) => (
                    <TableHead
                      key={k}
                      aria-sort={
                        sort !== k
                          ? undefined
                          : dir === 1
                            ? "ascending"
                            : "descending"
                      }
                    >
                      <Button
                        size="sm"
                        variant="ghost"
                        className="px-0 has-[>svg]:px-0"
                        onClick={() => change(k)}
                      >
                        {t}
                        {k === sort ? (
                          arrow
                        ) : (
                          <ArrowUpDown className="opacity-40" />
                        )}
                      </Button>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((p) => (
                  <TableRow
                    className="cursor-pointer"
                    key={p.n}
                    onClick={() => open("package", p)}
                  >
                    <TableCell>
                      <Button variant="link" className="p-0 has-[>svg]:px-0">
                        <span className="brand rounded-lg p-1.5">
                          <Package className="size-4" />
                        </span>
                        {p.n}
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{p.release || "—"}</Badge>
                    </TableCell>
                    <TableCell>
                      <History p={p} />
                    </TableCell>
                    <TableCell>
                      {p.cov != null && (
                        <span className="hidden xl:inline-block w-14 h-1.5 rounded-full bg-muted align-middle mr-2">
                          <span
                            className="block h-full rounded-full bg-(--heat)"
                            style={{ width: p.cov + "%" }}
                          />
                        </span>
                      )}
                      {pct(p.cov)}
                    </TableCell>
                    <TableCell>{p.tests ?? "—"}</TableCell>
                    <TableCell>
                      <Star className="inline size-3.5 text-muted-foreground mr-1" />
                      {p.stars}
                    </TableCell>
                    <TableCell>{p.deps.length}</TableCell>
                    <TableCell>{p.prs.length}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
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
