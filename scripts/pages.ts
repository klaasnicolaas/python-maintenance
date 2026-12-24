import { createHash } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { snapshot } from "../src/schema.ts";

const output = "dist/pages/python-maintenance";
snapshot.parse(JSON.parse(readFileSync("dist/client/data.json", "utf8")));
const shell = readFileSync("dist/client/_shell.html", "utf8");
// Permit only the inline bootstrap scripts generated for this particular build.
const hashes = Array.from(
  shell.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),
  ([, body]) => `'sha256-${createHash("sha256").update(body).digest("base64")}'`,
);
const policy =
  "default-src 'none'; script-src 'self' " +
  hashes.join(" ") +
  "; connect-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; base-uri 'none'; form-action 'none'";
const html = shell.replace(
  "<head>",
  `<head><meta http-equiv="Content-Security-Policy" content="${policy}">`,
);
rmSync(output, { recursive: true, force: true });
mkdirSync(output, { recursive: true });
for (const name of ["assets", "data.json", "favicon.svg"])
  cpSync(`dist/client/${name}`, `${output}/${name}`, { recursive: true });
for (const route of ["", "actions", "maintenance", "packages", "dependencies"]) {
  const dir = `${output}/${route}`;
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/index.html`, html);
}
