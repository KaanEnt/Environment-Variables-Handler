#!/usr/bin/env node
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";

const DEFAULT_REGISTRY = process.env.SECRET_ENV_REGISTRY || "~/.secret-env/registry.json";
const SECURITY_BIN = process.env.SECRET_ENV_SECURITY_BIN || "security";

function expandHome(value) {
  if (typeof value !== "string") return value;
  if (value === "~") return homedir();
  if (value.startsWith("~/")) return `${homedir()}${value.slice(1)}`;
  return value;
}

function fail(message, code = 1) {
  console.error(`[secret-env] ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const parsed = {
    registry: DEFAULT_REGISTRY,
    profile: "",
    command: [],
    checkOnly: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--") {
      parsed.command = argv.slice(index + 1);
      break;
    }
    if (arg === "--profile") {
      parsed.profile = argv[++index] || "";
      continue;
    }
    if (arg === "--registry") {
      parsed.registry = argv[++index] || "";
      continue;
    }
    if (arg === "--check") {
      parsed.checkOnly = true;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    fail(`Unknown argument: ${arg}`);
  }

  if (!parsed.profile) fail("Missing --profile <name>.");
  if (!parsed.checkOnly && parsed.command.length === 0) {
    fail("Missing command. Use: secret-env --profile <name> -- <command> [args...]");
  }

  return parsed;
}

function printHelp() {
  console.log(`Usage:
  secret-env --profile <name> -- <command> [args...]
  secret-env --profile <name> --check

Options:
  --registry <path>  Registry JSON path. Default: ${DEFAULT_REGISTRY}
  --check            Resolve the profile without launching a command.

Environment:
  SECRET_ENV_REGISTRY      Override the default registry path.
  SECRET_ENV_SECURITY_BIN  Override the macOS security binary for tests.
`);
}

function loadRegistry(registryPath) {
  const path = resolve(expandHome(registryPath));
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    fail(`Could not read registry at ${path}: ${error.message}`);
  }
}

function readKeychainSecret(envName, entry) {
  if (!entry.service || !entry.account) {
    fail(`Registry entry for ${envName} must include service and account.`);
  }

  const result = spawnSync(
    SECURITY_BIN,
    ["find-generic-password", "-s", entry.service, "-a", entry.account, "-w"],
    { encoding: "utf8" }
  );

  if (result.status !== 0) {
    if (entry.optional) return undefined;
    fail(`Missing Keychain item for ${envName} (service=${entry.service}, account=${entry.account}).`);
  }

  return result.stdout.replace(/\r?\n$/, "");
}

function resolveProfile(profileName, profile) {
  const env = {};
  const resolvedNames = new Set();

  for (const [envName, entry] of Object.entries(profile.env || {})) {
    if (!/^[A-Z0-9_]+$/.test(envName)) {
      fail(`Invalid environment variable name in registry: ${envName}`);
    }

    if (typeof entry.value === "string") {
      env[envName] = expandHome(entry.value);
      resolvedNames.add(envName);
      continue;
    }

    const value = readKeychainSecret(envName, entry);
    if (value !== undefined) {
      env[envName] = value;
      resolvedNames.add(envName);
    }
  }

  for (const group of profile.requireAny || []) {
    if (!Array.isArray(group) || group.length === 0) {
      fail(`Invalid requireAny group for profile ${profileName}.`);
    }
    if (!group.some((envName) => resolvedNames.has(envName))) {
      fail(`Profile ${profileName} requires at least one of: ${group.join(", ")}.`);
    }
  }

  return env;
}

const args = parseArgs(process.argv.slice(2));
const registry = loadRegistry(args.registry);
const profile = registry.profiles?.[args.profile];

if (!profile) {
  const names = Object.keys(registry.profiles || {}).sort().join(", ") || "(none)";
  fail(`Unknown profile "${args.profile}". Available profiles: ${names}`);
}

const childEnv = resolveProfile(args.profile, profile);

if (args.checkOnly) {
  console.log(
    `[secret-env] profile=${args.profile} resolved env=${Object.keys(childEnv).sort().join(",") || "(none)"}`
  );
  process.exit(0);
}

const [command, ...commandArgs] = args.command;
const child = spawn(command, commandArgs, {
  env: { ...process.env, ...childEnv },
  stdio: "inherit",
});

child.on("error", (error) => {
  fail(`Failed to start command: ${error.message}`);
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exit(code ?? 1);
});
