import { age, auditLimit } from "./health";
import type { Snapshot } from "./schema";

export function timestamp(value?: string) {
  if (!value || !Number.isFinite(Date.parse(value))) return "Unavailable";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  });
}

export function sourceWarnings(data: Snapshot, now: number) {
  const elapsed = now - Date.parse(data.updated);
  const warnings: string[] = [];
  if (!Number.isFinite(elapsed) || elapsed < -300000)
    warnings.push("Invalid refresh time");
  else if (elapsed >= 14 * 3600000) warnings.push("Refresh overdue");
  const days = age(new Date(now).toISOString(), data.auditDate);
  if (days == null) warnings.push("Audit time unavailable");
  else if (days > auditLimit) warnings.push("Audit overdue");
  if (
    data.templateFindings.includes("data unavailable") ||
    data.packs.some((p) => p.findings.includes("data unavailable"))
  )
    warnings.push("Incomplete audit");
  if (data.packs.some((p) => p.cov == null || p.tests == null))
    warnings.push("Missing measurements");
  if (data.packs.some((p) => !p.pypi || p.pypi.status === "unavailable"))
    warnings.push("Incomplete PyPI data");
  if (!data.epicUpdated) warnings.push("Epic activity unavailable");
  return warnings;
}
