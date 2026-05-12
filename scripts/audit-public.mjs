#!/usr/bin/env node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();
const SKIP_DIRS = new Set([".git", ".claude", ".cursor", ".specstory", "node_modules", ".tmp", "coverage"]);
const SKIP_FILES = new Set(["package-lock.json"]);
const TEXT_EXTENSIONS = new Set([
  ".json",
  ".md",
  ".mjs",
  ".js",
  ".yml",
  ".yaml",
  ".txt",
  ".gitignore",
]);

const SECRET_PATTERNS = [
  /tvly-[A-Za-z0-9_-]{20,}/,
  /sk-[A-Za-z0-9_-]{20,}/,
  /xai-[A-Za-z0-9_-]{20,}/,
  /AIza[A-Za-z0-9_-]{20,}/,
  /ghp_[A-Za-z0-9_]{20,}/,
  /[A-Za-z0-9+/]{40,}={0,2}/,
];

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

const findings = [];

for (const path of walk(ROOT)) {
  const rel = relative(ROOT, path);
  if (SKIP_FILES.has(rel)) continue;
  if (!TEXT_EXTENSIONS.has(extensionOf(rel)) && !TEXT_EXTENSIONS.has(rel)) continue;

  const content = readFileSync(path, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, index) => {
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.test(line)) {
        findings.push(`${rel}:${index + 1}: possible secret-like value`);
      }
    }
  });
}

if (findings.length > 0) {
  console.error("[audit-public] Potential secrets found:");
  for (const finding of findings) console.error(`- ${finding}`);
  process.exit(1);
}

console.log("[audit-public] no obvious secret-like values found");
