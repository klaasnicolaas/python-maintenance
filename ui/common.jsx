import { Kbd } from "./kbd";
import { Empty as EmptyState, EmptyTitle } from "./empty";
import { createContext, useContext } from "react";
import { Button } from "./button";
import { Badge } from "./badge";
import { Card, CardHeader, CardTitle, CardContent } from "./card";
import { Input } from "./input";
import {
  Select as SelectRoot,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./select";
import {
  ArrowUpRight,
  Search,
  ChevronRight,
  Check,
  Clock3,
  GitPullRequest,
} from "lucide-react";
import { dt, titles, repo, status, statusClass, hist } from "./model";

export const DetailContext = createContext(null);
export const useDetail = () => useContext(DetailContext);
export function Link({ href, children, variant = "outline" }) {
  return (
    <Button asChild variant={variant}>
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
        <ArrowUpRight />
      </a>
    </Button>
  );
}
export function Panel({ title, action, children, className = "" }) {
  return (
    <Card className={"min-w-0 gap-4 py-4 sm:py-5 " + className}>
      <CardHeader className="flex flex-wrap justify-between items-center gap-3 px-4 sm:px-5">
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className="px-4 sm:px-5 min-w-0">{children}</CardContent>
    </Card>
  );
}
export function Select({ label, options, value, set }) {
  return (
    <SelectRoot value={value} onValueChange={set}>
      <SelectTrigger
        aria-label={label}
        className="max-w-full bg-card font-medium hover:border-primary/50 data-[state=open]:border-primary data-[state=open]:ring-2 data-[state=open]:ring-primary/15"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent
        position="popper"
        align="start"
        collisionPadding={12}
        className="rounded-xl shadow-lg"
      >
        {Object.entries(options).map(([v, t]) => (
          <SelectItem
            key={v}
            value={v}
            className="cursor-pointer rounded-lg max-md:min-h-11 data-[state=checked]:text-primary data-[state=checked]:font-medium"
          >
            {t}
          </SelectItem>
        ))}
      </SelectContent>
    </SelectRoot>
  );
}
export function Tools({ hint, q, search, children }) {
  return (
    <div className="flex flex-wrap items-center gap-2 max-sm:w-full">
      <div className="relative max-sm:w-full">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
        <Input
          type="search"
          value={q}
          aria-label={hint}
          placeholder={hint}
          onChange={(e) => search(e.target.value)}
          className="pl-9 md:pr-9"
          aria-keyshortcuts="/"
        />
        {!q && (
          <Kbd className="absolute right-2 top-1/2 -translate-y-1/2 max-md:hidden">
            /
          </Kbd>
        )}
      </div>
      {children}
    </div>
  );
}
export function Empty({ reset }) {
  return (
    <EmptyState className="gap-3 border-dashed border-border">
      <EmptyTitle>No results</EmptyTitle>
      <Button variant="outline" onClick={reset}>
        Clear filters
      </Button>
    </EmptyState>
  );
}
export function Row({ title, sub, onClick, href, children, leading }) {
  const content = (
    <>
      {leading}
      <span className="flex-1 min-w-0 [overflow-wrap:anywhere]">
        {title}
        {sub && (
          <span className="block text-xs text-muted-foreground font-normal mt-1">
            {sub}
          </span>
        )}
      </span>
      {children}
      {href ? (
        <ArrowUpRight />
      ) : (
        <ChevronRight className="text-muted-foreground" />
      )}
    </>
  );
  const className =
    "w-full justify-start text-left whitespace-normal h-auto py-3 px-1 has-[>svg]:px-1";
  return href ? (
    <Button asChild variant="ghost" className={className}>
      <a href={href} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    </Button>
  ) : (
    <Button variant="ghost" className={className} onClick={onClick}>
      {content}
    </Button>
  );
}
export function Events({ items }) {
  const open = useDetail();
  return (
    <div className="timeline">
      {items.map((e) => (
        <Row
          key={e.id}
          onClick={() => open("epic", e)}
          leading={
            <span className={"event-icon " + (e.open ? "info" : "success")}>
              {e.open ? (
                <Clock3 className="size-3.5" />
              ) : (
                <Check className="size-3.5" />
              )}
            </span>
          }
          title={<strong className="font-semibold">{titles[e.id]}</strong>}
          sub={
            "#" +
            e.id +
            " · " +
            dt(e.date) +
            (e.total
              ? " · " +
                e.done +
                "/" +
                e.total +
                (e.total === 1 ? " task" : " tasks")
              : "")
          }
        />
      ))}
    </div>
  );
}
export function Pulls({ items }) {
  return items.length ? (
    <div className="divide-y">
      {items.map((r) => (
        <Row
          key={r.p.n + r.num}
          href={repo(r.p) + "/pull/" + r.num}
          title={
            <span className="flex gap-2">
              <GitPullRequest />
              {r.title}
            </span>
          }
          sub={r.p.n + " #" + r.num + (r.bot ? " · Automated" : "")}
        />
      ))}
    </div>
  ) : (
    <p>No open pull requests.</p>
  );
}
export function State({ commit }) {
  const tone = {
    green: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
    orange: "bg-orange-500/10 text-orange-700 dark:text-orange-400",
    blue: "bg-muted text-muted-foreground",
  };
  return (
    <Badge variant="secondary" className={tone[statusClass(commit)]}>
      CI · {status(commit)}
    </Badge>
  );
}
export function History({ p, n = 20 }) {
  return (
    <div
      role="img"
      aria-label={
        hist(p, n) + " of " + Math.min(n, p.history.length) + " commits passed"
      }
      className="flex h-5 min-w-24 gap-0.5"
    >
      {p.history
        .slice(0, n)
        .reverse()
        .map((h) => (
          <span
            key={h[0]}
            className={
              "flex-1 rounded-xs " +
              {
                green: "bg-emerald-500",
                orange: "bg-orange-500",
                blue: "bg-zinc-400",
              }[statusClass(h)]
            }
            title={h[1] + " · " + status(h) + " · " + h[3]}
          />
        ))}
    </div>
  );
}
