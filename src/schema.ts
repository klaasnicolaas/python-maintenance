import { z } from "zod";

const str = z.string(),
  num = z.number(),
  strings = str.array();
const pin = z.tuple([str, str]).nullable();
const pack = z.object({
  n: str,
  name: str,
  desc: str,
  stars: num,
  issues: num,
  release: str,
  date: str,
  py: str,
  pin: str,
  matrix: strings,
  cov: num.nullable(),
  tests: num.nullable(),
  job: z.string().startsWith("https://github.com/").or(z.literal("")).nullable(),
  min: num,
  deps: strings,
  dev: strings,
  optional: z.record(str, strings),
  history: z.tuple([str, str, str, str]).array().min(1),
  codecov: pin,
  findings: strings,
  prs: z.object({ num, title: str, bot: z.boolean() }).array(),
});
const epic = z.object({
  id: num,
  title: str,
  open: z.boolean(),
  date: str,
  total: num,
  done: num,
  links: z.tuple([str, num]).array(),
});
export const snapshot = z.object({
  updated: str,
  auditDate: str,
  baseline: z.record(str, str),
  codecov: pin,
  templateFindings: strings,
  packs: pack.array().min(1),
  epics: epic.array(),
});
export type Pack = z.infer<typeof pack>;
export type Commit = Pack["history"][number];
export type Epic = z.infer<typeof epic>;
export type Snapshot = z.infer<typeof snapshot>;
