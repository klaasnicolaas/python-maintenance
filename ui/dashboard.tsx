import {
  Outlet,
  Link as RouteLink,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router";
import {
  ArrowUp,
  Boxes,
  CalendarDays,
  ChartLine,
  ClipboardCheck,
  Clock3,
  CodeXml,
  Database,
  Download,
  LayoutDashboard,
  ListChecks,
  ListTodo,
  Menu,
  Moon,
  Package,
  PanelsTopLeft,
  Sun,
  Tags,
  Workflow,
  X,
} from "lucide-react";
import type { RefObject } from "react";
import { useEffect, useRef, useState } from "react";
import { type Search, useFilters } from "../src/search";
import { Badge } from "./badge";
import { Button } from "./button";
import type { Detail, Open } from "./common";
import { DetailContext, Link } from "./common";
import { Details } from "./details";
import { gh, nav, useFleet } from "./model";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "./navigation-menu";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet";

type View = keyof typeof nav;
const paths = {
  overview: "/",
  trends: "/trends/",
  releases: "/releases/",
  actions: "/actions/",
  packages: "/packages/",
  pypi: "/pypi/",
  dependencies: "/dependencies/",
  maintenance: "/maintenance/",
} as const;
const views = Object.keys(nav) as View[];
const icons = {
  overview: LayoutDashboard,
  trends: ChartLine,
  releases: Tags,
  actions: ListTodo,
  packages: Package,
  pypi: Download,
  maintenance: ListChecks,
  dependencies: Workflow,
};
const shortcuts = ["overview", "actions"] as const;
const groups = [
  { title: "Fleet", icon: Boxes, items: ["packages", "pypi", "dependencies", "trends"] },
  { title: "Planning", icon: CalendarDays, items: ["releases", "maintenance"] },
] as const;
const hints = {
  pypi: "Published versions and downloads",
  packages: "Compare versions, coverage and CI",
  dependencies: "Check requirements against the template",
  trends: "Explore daily measurements",
  releases: "Review changes since the last release",
  maintenance: "Track open and completed epics",
};

function DesktopNavigation({ view }: { view: View }) {
  const itemClass =
    "h-9 flex-row items-center gap-2 rounded-lg px-3 font-medium text-muted-foreground whitespace-nowrap";
  return (
    <NavigationMenu
      aria-label="Main navigation"
      viewport={false}
      className="hidden lg:flex z-40"
    >
      <NavigationMenuList>
        {shortcuts.map((id) => {
          const Icon = icons[id];
          return (
            <NavigationMenuItem key={id}>
              <NavigationMenuLink
                asChild
                active={view === id}
                className={`${itemClass} aria-[current=page]:bg-accent aria-[current=page]:text-primary`}
              >
                <RouteLink
                  to={paths[id]}
                  activeOptions={{ exact: true, includeSearch: false }}
                >
                  <Icon aria-hidden className="size-4 text-current" />
                  {nav[id][0]}
                </RouteLink>
              </NavigationMenuLink>
            </NavigationMenuItem>
          );
        })}
        {groups.map(({ title, icon: Icon, items }) => (
          <NavigationMenuItem key={title}>
            <NavigationMenuTrigger
              data-current={items.some((id) => id === view)}
              className={`${itemClass} bg-transparent data-[current=true]:bg-accent data-[current=true]:text-primary [&>svg:last-child]:ml-0`}
            >
              <Icon aria-hidden className="size-4" />
              {title}
            </NavigationMenuTrigger>
            <NavigationMenuContent>
              <ul className="grid gap-1 w-72">
                {items.map((id) => {
                  const ItemIcon = icons[id];
                  return (
                    <li key={id}>
                      <NavigationMenuLink
                        asChild
                        active={view === id}
                        className="flex-row items-start rounded-md gap-3 p-3 aria-[current=page]:bg-accent aria-[current=page]:text-primary"
                      >
                        <RouteLink
                          to={paths[id]}
                          activeOptions={{ exact: true, includeSearch: false }}
                        >
                          <ItemIcon
                            aria-hidden
                            className="size-4 shrink-0 mt-0.5 text-current"
                          />
                          <span className="grid gap-1 font-medium">
                            {nav[id][0]}
                            <span className="text-xs font-normal text-muted-foreground">
                              {hints[id]}
                            </span>
                          </span>
                        </RouteLink>
                      </NavigationMenuLink>
                    </li>
                  );
                })}
              </ul>
            </NavigationMenuContent>
          </NavigationMenuItem>
        ))}
      </NavigationMenuList>
    </NavigationMenu>
  );
}

function Brand() {
  return (
    <>
      {" "}
      <svg viewBox="0 0 36 36" width="30" height="30" fill="none" aria-hidden="true">
        <path fill="#6957f2" d="M18 1 34 9.7 18 18.5 2 9.7Z" />
        <path fill="#8e80ff" d="M2 13.2 16.5 21v14L2 27.1Z" />
        <path fill="#4a38c5" d="M34 13.2 19.5 21v14L34 27.1Z" />
        <path fill="#b9afff" d="m18 1 16 8.7-7.5 4.1-16-8.7Z" />
      </svg>{" "}
      PyFleet
    </>
  );
}

function DashboardFooter({
  onSources,
  topLink,
}: {
  onSources: () => void;
  topLink: RefObject<HTMLAnchorElement | null>;
}) {
  const { data, checkedAt } = useFleet();
  const resourceClass =
    "justify-start gap-2 text-[13px] text-muted-foreground max-lg:h-11 max-lg:has-[>svg]:px-2";
  return (
    <footer className="mt-auto border-t bg-card">
      <div className="mx-auto max-w-7xl px-4 sm:px-7 pt-3 pb-[calc(12px+env(safe-area-inset-bottom))] grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-3 sm:grid-cols-[1fr_auto_auto] lg:py-5 lg:gap-5">
        <div>
          <div className="flex items-center gap-1 text-[13px]">
            <span className="flex items-center gap-1.5 font-bold text-base tracking-tight [&>svg]:size-5">
              <Brand />
            </span>
            <span className="text-muted-foreground">by</span>
            <a
              className="font-medium text-primary hover:underline underline-offset-4 leading-5 py-3 -my-3 rounded-sm focus-visible:ring-2 focus-visible:ring-ring"
              href={gh}
              target="_blank"
              rel="noopener noreferrer"
            >
              klaasnicolaas
            </a>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Updated <time dateTime={data.updated}>{checkedAt}</time>
          </p>
        </div>
        <nav
          aria-label="Resources"
          className="max-sm:col-span-2 max-sm:row-start-2 max-sm:pt-2 max-sm:border-t grid grid-cols-2 gap-x-2 lg:flex lg:gap-1"
        >
          <Button variant="ghost" className={resourceClass} onClick={onSources}>
            <Database />
            Data sources
          </Button>
          {(
            [
              [`${gh}/.github/issues/30`, "Audit #30", ClipboardCheck],
              [`${gh}/pypackage-template`, "Template", PanelsTopLeft],
              [`${gh}/python-maintenance`, "Source code", CodeXml],
            ] as const
          ).map(([href, name, Icon]) => (
            <Button key={href} asChild variant="ghost" className={resourceClass}>
              <a href={href} target="_blank" rel="noopener noreferrer">
                <Icon aria-hidden />
                {name}
              </a>
            </Button>
          ))}
        </nav>
        <Button
          size="icon"
          variant="outline"
          aria-label="Back to top"
          title="Back to top"
          className="size-11 lg:size-9 text-muted-foreground"
          onClick={() => {
            topLink.current?.focus({ preventScroll: true });
            window.scrollTo({
              top: 0,
              behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                ? "instant"
                : "smooth",
            });
          }}
        >
          <ArrowUp />
        </Button>
      </div>
    </footer>
  );
}

function MobileNavigation({ view }: { view: View }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const desktop = matchMedia("(min-width: 64rem)");
    const close = () => setVisible(false);
    desktop.addEventListener("change", close);
    window.addEventListener("hashchange", close);
    return () => {
      desktop.removeEventListener("change", close);
      window.removeEventListener("hashchange", close);
    };
  }, [visible]);
  return (
    <Sheet open={visible} onOpenChange={setVisible}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open navigation"
          className="lg:hidden size-11 -mr-2"
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-[min(85vw,320px)] overflow-y-auto gap-3 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="flex-row items-center justify-between border-b py-2.5 pr-2">
          <SheetTitle className="flex items-center gap-2 font-bold text-[21px] tracking-[-0.8px]">
            <Brand />
          </SheetTitle>
          <SheetDescription className="sr-only">Main navigation</SheetDescription>
          <SheetClose asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-11"
              aria-label="Close navigation"
            >
              <X className="size-5" />
            </Button>
          </SheetClose>
        </SheetHeader>
        <nav aria-label="Main navigation" className="grid gap-1 px-3">
          {[{ title: "", items: shortcuts }, ...groups].map(({ title, items }) => (
            <div key={title} className="grid gap-1">
              {title && (
                <div className="mt-2 border-t px-3 pt-4 pb-1 text-xs font-semibold text-muted-foreground">
                  {title}
                </div>
              )}
              {items.map((id) => {
                const [label] = nav[id];
                const Icon = icons[id];
                return (
                  <SheetClose asChild key={id}>
                    <Button
                      asChild
                      variant="ghost"
                      className="h-12 justify-start rounded-lg gap-3 text-[15px] aria-[current=page]:bg-accent aria-[current=page]:text-primary aria-[current=page]:font-semibold"
                    >
                      <RouteLink
                        to={paths[id]}
                        aria-current={id === view ? "page" : undefined}
                      >
                        <Icon aria-hidden className="size-5" />
                        {label}
                      </RouteLink>
                    </Button>
                  </SheetClose>
                );
              })}
            </div>
          ))}
        </nav>
        <SheetFooter className="border-t px-3 py-3">
          <Link href={`${gh}/python-maintenance`} variant="ghost">
            Source code
          </Link>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function detailParams(detail?: Detail): Search {
  return {
    package: detail?.type === "package" ? detail.item.n : undefined,
    dependency: detail?.type === "dependency" ? detail.item : undefined,
    epic: detail?.type === "epic" ? detail.item.id : undefined,
    panel:
      detail?.type === "ci" ||
      detail?.type === "info" ||
      detail?.type === "pulls" ||
      detail?.type === "codecov"
        ? detail.type
        : undefined,
  };
}
export function App() {
  const { A, E, deps, closed, opened, healthy, checkedAt } = useFleet();
  const topLink = useRef<HTMLAnchorElement>(null);
  const route = useRouterState({ select: (s) => s.matches.at(-1)?.routeId });
  const view = views.find((v) => paths[v] === `${route}/`) ?? "overview";
  const { state, update } = useFilters();
  const navigate = useNavigate();
  const [dark, toggle] = useState(
    () => matchMedia("(prefers-color-scheme: dark)").matches,
  );
  const [trail, remember] = useState<Detail[]>([]);
  const pack = A.find((p) => p.n === state.package);
  const epic = E.find((e) => e.id === state.epic);
  const current: Detail | undefined = pack
    ? { type: "package", item: pack }
    : epic
      ? { type: "epic", item: epic }
      : state.dependency && Object.hasOwn(deps, state.dependency)
        ? { type: "dependency", item: state.dependency }
        : state.panel
          ? { type: state.panel }
          : undefined;
  const stack = current
    ? [...trail.slice(0, -1), { ...current, scroll: trail.at(-1)?.scroll }]
    : [];
  function set(next: Detail[]) {
    remember(next);
    update(detailParams(next.at(-1)));
  }
  const open: Open = (...args) => {
    const [type, item] = args;
    const detail: Detail =
      type === "package"
        ? { type, item }
        : type === "epic"
          ? { type, item }
          : type === "dependency"
            ? { type, item }
            : { type };
    const scroll = document.getElementById("details")?.scrollTop ?? 0;
    set([
      ...stack.map((x, i) => (i === stack.length - 1 ? { ...x, scroll } : x)),
      detail,
    ]);
  };
  useEffect(() => {
    function move() {
      const [page, mode] = location.hash.slice(1).split("/");
      if (!page) return;
      const aliases: Record<string, View> = {
        overzicht: "overview",
        pakketten: "packages",
        onderhoud: "maintenance",
      };
      const target =
        views.find((v) => v === page) ??
        (Object.hasOwn(aliases, page) ? aliases[page] : undefined);
      if (target)
        void navigate({
          to: paths[target],
          replace: true,
          search:
            mode === "pr"
              ? { filter: "pr" }
              : mode
                ? { sort: mode, desc: ["tests", "deps", "stars"].includes(mode) }
                : {},
        });
    }
    move();
    function shortcut(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        !document.querySelector("[role=dialog], [role=listbox], [role=menu]") &&
        e.target instanceof HTMLElement &&
        !["INPUT", "SELECT"].includes(e.target.tagName)
      ) {
        e.preventDefault();
        document.querySelector<HTMLInputElement>("input[type=search]")?.focus();
      }
    }
    addEventListener("hashchange", move);
    addEventListener("keydown", shortcut);
    return () => {
      removeEventListener("hashchange", move);
      removeEventListener("keydown", shortcut);
    };
  }, [navigate]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  const subtitle = {
    overview: `Maintenance for ${A.length} Python packages and the template.`,
    actions: "Prioritised checks, reviews and maintenance across the fleet.",
    releases: "Compare published tags with the default branch. Publishing stays manual.",
    trends: "Daily package measurements · UTC",
    pypi: "Compare published distributions with GitHub releases and the default branch.",
    packages: "Compare releases, coverage and CI on main.",
    maintenance: `${closed.length} completed epics · ${opened.length} open`,
    dependencies: "Compare version requirements with the template.",
  };
  return (
    <DetailContext.Provider value={open}>
      <header className="border-b bg-card max-md:sticky max-md:top-0 max-md:z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-7 flex items-center h-16 gap-1 md:gap-3 lg:gap-3 xl:gap-5">
          <RouteLink
            ref={topLink}
            to="/"
            className="flex items-center gap-2 font-bold text-[21px] tracking-[-0.8px]"
          >
            <Brand />{" "}
          </RouteLink>
          <span aria-hidden className="hidden lg:block h-6 w-px bg-border" />
          <DesktopNavigation view={view} />
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              aria-label="Toggle colour theme"
              className="size-11 md:size-9 text-muted-foreground rounded-full"
              size="icon"
              onClick={() => toggle(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <MobileNavigation view={view} />
          </div>
        </div>
      </header>
      <main className="w-full max-w-7xl mx-auto px-4 sm:px-7 py-6 sm:py-8 space-y-5">
        <div className="flex items-start md:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 md:gap-3 flex-wrap">
              <h1>{nav[view][0]}</h1>
              {view === "overview" && (
                <Badge
                  variant="secondary"
                  className={`health ${healthy ? "success" : "warning"}`}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {healthy ? "All clear" : "Needs attention"}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-muted-foreground">{subtitle[view]}</p>
          </div>{" "}
          <Button
            aria-label={`Data sources · ${checkedAt}`}
            variant="outline"
            className="max-md:rounded-full max-md:w-11 md:h-10"
            onClick={() => open("info")}
          >
            <Clock3 />
            <span className="hidden md:inline font-semibold">{checkedAt}</span>
          </Button>
        </div>
        <Outlet />
      </main>
      <DashboardFooter topLink={topLink} onSources={() => open("info")} />
      <Details stack={stack} set={set} />
    </DetailContext.Provider>
  );
}
