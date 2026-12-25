import type { Pack } from "./schema";

function clauses(value: string) {
  return value.replace(/\s/g, "").split(",").sort().join(",");
}

type Result = {
  kind:
    | "match"
    | "expected"
    | "pending"
    | "absent"
    | "mismatch"
    | "unknown"
    | "failed"
    | "yanked";
  label: string;
  reason?: string;
};

function compare(p: Pack, version: boolean, python: boolean): Result {
  const pub = p.publication?.state;
  if (pub === "Yanked")
    return {
      kind: "yanked",
      label: "Yanked",
      reason: "The tagged files were withdrawn from PyPI.",
    };
  if (pub === "Run failed" || pub === "Delayed") return { kind: "failed", label: pub };
  if (pub === "Running" || pub === "Propagating")
    return {
      kind: "pending",
      label: "Publishing",
      reason:
        pub === "Running"
          ? "Release workflow in progress."
          : "Waiting for PyPI to update.",
    };
  if (pub === "Missing artifacts")
    return {
      kind: "absent",
      label: p.publication?.files?.length ? "Incomplete release" : "Missing release",
    };
  if (p.pypi?.status === "not_found") return { kind: "absent", label: "Not found" };
  if (p.pypi?.status !== "verified")
    return {
      kind: "unknown",
      label: p.pypi?.status === "unverified" ? "Unverified" : "Unavailable",
    };
  if (!p.release) return { kind: "absent", label: "No GitHub release" };
  if (pub === "Unknown")
    return {
      kind: "unknown",
      label: "Unknown",
      reason: "Publication evidence unavailable.",
    };
  if (version || pub === "Version mismatch")
    return { kind: "mismatch", label: python ? "Both differ" : "Version differs" };
  if (!p.pypi.requires || !p.py)
    return {
      kind: "unknown",
      label: "Unknown",
      reason: "Python requirement not reported.",
    };
  const audit = p.audit;
  if (audit?.python && clauses(audit.python) !== clauses(p.pypi.requires))
    return {
      kind: "mismatch",
      label: "Metadata differs",
      reason: `Wheel requires Python ${audit.python}.`,
    };
  if (!python) return { kind: "match", label: "Matches" };
  if (
    p.comparison.state === "ahead" &&
    !p.comparison.partial &&
    audit?.python &&
    (audit.status === "maintenance" || audit.status === "recommended")
  )
    return {
      kind: "expected",
      label: "Expected change",
      reason:
        audit.status === "maintenance"
          ? "Maintenance only · reviewed Python change."
          : "Reviewed Python change · not yet published.",
    };
  return { kind: "mismatch", label: "Python differs" };
}

export function distribution(p: Pack) {
  const info = p.pypi?.status === "verified" ? p.pypi : undefined;
  const stats = info?.downloads;
  const version = !!(info && p.release && info.version !== p.release.replace(/^v/i, ""));
  const python = !!(info?.requires && p.py && clauses(info.requires) !== clauses(p.py));
  const result = compare(p, version, python);
  const { kind } = result;
  return {
    p,
    info,
    stats,
    ...result,
    flags: {
      all: true,
      version,
      python,
      review: ["absent", "mismatch", "failed", "yanked"].includes(kind),
      expected: kind === "expected",
      pending: kind === "pending",
      absent: kind === "absent",
      mismatch: kind === "mismatch",
      unknown: kind === "unknown",
      yanked: kind === "yanked",
      missing: !info?.requires || !p.release || !p.py,
      stats: stats?.month == null || stats.week == null || stats.day == null,
    },
  };
}
