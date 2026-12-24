import { createRoot } from "react-dom/client";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Package,
  ListChecks,
  Workflow,
  ArrowUpRight,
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
      <header className="border-b bg-card">
        <div className="max-w-7xl mx-auto px-4 sm:px-7 flex items-center h-16 md:h-[74px] gap-3 lg:gap-10">
          <a
            href="#overzicht"
            className="flex items-center gap-2 font-bold text-[23px] tracking-[-1px]"
          >
            <svg
              viewBox="0 0 36 36"
              width="32"
              height="32"
              fill="none"
              aria-hidden="true"
            >
              <path fill="#6957f2" d="M18 1 34 9.7 18 18.5 2 9.7Z" />
              <path fill="#8e80ff" d="M2 13.2 16.5 21v14L2 27.1Z" />
              <path fill="#4a38c5" d="M34 13.2 19.5 21v14L34 27.1Z" />
              <path fill="#b9afff" d="m18 1 16 8.7-7.5 4.1-16-8.7Z" />
            </svg>{" "}
            PyFleet
          </a>
          <nav
            aria-label="Hoofdnavigatie"
            className="max-md:fixed bottom-0 inset-x-0 z-30 bg-background max-md:border-t grid grid-cols-4 md:flex gap-1 max-md:p-1 max-md:pb-[calc(4px+env(safe-area-inset-bottom))]"
          >
            {Object.entries(nav).map(([id, [label]], i) => {
              const Icon = [LayoutDashboard, Package, ListChecks, Workflow][i];
              return (
                <Button
                  key={id}
                  asChild
                  variant="ghost"
                  className="max-md:flex-col max-md:h-14 max-md:gap-1 max-md:text-[clamp(10px,2.95vw,12px)] max-lg:has-[>svg]:px-1 text-muted-foreground font-semibold aria-[current=page]:text-primary max-md:aria-[current=page]:bg-accent md:h-[74px] md:relative md:aria-[current=page]:after:absolute md:aria-[current=page]:after:bottom-0 md:aria-[current=page]:after:inset-x-2 md:aria-[current=page]:after:h-[3px] md:aria-[current=page]:after:rounded-t md:aria-[current=page]:after:bg-primary"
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
              variant="ghost"
              aria-label="Wissel kleurthema"
              className="size-11 md:size-9"
              size="icon"
              onClick={() => toggle(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </Button>
            <a
              href={gh}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="klaasnicolaas op GitHub"
              className="flex items-center gap-2 ml-2 pl-4 border-l text-[13px] font-semibold hover:text-primary"
            >
              <span className="rounded-full bg-[#272c45] text-white grid place-items-center size-8 text-xs">
                KN
              </span>
              <span className="hidden lg:inline">klaasnicolaas</span>
              <ArrowUpRight size={14} />
            </a>
          </div>
        </div>
      </header>
      <main className="max-w-7xl mx-auto px-4 sm:px-7 py-6 sm:py-8 space-y-5">
        <div className="flex items-start md:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2 md:gap-3 flex-wrap">
              <h1>{nav[view][0]}</h1>
              {view === "overzicht" && (
                <Badge
                  variant="secondary"
                  className={"health " + (healthy ? "success" : "warning")}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {healthy ? "Alles op orde" : "Aandacht nodig"}
                </Badge>
              )}
            </div>
            <p className="mt-1 text-muted-foreground">{subtitle[view]}</p>
          </div>{" "}
          <Button
            aria-label="Gegevensbronnen"
            variant="outline"
            className="max-md:rounded-full max-md:w-11 md:h-10"
            onClick={() => open("info")}
          >
            <Clock3 />
            <span className="hidden md:inline font-semibold">{checkedAt}</span>
          </Button>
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
