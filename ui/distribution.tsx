import { distribution } from "../src/pypi";
import type { Pack } from "../src/schema";
import { Badge } from "./badge";
import { Link } from "./common";
import { fmt } from "./model";

export function Comparison({ row }: { row: ReturnType<typeof distribution> }) {
  return (
    <Badge
      variant="secondary"
      className={
        row.flags.review
          ? "warning"
          : row.kind === "match"
            ? "success"
            : row.flags.unknown
              ? ""
              : "info"
      }
    >
      {row.label}
    </Badge>
  );
}
export const periods = { day: "Last day", week: "Last week", month: "Last month" };
export function count(n?: number | null) {
  return n == null ? "—" : fmt(n);
}
export function Distribution({ p }: { p: Pack }) {
  const row = distribution(p);
  const { info, stats } = row;
  const name = encodeURIComponent(p.name.toLowerCase().replace(/[-_.]+/g, "-"));
  return (
    <section aria-label="PyPI distribution" className="rounded-xl border p-3 space-y-3">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2>PyPI · {p.name}</h2>
        <Comparison row={row} />
      </div>
      {row.reason && <p className="text-xs text-muted-foreground">{row.reason}</p>}
      {info ? (
        <>
          <dl className="grid grid-cols-2 gap-3 text-xs">
            {[
              ["Published version", info.version],
              ["GitHub release", p.release],
              ["Requires Python", info.requires],
              ["Default branch", p.py],
            ].map(([label, v]) => (
              <div key={label}>
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium text-sm">{v || "Unknown"}</dd>
              </div>
            ))}
          </dl>
          <p className="text-xs">
            Python classifiers · {info.python.join(", ") || "Not listed"}
          </p>
          <div className="grid grid-cols-3 gap-1">
            {Object.entries(periods).map(([k, label]) => (
              <div key={k} className="rounded-md bg-muted p-2 text-xs">
                {label}
                <strong className="block text-base">
                  {count(stats?.[k as keyof typeof periods])}
                </strong>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {stats
              ? `Downloads · ${stats.fetched} UTC · Mirrors excluded`
              : "Download statistics unavailable."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Link href={`https://pypi.org/project/${name}/`}>PyPI</Link>
            <Link href={`https://pypistats.org/packages/${name}`}>PyPI Stats</Link>
          </div>
        </>
      ) : (
        <p className="text-muted-foreground">
          {row.flags.pending
            ? "Awaiting published metadata."
            : p.pypi?.status === "unverified"
              ? "The distribution name or repository link could not be verified."
              : p.pypi?.status === "not_found"
                ? "Distribution not found. Check whether it was renamed."
                : "Published metadata is unavailable."}
        </p>
      )}
    </section>
  );
}
