import { readFileSync } from "node:fs";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const dir = process.argv[2];
if (!dir) throw Error("Provide a directory containing old and new captures");
for (const width of [390, 1300]) {
  for (const page of [
    "overview",
    "actions",
    "trends",
    "releases",
    "packages",
    "pypi",
    "maintenance",
    "dependencies",
  ]) {
    const [before, after] = ["old", "new"].map((prefix) =>
      PNG.sync.read(readFileSync(`${dir}/${prefix}${page}${width}.png`)),
    );
    const diff = pixelmatch(before.data, after.data, null, width, before.height);
    console.log(width, page, diff);
    if (diff > width * before.height * 0.005) process.exitCode = 1;
  }
}
