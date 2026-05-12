#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set([".git", ".claude", ".cursor", ".specstory", "node_modules", ".tmp", "coverage"]);
const INCLUDE_EXTENSIONS = new Set([".mjs", ".md", ".json", ".yml", ".yaml"]);

function extensionOf(path) {
  const match = path.match(/(\.[^.]+)$/);
  return match?.[1] || "";
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    const stats = statSync(path);
    if (stats.isDirectory()) {
      if (!SKIP_DIRS.has(entry)) files.push(...walk(path));
      continue;
    }
    files.push(path);
  }
  return files;
}

const files = walk(ROOT).filter((path) => INCLUDE_EXTENSIONS.has(extensionOf(path)));
let lines = 0;
const byExtension = new Map();

for (const path of files) {
  const rel = relative(ROOT, path);
  const extension = extensionOf(rel);
  const lineCount = readFileSync(path, "utf8").split(/\r?\n/).length;
  lines += lineCount;
  byExtension.set(extension, (byExtension.get(extension) || 0) + 1);
}

console.log("Environment Variables Handler stats");
console.log(`Files counted: ${files.length}`);
console.log(`Lines counted: ${lines}`);
console.log("By extension:");
for (const [extension, count] of [...byExtension.entries()].sort()) {
  console.log(`  ${extension}: ${count}`);
}
