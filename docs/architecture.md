# Architecture

Environment Variables Handler is a small process launcher. It does not broker requests at runtime and it does not proxy API calls. Its job is to resolve a known profile, fetch only the allowed secrets for that profile, and start a child process with those values in its environment.

## Flow

```mermaid
flowchart LR
  User[User or MCP host] --> CLI[secret-env]
  CLI --> Registry[Registry JSON]
  CLI --> Keychain[macOS Keychain]
  Keychain --> CLI
  CLI --> Child[Child process]
  Child --> API[External API]
```

## Components

`secret-set` handles setup. It registers profile metadata in the registry and stores the secret value in Keychain.

`secret-env` handles execution. It reads the registry, resolves Keychain values, validates required groups, and spawns the child command.

The registry is an allowlist. Unknown variables are not injected by `secret-env`; they must be part of the selected profile.

The Keychain item stores the secret. The registry stores only:

- profile name
- environment variable name
- Keychain service label
- Keychain account label
- optional flags
- literal values that are not secrets

## Why Child Process Injection

Passing secrets to a child process keeps the raw value out of:

- prompts
- README files
- MCP JSON
- agent rules
- shell history, when using the interactive prompt
- source controlled registries

The target process still receives the variable in the normal `process.env` shape, so existing tools usually do not need code changes.

## Registry Resolution

Resolution order for each profile entry:

1. If `value` exists, expand `~` and inject it as a literal value that is not a secret.
2. Otherwise, read `service` and `account` from macOS Keychain.
3. If the entry is optional and missing, skip it.
4. If `requireAny` is present, ensure at least one variable in each group resolved.

## Testability

The scripts support `SECRET_ENV_SECURITY_BIN`, which points to an executable compatible with `security`. Tests use `test/fixtures/fake-security.mjs` instead of real Keychain access.

This keeps tests deterministic and avoids storing real credentials in CI.
