import type { Pack } from "./schema";

function clauses(value: string) {
  return value.replace(/\s/g, "").split(",").sort().join(",");
}
export function distribution(p: Pack) {
  const info = p.pypi?.status === "verified" ? p.pypi : undefined;
  const stats = info?.downloads;
  const version = !!(info && p.release && info.version !== p.release.replace(/^v/i, ""));
  const python = !!(info?.requires && p.py && clauses(info.requires) !== clauses(p.py));
  const missing = !info?.requires || !p.release || !p.py;
  const label = !info
    ? p.pypi?.status === "unverified"
      ? "Unverified"
      : p.pypi?.status === "not_found"
        ? "Not found"
        : "Unavailable"
    : version && python
      ? "Both differ"
      : version
        ? "Version differs"
        : python
          ? "Python differs"
          : missing
            ? "Incomplete"
            : "Matches";
  return {
    p,
    info,
    stats,
    label,
    flags: {
      all: true,
      version,
      python,
      missing,
      stats: stats?.month == null || stats.week == null || stats.day == null,
    },
  };
}
