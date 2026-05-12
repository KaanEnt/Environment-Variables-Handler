# Environment Variables Handler

Environment variable injection through macOS Keychain for AI agents, MCP servers, and local automation.

![Node](https://img.shields.io/badge/node-%3E%3D20-339933)
![License](https://img.shields.io/badge/license-MIT-blue)
![Runtime deps](https://img.shields.io/badge/runtime_dependencies-0-brightgreen)
![Secret values in repo](https://img.shields.io/badge/secret_values_in_repo-0-brightgreen)

## Why This Exists

AI coding agents often need to run tools that require API keys: MCP servers, enrichment tools, email clients, deployment CLIs, and workflow scripts. The unsafe pattern is to paste secrets into a prompt, `.env`, `AGENTS.md`, or a config file the agent can read.

This project uses a different pattern:

1. Store the real value in macOS Keychain.
2. Keep only metadata that is not secret in a JSON registry.
3. Launch the target process through `secret-env`.
4. Inject the variables only into that child process.

The model can know that a tool needs `EXA_API_KEY`. It never needs to know the value.

## Features

- `secret-set`: register a profile/env pair and store the secret in macOS Keychain.
- `secret-env`: resolve a profile and launch a command with the resolved variables.
- Registry allowlists so random env vars are not injected accidentally.
- Literal values for paths and base URLs that are not secrets.
- `requireAny` support for APIs that accept one of several credentials.
- Redacted `--check` mode for readiness checks.
- A public audit script that scans this repo for obvious secret patterns.
- Tests that use a fake `security` binary, so behavior is covered without real credentials.

## Quick Start

Install from a local checkout:

```bash
git clone https://github.com/<youruser>/Environment-Variables-Handler.git
cd Environment-Variables-Handler
npm link
```

Create a registry:

```bash
mkdir -p ~/.secret-env
cp examples/registry.example.json ~/.secret-env/registry.json
```

Store a secret. If the profile/env pair does not exist yet, it is registered automatically.

```bash
secret-set --profile exa --env EXA_API_KEY
```

You will be prompted for the value. It is not echoed and is not printed.

Check that the profile resolves without revealing the value:

```bash
secret-env --profile exa --check
```

Run a command with the variable injected:

```bash
secret-env --profile exa -- node -e "console.log(process.env.EXA_API_KEY ? 'ready' : 'missing')"
```

## Registry Format

The registry stores service/account labels, not secrets:

```json
{
  "version": 1,
  "profiles": {
    "exa": {
      "description": "Exa API credentials.",
      "env": {
        "EXA_API_KEY": {
          "service": "cursor-secret:exa",
          "account": "EXA_API_KEY"
        }
      }
    }
  }
}
```

Profiles can include literal values that are not secrets:

```json
{
  "env": {
    "API_BASE_URL": {
      "value": "https://api.example.com"
    }
  }
}
```

Profiles can require one of several optional credentials:

```json
{
  "requireAny": [["CLAY_API_KEY", "CLAY_COOKIE"]],
  "env": {
    "CLAY_API_KEY": {
      "service": "cursor-secret:clay",
      "account": "CLAY_API_KEY",
      "optional": true
    },
    "CLAY_COOKIE": {
      "service": "cursor-secret:clay",
      "account": "CLAY_COOKIE",
      "optional": true
    }
  }
}
```

## MCP Example

Cursor or any MCP host can launch a server through the broker:

```json
{
  "mcpServers": {
    "mySecureServer": {
      "command": "secret-env",
      "args": [
        "--profile",
        "exa",
        "--",
        "node",
        "/absolute/path/to/server/dist/index.js"
      ]
    }
  }
}
```

The MCP server sees `process.env.EXA_API_KEY`. The host config does not contain the key.

See [`examples/cursor-mcp.example.json`](examples/cursor-mcp.example.json) for a fuller host config shape.

## Security Model

This tool is designed to stop secrets from entering LLM visible context:

- no raw values in prompts
- no raw values in registry files
- no raw values in MCP JSON
- no raw values printed by readiness checks

It does not make a malicious child process safe. If you inject `EXA_API_KEY` into a process, that process can use it. The point is deterministic secret delivery with limited context, not sandboxing.

Read more in [`docs/architecture.md`](docs/architecture.md) and [`docs/security.md`](docs/security.md).

## Commands

```bash
secret-set --profile <profile> --env <ENV_NAME>
secret-set --service <service> --account <account>
secret-env --profile <profile> --check
secret-env --profile <profile> -- <command> [args...]
```

Environment overrides:

```bash
SECRET_ENV_REGISTRY=~/custom/registry.json
SECRET_ENV_SECURITY_BIN=/path/to/security_cli
```

## Development

```bash
npm test
npm run check
npm run audit:public
npm run stats
```

Current project stats:

- 2 CLI commands
- 0 runtime dependencies
- 4 automated tests
- 1 fake Keychain fixture
- 1 public secret audit script
- macOS Keychain backend through the native `security` CLI

## License

MIT. See [`LICENSE`](LICENSE).
