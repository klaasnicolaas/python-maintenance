import { Check, CircleAlert } from "lucide-react";
import type { Snapshot } from "../src/schema";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./accordion";
import { Badge } from "./badge";
import { gh, useFleet } from "./model";

type Pin = NonNullable<Snapshot["pins"]>[number];
function short(value: string) {
  return value.replace(/\b[a-f0-9]{40}\b/g, (sha) => sha.slice(0, 8));
}

function PinRow({ pin }: { pin: Pin }) {
  const { data } = useFleet();
  const template = (source: string) =>
    `${gh}/pypackage-template/blob/${data.template?.sha ?? "main"}/${source === "pyproject.toml" ? "versions.json" : `template/${source}`}`;
  const action = pin.name.includes("/");
  return (
    <div className="space-y-2 py-2 text-sm wrap-anywhere">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          {pin.issues.length ? (
            <CircleAlert
              aria-label="Difference"
              className="size-4 shrink-0 text-destructive"
            />
          ) : (
            <Check aria-label="Matches" className="size-4 shrink-0 text-(--green)" />
          )}
          <span>{pin.name}</span>
        </span>
        <a
          className="text-primary hover:underline font-mono text-xs text-right"
          href={template(pin.source)}
          target="_blank"
          rel="noopener noreferrer"
          title={pin.expected}
        >
          <span className="sr-only">Template · {pin.name} · </span>
          {short(action ? pin.expected : pin.expected.slice(pin.name.length))}
        </a>
      </div>
      {pin.issues.map((i) => {
        const pkg = data.packs.find((p) => p.n === i.package);
        const repo = `${gh}/python-${i.package}`;
        return (
          <div
            key={i.package + i.path}
            className="ml-2 border-l pl-3 flex flex-wrap gap-2 items-center text-xs"
          >
            <a
              className="text-primary hover:underline"
              href={
                i.actual === "Missing workflow"
                  ? `${repo}/tree/${pkg?.comparison.head ?? "main"}/.github/workflows`
                  : `${repo}/blob/${pkg?.comparison.head ?? "main"}/${i.path}`
              }
              target="_blank"
              rel="noopener noreferrer"
            >
              {i.package} · {i.path.split("/").at(-1)}
            </a>
            <code title={i.actual}>{short(i.actual)}</code>
            {i.source !== pin.source && (
              <a href={template(i.source)} className="text-primary hover:underline">
                Template
              </a>
            )}
            {i.prs.map((num) => (
              <a
                key={num}
                className="text-primary hover:underline"
                href={`${repo}/pull/${num}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                Renovate #{num}
              </a>
            ))}
            {!i.prs.length &&
              (i.incomplete ? (
                <a href={`${repo}/pulls`} className="text-primary hover:underline">
                  Check open PRs
                </a>
              ) : (
                <Badge variant="outline">Review</Badge>
              ))}
          </div>
        );
      })}
    </div>
  );
}

export function TemplatePins() {
  const { data } = useFleet();
  if (!data.pins) return null;
  const groups = ["Development", "GitHub Actions"].map((label) => {
    const pins = (data.pins ?? [])
      .filter((pin) => pin.name.includes("/") === (label === "GitHub Actions"))
      .sort((a, b) => b.issues.length - a.issues.length || a.name.localeCompare(b.name));
    const matches = pins.filter((p) => !p.issues.length).length;
    return { label, pins, matches };
  });
  return (
    <section aria-label="Template matches">
      <h2 className="mb-2 text-sm text-muted-foreground">
        Template matches · {data.packs.length} packages
      </h2>
      <Accordion
        type="single"
        collapsible
        defaultValue={groups.find((g) => g.matches !== g.pins.length)?.label}
        className="grid gap-3 sm:grid-cols-2 items-start"
      >
        {groups.map(({ label, pins, matches }) => (
          <AccordionItem
            className="rounded-xl bg-card px-4 border last:border-b min-w-0"
            key={label}
            value={label}
          >
            <AccordionTrigger className="items-center gap-2 hover:no-underline">
              <span className="flex-1">{label}</span>
              <Badge
                variant="secondary"
                className={matches === pins.length ? "success" : "warning"}
              >
                {matches}/{pins.length}
              </Badge>
            </AccordionTrigger>
            <AccordionContent className="divide-y border-t">
              {pins.map((pin) => (
                <PinRow key={pin.name + pin.expected} pin={pin} />
              ))}
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </section>
  );
}
