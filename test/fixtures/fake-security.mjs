#!/usr/bin/env node
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const storePath = process.env.SECRET_ENV_FAKE_STORE;

if (!storePath) {
  console.error("SECRET_ENV_FAKE_STORE is required");
  process.exit(2);
}

function loadStore() {
  if (!existsSync(storePath)) return {};
  return JSON.parse(readFileSync(storePath, "utf8"));
}

function saveStore(store) {
  writeFileSync(storePath, JSON.stringify(store, null, 2) + "\n");
}

function readFlag(args, name) {
  const index = args.indexOf(name);
  if (index === -1) return "";
  return args[index + 1] || "";
}

const args = process.argv.slice(2);
const command = args[0];
const service = readFlag(args, "-s");
const account = readFlag(args, "-a");
const key = `${service}\u0000${account}`;

if (command === "add-generic-password") {
  const value = readFlag(args, "-w");
  const store = loadStore();
  store[key] = value;
  saveStore(store);
  process.exit(0);
}

if (command === "find-generic-password") {
  const store = loadStore();
  if (!Object.hasOwn(store, key)) process.exit(44);
  process.stdout.write(store[key]);
  process.exit(0);
}

console.error(`Unsupported fake security command: ${command}`);
process.exit(2);
