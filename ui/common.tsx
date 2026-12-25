import {
  ArrowUpRight,
  Check,
  ChevronRight,
  Clock3,
  GitPullRequest,
  type LucideIcon,
  Search,
} from "lucide-react";
import type { ReactNode } from "react";
import { createContext, useContext } from "react";
import type { Commit, Epic, Pack } from "../src/schema";
import { Badge } from "./badge";
import { Button } from "./button";
import { Card, CardContent, CardHeader, CardTitle } from "./card";
import { Empty as EmptyState, EmptyTitle } from "./empty";
import { Input } from "./input";
import { Kbd } from "./kbd";
import { dt, hist, repo, status, statusClass, useFleet } from "./model";
import {
  SelectContent,
  SelectItem,
  Select as SelectRoot,
  SelectTrigger,
  SelectValue,
} from "./select";

export type PanelType = "info" | "codecov" | "pulls" | "ci";
export type Detail = (
  | { type: "package"; item: Pack }
  | { type: "dependency"; item: string }
  | { type: "epic"; item: Epic }
  | { type: PanelType; item?: undefined }
) & { scroll?: number };
export type Open = (
  ...args: ["package", Pack] | ["dependency", string] | ["epic", Epic] | [PanelType]
) => void;
export const DetailContext = createContext<Open>(() => {
  throw Error("Missing dashboard");
});
export const useDetail = () => useContext(DetailContext);
export function Link({
  href,
  children,
  variant = "outline",
}: {
  href: string;
  children: ReactNode;
  variant?: "outline" | "ghost" | "link";
}) {
  return (
    <Button
      asChild
      variant={variant}
      className={
        variant === "link"
          ? "h-auto min-h-10 sm:min-h-8 gap-1 py-1 has-[>svg]:px-0 text-xs sm:text-sm whitespace-normal"
          : undefined
      }
    >
      <a href={href} target="_blank" rel="noopener noreferrer">
        {children}
        <ArrowUpRight />
      </a>
    </Button>
  );
}
export function resultCount(visible: number, total: number) {
  return visible === total ? String(total) : `${visible} of ${total}`;
}

export function Stat({
  icon: Icon,
  label,
  children,
}: {
  icon: LucideIcon;
  label: string;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums" title={label}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      <span className="sr-only">{label} </span>
      {children}
    </span>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={`min-w-0 gap-4 py-4 sm:py-5 ${className}`}>
      <CardHeader className="flex flex-wrap justify-between items-center gap-3 px-4 sm:px-5">
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      {children != null && (
        <CardContent className="px-4 sm:px-5 min-w-0">{children}</CardContent>
      )}
    </Card>
  );
}
export function Select({
  label,
  options,
  value,
  set,
}: {
  label: string;
  options: Record<string, string>;
  value: string;
  set: (value: string) => void;
}) {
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
export function Tools({
  hint,
  q,
  search,
  children,
}: {
  hint: string;
  q: string;
  search: (value: string) => void;
  children?: ReactNode;
}) {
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
          <Kbd className="absolute right-2 top-1/2 -translate-y-1/2 max-md:hidden">/</Kbd>
        )}
      </div>
      {children}
    </div>
  );
}
export function Empty({ reset }: { reset: () => void }) {
  return (
    <EmptyState className="gap-3 border-dashed border-border">
      <EmptyTitle>No results</EmptyTitle>
      <Button variant="outline" onClick={reset}>
        Clear filters
      </Button>
    </EmptyState>
  );
}
export function Row({
  title,
  sub,
  onClick,
  href,
  children,
  leading,
}: {
  title: ReactNode;
  sub?: ReactNode;
  onClick?: () => void;
  href?: string;
  children?: ReactNode;
  leading?: ReactNode;
}) {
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
      {href ? <ArrowUpRight /> : <ChevronRight className="text-muted-foreground" />}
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
export function Events({ items }: { items: Epic[] }) {
  const { titles } = useFleet();
  const open = useDetail();
  return (
    <div className="timeline">
      {items.map((e) => (
        <Row
          key={e.id}
          onClick={() => open("epic", e)}
          leading={
            <span className={`event-icon ${e.open ? "info" : "success"}`}>
              {e.open ? <Clock3 className="size-3.5" /> : <Check className="size-3.5" />}
            </span>
          }
          title={<strong className="font-semibold">{titles[e.id]}</strong>}
          sub={
            <span className="flex gap-2 items-center flex-wrap">
              <span className="sr-only">{e.open ? "Open" : "Completed"}</span>#{e.id} ·{" "}
              {dt(e.date)}
              {e.total > 0 && (e.open || e.done !== e.total) && (
                <span className="inline-flex gap-1.5 items-center">
                  <span className="h-1 w-10 rounded-full bg-muted overflow-hidden">
                    <span
                      className="block h-full bg-primary"
                      style={{ width: `${(e.done / e.total) * 100}%` }}
                    />
                  </span>
                  {e.done}/{e.total}
                  <span className="sr-only"> tasks</span>
                </span>
              )}
            </span>
          }
        />
      ))}
    </div>
  );
}
export function Pulls({ items }: { items: (Pack["prs"][number] & { p: Pack })[] }) {
  return items.length ? (
    <div className="divide-y">
      {items.map((r) => (
        <Row
          key={r.p.n + r.num}
          href={`${repo(r.p)}/pull/${r.num}`}
          title={
            <span className="flex gap-2">
              <GitPullRequest />
              {r.title}
            </span>
          }
          sub={`${r.p.n} #${r.num}${r.bot ? " · Automated" : ""}`}
        />
      ))}
    </div>
  ) : (
    <p>No open pull requests.</p>
  );
}
export function State({ commit }: { commit: Commit }) {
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
export function History({ p, n = 20 }: { p: Pack; n?: number }) {
  return (
    <div
      role="img"
      aria-label={`${hist(p, n)} of ${Math.min(n, p.history.length)} commits passed`}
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
            title={`${h[1]} · ${status(h)} · ${h[3]}`}
          />
        ))}
    </div>
  );
}
