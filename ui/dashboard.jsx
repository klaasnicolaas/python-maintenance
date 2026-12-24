import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Package,
  ListChecks,
  Workflow,
  Box,
  Moon,
  Sun,
  Clock3,
} from "lucide-react";
import { Button } from "./button";
import { Badge } from "./badge";
import { DetailContext, Link } from "./common";
import { Details } from "./details";
import { Packages } from "./packages";
import { Overview } from "./overview";
import { Maintenance, Dependencies } from "./maintenance";
import { A, nav, gh, checkedAt, healthy, closed, opened } from "./model";

function App() {
  const [path, route] = useState(location.hash),
    [stack, set] = useState([]),
    [dark, toggle] = useState(
      matchMedia("(prefers-color-scheme: dark)").matches,
    );
  const [page, mode] = path.slice(1).split("/"),
    view = Object.hasOwn(nav, page) ? page : "overzicht";
  useEffect(() => {
    function move() {
      route(location.hash);
      set([]);
      window.scrollTo(0, 0);
    }
    function shortcut(e) {
      if (
        e.key === "/" &&
        !document.querySelector("[role=dialog]") &&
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
    overzicht:
      "Onderhoud van " + A.length + " Python-pakketten en de template.",
    pakketten: "Vergelijk releases, coverage en CI op main.",
    onderhoud: closed.length + " afgeronde epics · " + opened.length + " open",
    dependencies: "Vergelijk versie-eisen met de template.",
  };
  return (
    <DetailContext.Provider value={open}>
      <header className="border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-7 flex items-center h-16 gap-3 lg:gap-8">
          <a
            href="#overzicht"
            className="flex items-center gap-2 font-semibold text-xl tracking-tight"
          >
            <span className="p-1.5 rounded-lg text-white bg-violet-600">
              <Box size={21} />
            </span>
            PyFleet
          </a>
          <nav
            aria-label="Hoofdnavigatie"
            className="max-md:fixed bottom-0 inset-x-0 z-30 bg-background max-md:border-t grid grid-cols-4 md:flex gap-1 p-1 max-md:pb-[calc(4px+env(safe-area-inset-bottom))]"
          >
            {Object.entries(nav).map(([id, [label]], i) => {
              const Icon = [LayoutDashboard, Package, ListChecks, Workflow][i];
              return (
                <Button
                  key={id}
                  asChild
                  variant={view === id ? "secondary" : "ghost"}
                  className="max-md:flex-col max-md:h-14 max-md:gap-1 max-md:text-[clamp(10px,2.95vw,12px)] max-lg:has-[>svg]:px-1 text-muted-foreground aria-[current=page]:text-foreground"
                >
                  <a
                    href={"#" + id}
                    aria-current={view === id ? "page" : undefined}
                  >
                    <Icon className="max-md:size-5" />
                    {label}
                  </a>
                </Button>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Button
              aria-label="Gegevensbronnen"
              variant="ghost"
              onClick={() => open("info")}
            >
              <Clock3 />
              <span className="hidden lg:inline text-muted-foreground">
                {checkedAt}
              </span>
            </Button>
            <Button
              variant="outline"
              aria-label="Wissel kleurthema"
              className="size-11 md:size-9"
              size="icon"
              onClick={() => toggle(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-7 py-6 sm:py-8 space-y-5">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1>{nav[view][0]}</h1>
            {view === "overzicht" && (
              <Badge variant="secondary">
                {healthy ? "Alles op orde" : "Aandacht nodig"}
              </Badge>
            )}
          </div>
          <p className="mt-1 text-muted-foreground">{subtitle[view]}</p>
        </div>
        {view === "overzicht" ? (
          <Overview />
        ) : view === "pakketten" ? (
          <Packages key={path} mode={mode} />
        ) : view === "onderhoud" ? (
          <Maintenance />
        ) : (
          <Dependencies />
        )}
      </main>
      <footer className="max-w-7xl mx-auto px-4 sm:px-7 flex items-center flex-wrap gap-1 pb-[calc(90px+env(safe-area-inset-bottom))] md:pb-6 text-muted-foreground">
        <Button variant="ghost" onClick={() => open("info")}>
          Bronnen · {checkedAt}
        </Button>
        {[
          [gh, "klaasnicolaas"],
          [gh + "/.github/issues/30", "Audit #30"],
          [gh + "/pypackage-template", "Template"],
          [gh + "/python-maintenance", "Broncode"],
        ].map(([href, name]) => (
          <Link key={href} href={href} variant="ghost">
            {name}
          </Link>
        ))}
      </footer>
      <Details stack={stack} set={set} />
    </DetailContext.Provider>
  );
}
createRoot(document.getElementById("root")).render(<App />);
