# Security Notes

This project keeps secrets out of model context and source controlled configuration. It is not a sandbox, vault replacement, or malware defense system.

## Protects Against

- accidentally pasting API keys into a chat
- committing `.env` files
- putting secrets inside MCP JSON
- asking an LLM to read and transform credentials
- leaking values through setup checks

## Does Not Protect Against

- a malicious child process that intentionally exfiltrates its environment
- malware on your machine
- terminal scrollback that already contains a pasted secret
- a compromised macOS user account
- APIs that log credentials on the server

## Recommended Use

Use separate profiles for separate tools. A newsletter script should not receive the same environment as a CRM enrichment script unless it needs the same credentials.

Prefer:

```bash
secret-env --profile exa -- node searchWorker.mjs
```

Over:

```bash
source .env
node searchWorker.mjs
```

The first command gives the child only what the selected profile allows. The second command usually exports everything into the shell session.

## Registry Safety

The registry can be public if it contains only labels and literals that are not secrets. Review it before publishing. A service label such as `cursor-secret:exa` is fine. A real token, cookie, OAuth refresh token, or private key is not.

Run:

```bash
npm run audit:public
```

The audit is intentionally simple. It catches obvious mistakes, but it is not proof that a repository contains no secrets.

## Rotation

If a real secret is pasted into a prompt, terminal transcript, issue, pull request, or commit, rotate it at the provider. Moving it into Keychain afterward does not undo the exposure.
