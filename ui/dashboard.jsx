import { createRoot } from "react-dom/client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Database,
  ClipboardCheck,
  PanelsTopLeft,
  CodeXml,
  Menu,
  X,
  LayoutDashboard,
  Package,
  ListChecks,
  Workflow,
  Moon,
  Sun,
  Clock3,
} from "lucide-react";
import { Button } from "./button";
import {
  NavigationMenu,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
} from "./navigation-menu";
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetClose,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "./sheet";
import { Badge } from "./badge";
import { DetailContext, Link } from "./common";
import { Details } from "./details";
import { Packages } from "./packages";
import { Overview } from "./overview";
import { Maintenance, Dependencies } from "./maintenance";
import { A, nav, gh, checkedAt, healthy, closed, opened } from "./model";

const icons = {
  overview: LayoutDashboard,
  packages: Package,
  maintenance: ListChecks,
  dependencies: Workflow,
};
function Brand() {
  return (
    <>
      {" "}
      <svg
        viewBox="0 0 36 36"
        width="30"
        height="30"
        fill="none"
        aria-hidden="true"
      >
        <path fill="#6957f2" d="M18 1 34 9.7 18 18.5 2 9.7Z" />
        <path fill="#8e80ff" d="M2 13.2 16.5 21v14L2 27.1Z" />
        <path fill="#4a38c5" d="M34 13.2 19.5 21v14L34 27.1Z" />
        <path fill="#b9afff" d="m18 1 16 8.7-7.5 4.1-16-8.7Z" />
      </svg>{" "}
      PyFleet
    </>
  );
}

function DashboardFooter({ onSources, topLink }) {
  const resourceClass =
    "justify-start gap-2 text-[13px] text-muted-foreground max-lg:h-11 max-lg:has-[>svg]:px-2";
  return (
    <footer className="border-t bg-card">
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
        <div
          role="group"
          aria-label="Resources"
          className="max-sm:col-span-2 max-sm:row-start-2 max-sm:pt-2 max-sm:border-t grid grid-cols-2 gap-x-2 lg:flex lg:gap-1"
        >
          <Button variant="ghost" className={resourceClass} onClick={onSources}>
            <Database />
            Data sources
          </Button>
          {[
            [gh + "/.github/issues/30", "Audit #30", ClipboardCheck],
            [gh + "/pypackage-template", "Template", PanelsTopLeft],
            [gh + "/python-maintenance", "Source code", CodeXml],
          ].map(([href, name, Icon]) => (
            <Button
              key={href}
              asChild
              variant="ghost"
              className={resourceClass}
            >
              <a href={href} target="_blank" rel="noopener noreferrer">
                <Icon aria-hidden />
                {name}
              </a>
            </Button>
          ))}
        </div>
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

function MobileNavigation({ view }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!visible) return;
    const desktop = matchMedia("(min-width: 48rem)");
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
          className="md:hidden size-11 -mr-2"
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
          <SheetDescription className="sr-only">
            Main navigation
          </SheetDescription>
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
          {Object.entries(nav).map(([id, [label]]) => {
            const Icon = icons[id];
            return (
              <SheetClose asChild key={id}>
                <Button
                  asChild
                  variant="ghost"
                  className="h-12 justify-start rounded-lg gap-3 text-[15px] aria-[current=page]:bg-accent aria-[current=page]:text-primary aria-[current=page]:font-semibold"
                >
                  <a
                    href={"#" + id}
                    aria-current={id === view ? "page" : undefined}
                  >
                    <Icon aria-hidden className="size-5" />
                    {label}
                  </a>
                </Button>
              </SheetClose>
            );
          })}
        </nav>
        <SheetFooter className="border-t px-3 py-3">
          <Link href={gh + "/python-maintenance"} variant="ghost">
            Source code
          </Link>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

function App() {
  const topLink = useRef(null);
  const [path, route] = useState(location.hash),
    [stack, set] = useState([]),
    [dark, toggle] = useState(
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
  const [page, mode] = path.slice(1).split("/"),
    // Keep bookmarks from the original Dutch dashboard working.
    aliases = new Map([
      ["overzicht", "overview"],
      ["pakketten", "packages"],
      ["onderhoud", "maintenance"],
    ]),
    view = Object.hasOwn(nav, page) ? page : (aliases.get(page) ?? "overview");
  useEffect(() => {
    function move() {
      route(location.hash);
      set([]);
      window.scrollTo(0, 0);
    }
    function shortcut(e) {
      if (
        e.key === "/" &&
        !document.querySelector("[role=dialog], [role=listbox], [role=menu]") &&
        !["INPUT", "SELECT"].includes(e.target.tagName)
      ) {
        e.preventDefault();
        document.querySelector("input[type=search]")?.focus();
      }
    }
    addEventListener("hashchange", move);
    addEventListener("keydown", shortcut);
    return () => {
      removeEventListener("hashchange", move);
      removeEventListener("keydown", shortcut);
    };
  }, []);
  useEffect(() => {
    document.title = nav[view][0] + " · PyFleet";
  }, [view]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  function open(type, item) {
    const scroll = document.getElementById("details")?.scrollTop || 0;
    set((prev) => [
      ...prev.map((x, i) => (i === prev.length - 1 ? { ...x, scroll } : x)),
      { type, item },
    ]);
  }
  const subtitle = {
    overview:
      "Maintenance for " + A.length + " Python packages and the template.",
    packages: "Compare releases, coverage and CI on main.",
    maintenance:
      closed.length + " completed epics · " + opened.length + " open",
    dependencies: "Compare version requirements with the template.",
  };
  return (
    <DetailContext.Provider value={open}>
      <header className="border-b bg-card max-md:sticky max-md:top-0 max-md:z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-7 flex items-center h-16 gap-1 md:gap-3 lg:gap-6">
          <a
            ref={topLink}
            href="#overview"
            className="flex items-center gap-2 font-bold text-[21px] tracking-[-0.8px]"
          >
            <Brand />{" "}
          </a>
          <span aria-hidden className="hidden md:block h-6 w-px bg-border" />
          <NavigationMenu
            aria-label="Main navigation"
            viewport={false}
            className="hidden md:flex"
          >
            <NavigationMenuList>
              {Object.entries(nav).map(([id, [label]]) => {
                const Icon = icons[id];
                return (
                  <NavigationMenuItem key={id}>
                    <NavigationMenuLink
                      href={"#" + id}
                      active={view === id}
                      className="items-center justify-center rounded-lg font-medium text-muted-foreground aria-[current=page]:bg-accent aria-[current=page]:text-primary md:flex-row md:gap-2 md:h-9 lg:px-3"
                    >
                      <Icon
                        aria-hidden
                        className="size-5 text-current md:size-4 md:max-lg:hidden"
                      />
                      {label}
                    </NavigationMenuLink>
                  </NavigationMenuItem>
                );
              })}
            </NavigationMenuList>
          </NavigationMenu>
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
      <main className="max-w-7xl mx-auto px-4 sm:px-7 py-6 sm:py-8 space-y-5">
        <div className="flex items-start md:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 md:gap-3 flex-wrap">
              <h1>{nav[view][0]}</h1>
              {view === "overview" && (
                <Badge
                  variant="secondary"
                  className={"health " + (healthy ? "success" : "warning")}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {healthy ? "All clear" : "Needs attention"}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-muted-foreground">{subtitle[view]}</p>
          </div>{" "}
          <Button
            aria-label="Data sources"
            variant="outline"
            className="max-md:rounded-full max-md:w-11 md:h-10"
            onClick={() => open("info")}
          >
            <Clock3 />
            <span className="hidden md:inline font-semibold">{checkedAt}</span>
          </Button>
        </div>
        {view === "overview" ? (
          <Overview />
        ) : view === "packages" ? (
          <Packages key={path} mode={mode} />
        ) : view === "maintenance" ? (
          <Maintenance />
        ) : (
          <Dependencies />
        )}
      </main>
      <DashboardFooter topLink={topLink} onSources={() => open("info")} />
      <Details stack={stack} set={set} />
    </DetailContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
