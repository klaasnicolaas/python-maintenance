import type { Pack, Snapshot } from "./schema";

export const healthLabels = {
  fix: "Needs attention",
  review: "Review",
  unknown: "Unknown",
  pending: "Pending",
  healthy: "Healthy",
};
export type Health = keyof typeof healthLabels;
export const healthOrder = Object.keys(healthLabels) as Health[];
type Signal = {
  title: string;
  state: Health;
  evidence: string;
  href: string;
  action: string;
};

export const auditLimit = 14;
const activityLimit = 90;

// Compare UTC calendar dates, since commit dates have day precision.
export function age(updated: string, value: string) {
  const end = Date.parse(updated);
  const start = Date.parse(value);
  if (!Number.isFinite(end) || !Number.isFinite(start) || start > end) return null;
  return Math.floor(end / 86400000) - Math.floor(start / 86400000);
}

export function assess(
  p: Pack,
  { updated, auditDate }: Pick<Snapshot, "updated" | "auditDate">,
  gh: string,
) {
  const base = `${gh}/python-${p.n}`;
  const [sha, date, checks] = p.history[0];
  const ci: Health =
    checks === "SUCCESS"
      ? "healthy"
      : ["ERROR", "FAILURE"].includes(checks)
        ? "fix"
        : ["PENDING", "EXPECTED"].includes(checks)
          ? "pending"
          : "unknown";
  const auditAge = age(updated, auditDate);
  const missing = p.findings.includes("data unavailable");
  const findings = p.findings.filter((f) => f !== "data unavailable");
  const stale = auditAge != null && auditAge > auditLimit;
  const days = age(updated, date);
  const signals: Signal[] = [
    {
      title: "CI",
      state: ci,
      evidence: `Default branch · ${sha} · ${ci === "unknown" ? "No check result" : checks.toLowerCase()}`,
      href: `${base}/commit/${sha}/checks`,
      action: "Checks",
    },
    {
      title: "Coverage",
      state: p.cov == null ? "unknown" : p.cov < p.min ? "fix" : "healthy",
      evidence: `${p.cov == null ? "No measurement" : `${p.cov}%`} · Minimum ${p.min}%`,
      href: p.job || `${base}/actions`,
      action: p.job ? "Test log" : "Workflows",
    },
    {
      title: "Weekly audit",
      state:
        missing || auditAge == null || stale
          ? "unknown"
          : findings.length
            ? "review"
            : "healthy",
      evidence: [
        auditAge == null ? "Date unavailable" : auditDate.slice(0, 10),
        stale ? `Older than ${auditLimit} days` : `Valid for ${auditLimit} days`,
        missing && "Package data unavailable",
        findings.length ? findings.join(" · ") : !missing && "No findings reported",
      ]
        .filter(Boolean)
        .join(" · "),
      href: `${gh}/.github/issues/30`,
      action: "Audit",
    },
    {
      title: "Activity",
      state: days == null ? "unknown" : days > activityLimit ? "review" : "healthy",
      evidence: `${days == null ? "Commit date unavailable" : `Latest commit ${date}`} · Review after ${activityLimit} days without a commit`,
      href: `${base}/commits`,
      action: "Commits",
    },
  ];
  const state =
    healthOrder.find((key) => signals.some((s) => s.state === key)) ?? "unknown";
  return { state, signals };
}
