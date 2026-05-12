import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";
import assert from "node:assert/strict";

const root = resolve(import.meta.dirname, "..");
const secretSet = join(root, "bin", "secret-set.mjs");
const secretEnv = join(root, "bin", "secret-env.mjs");
const fakeSecurity = join(root, "test", "fixtures", "fake-security.mjs");

function createHarness() {
  const dir = mkdtempSync(join(tmpdir(), "secret-env-test-"));
  const registry = join(dir, "registry.json");
  const store = join(dir, "store.json");
  writeFileSync(registry, JSON.stringify({ version: 1, profiles: {} }, null, 2));

  const env = {
    ...process.env,
    SECRET_ENV_SECURITY_BIN: fakeSecurity,
    SECRET_ENV_FAKE_STORE: store,
  };

  return { dir, registry, store, env };
}

test("secret-set registers unknown profile env pairs", () => {
  const harness = createHarness();
  const result = spawnSync(
    secretSet,
    ["--registry", harness.registry, "--profile", "demo", "--env", "DEMO_API_KEY"],
    {
      input: "super-secret-value",
      encoding: "utf8",
      env: harness.env,
    }
  );

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /registered profile=demo, env=DEMO_API_KEY/);
  assert.match(result.stdout, /stored service=cursor-secret:demo, account=DEMO_API_KEY/);
  assert.doesNotMatch(result.stdout, /super-secret-value/);

  const registry = JSON.parse(readFileSync(harness.registry, "utf8"));
  assert.deepEqual(registry.profiles.demo.env.DEMO_API_KEY, {
    service: "cursor-secret:demo",
    account: "DEMO_API_KEY",
  });
});

test("secret-env checks profiles without printing secret values", () => {
  const harness = createHarness();
  spawnSync(secretSet, ["--registry", harness.registry, "--profile", "demo", "--env", "DEMO_API_KEY"], {
    input: "super-secret-value",
    encoding: "utf8",
    env: harness.env,
  });

  const result = spawnSync(secretEnv, ["--registry", harness.registry, "--profile", "demo", "--check"], {
    encoding: "utf8",
    env: harness.env,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /resolved env=DEMO_API_KEY/);
  assert.doesNotMatch(result.stdout, /super-secret-value/);
});

test("secret-env injects secrets only into the child process", () => {
  const harness = createHarness();
  spawnSync(secretSet, ["--registry", harness.registry, "--profile", "demo", "--env", "DEMO_API_KEY"], {
    input: "super-secret-value",
    encoding: "utf8",
    env: harness.env,
  });

  const result = spawnSync(
    secretEnv,
    [
      "--registry",
      harness.registry,
      "--profile",
      "demo",
      "--",
      process.execPath,
      "-e",
      "process.stdout.write(process.env.DEMO_API_KEY === 'super-secret-value' ? 'injected' : 'missing')",
    ],
    {
      encoding: "utf8",
      env: harness.env,
    }
  );

  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "injected");
});

test("requireAny allows optional secret alternatives", () => {
  const harness = createHarness();
  writeFileSync(
    harness.registry,
    JSON.stringify(
      {
        version: 1,
        profiles: {
          clay: {
            requireAny: [["CLAY_API_KEY", "CLAY_COOKIE"]],
            env: {
              CLAY_API_KEY: {
                service: "cursor-secret:clay",
                account: "CLAY_API_KEY",
                optional: true,
              },
              CLAY_COOKIE: {
                service: "cursor-secret:clay",
                account: "CLAY_COOKIE",
                optional: true,
              },
            },
          },
        },
      },
      null,
      2
    )
  );

  spawnSync(secretSet, ["--registry", harness.registry, "--profile", "clay", "--env", "CLAY_COOKIE"], {
    input: "cookie-value",
    encoding: "utf8",
    env: harness.env,
  });

  const result = spawnSync(secretEnv, ["--registry", harness.registry, "--profile", "clay", "--check"], {
    encoding: "utf8",
    env: harness.env,
  });

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /CLAY_COOKIE/);
});
