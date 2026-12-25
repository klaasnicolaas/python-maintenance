import { Link as RouteLink } from "@tanstack/react-router";
import { type Health, healthLabels } from "../src/health";
import type { Pack } from "../src/schema";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";
import { Badge } from "./badge";
import { Button } from "./button";
import { Link } from "./common";
import { useFleet } from "./model";

const tones = {
  healthy: "success",
  fix: "warning",
  review: "brand",
  unknown: "",
  pending: "info",
};
export function HealthBadge({ state }: { state: Health }) {
  return (
    <Badge variant="secondary" className={tones[state]}>
      {healthLabels[state]}
    </Badge>
  );
}

export function PackageHealth({ p }: { p: Pack }) {
  const { health, queue, data } = useFleet();
  const { state, signals } = health[p.n];
  const actions = queue.filter((item) => item.scope.split(" ")[0] === p.n);
  return (
    <section aria-label="Package health" className="rounded-xl border">
      <div className="flex flex-wrap gap-2 items-center justify-between p-3">
        <h2>Package health</h2>
        <HealthBadge state={state} />
      </div>
      <ul className="divide-y border-y">
        {signals.map((s) => (
          <li key={s.title} className="flex items-center justify-between gap-2 p-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 font-medium">
                {s.title}
                <HealthBadge state={s.state} />
              </div>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">{s.evidence}</p>
            </div>
            <Link variant="ghost" href={s.href}>
              {s.action}
            </Link>
          </li>
        ))}
      </ul>
      <div className="px-3 text-xs text-muted-foreground [&>a]:mb-3">
        <Accordion type="single" collapsible>
          <AccordionItem value="health">
            <AccordionTrigger className="text-xs">
              How health is assessed
            </AccordionTrigger>
            <AccordionContent className="text-xs leading-5 pb-3">
              {data.updated.slice(0, 10)} UTC · Failures take priority, followed by
              review, unknown and pending. PRs are tracked separately.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
        {actions.length > 0 && (
          <Button asChild size="sm" variant="outline">
            <RouteLink to="/actions/" search={{ q: p.n }}>
              View in Action Center
            </RouteLink>
          </Button>
        )}
      </div>
    </section>
  );
}
