#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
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
  console.error(`[secret-set] ${message}`);
  process.exit(code);
}

function parseArgs(argv) {
  const parsed = {
    registry: DEFAULT_REGISTRY,
    profile: "",
    env: "",
    service: "",
    account: "",
    label: "",
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--registry") {
      parsed.registry = argv[++index] || "";
      continue;
    }
    if (arg === "--profile") {
      parsed.profile = argv[++index] || "";
      continue;
    }
    if (arg === "--env") {
      parsed.env = argv[++index] || "";
      continue;
    }
    if (arg === "--service") {
      parsed.service = argv[++index] || "";
      continue;
    }
    if (arg === "--account") {
      parsed.account = argv[++index] || "";
      continue;
    }
    if (arg === "--label") {
      parsed.label = argv[++index] || "";
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      printHelp();
      process.exit(0);
    }
    fail(`Unknown argument: ${arg}`);
  }

  if ((parsed.profile && !parsed.env) || (!parsed.profile && parsed.env)) {
    fail("Use --profile and --env together.");
  }
  return parsed;
}

function printHelp() {
  console.log(`Usage:
  secret-set --profile <profile> --env <ENV_NAME>
  printf '%s' "$SECRET_VALUE" | secret-set --profile <profile> --env <ENV_NAME>
  secret-set --service <service> --account <account> [--label <label>]

Unknown profile/env pairs are registered automatically with service cursor-secret:<profile>
and account <ENV_NAME>. Use --service or --account to override those defaults.
If stdin is a terminal, the helper prompts for the secret without echoing it.
If stdin is piped, the piped value is stored. The value is never printed.

Environment:
  SECRET_ENV_REGISTRY      Override the default registry path.
  SECRET_ENV_SECURITY_BIN  Override the macOS security binary for tests.
`);
}

function loadRegistry(registryPath) {
  const path = resolve(expandHome(registryPath));
  try {
    return { path, data: JSON.parse(readFileSync(path, "utf8")) };
  } catch (error) {
    fail(`Could not read registry at ${path}: ${error.message}`);
  }
}

function validateEnvName(envName) {
  if (!/^[A-Z0-9_]+$/.test(envName)) {
    fail(`Invalid env name ${envName}. Use uppercase letters, numbers, and underscores.`);
  }
}

function validateProfileName(profileName) {
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(profileName)) {
    fail(`Invalid profile name ${profileName}.`);
  }
}

function applyProfile(args) {
  if (!args.profile) return args;

  validateProfileName(args.profile);
  validateEnvName(args.env);

  const registry = loadRegistry(args.registry);
  registry.data.profiles ||= {};
  registry.data.profiles[args.profile] ||= {
    description: `${args.profile} credentials.`,
    env: {},
  };
  registry.data.profiles[args.profile].env ||= {};

  let entry = registry.data.profiles[args.profile].env[args.env];

  if (!entry) {
    entry = {
      service: args.service || `cursor-secret:${args.profile}`,
      account: args.account || args.env,
    };
    registry.data.profiles[args.profile].env[args.env] = entry;
    writeFileSync(registry.path, JSON.stringify(registry.data, null, 2) + "\n");
    console.log(`[secret-set] registered profile=${args.profile}, env=${args.env}`);
  }
  if (entry.value) {
    fail(`${args.env} in profile ${args.profile} is a literal value entry, not a Keychain secret.`);
  }

  return {
    ...args,
    service: args.service || entry.service || `cursor-secret:${args.profile}`,
    account: args.account || entry.account || args.env,
    label: args.label || `${args.profile}:${args.env}`,
  };
}

function readSecret(args) {
  if (!process.stdin.isTTY) {
    return readFileSync(0, "utf8").replace(/\r?\n$/, "");
  }

  const prompt = `Enter value for ${args.account}: `;
  process.stderr.write(prompt);
  const result = spawnSync("bash", ["-lc", "IFS= read -rs secret; printf '%s' \"$secret\""], {
    encoding: "utf8",
    stdio: ["inherit", "pipe", "inherit"],
  });
  process.stderr.write("\n");

  if (result.status !== 0) {
    fail(`Could not read secret for ${args.account}.`);
  }

  return result.stdout;
}

const args = parseArgs(process.argv.slice(2));
const resolvedArgs = applyProfile(args);

if (!resolvedArgs.service) fail("Missing --service <name>.");
if (!resolvedArgs.account) fail("Missing --account <name>.");

const value = readSecret(resolvedArgs);

if (!value) {
  fail("No secret value received on stdin.");
}

const commandArgs = [
  "add-generic-password",
  "-U",
  "-s",
  resolvedArgs.service,
  "-a",
  resolvedArgs.account,
  "-w",
  value,
];

if (resolvedArgs.label) {
  commandArgs.push("-l", resolvedArgs.label);
}

const result = spawnSync(SECURITY_BIN, commandArgs, {
  encoding: "utf8",
  stdio: ["ignore", "pipe", "pipe"],
});

if (result.status !== 0) {
  fail(`Keychain update failed for service=${resolvedArgs.service}, account=${resolvedArgs.account}.`);
}

console.log(`[secret-set] stored service=${resolvedArgs.service}, account=${resolvedArgs.account}`);
