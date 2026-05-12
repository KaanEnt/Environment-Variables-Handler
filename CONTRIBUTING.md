# Contributing

Contributions are welcome if they preserve the core invariant: secret values must not be printed, committed, or passed through configuration that models can read.

Before opening a pull request:

```bash
npm test
npm run check
```

Guidelines:

- Keep runtime dependencies at zero unless there is a strong reason.
- Add tests for CLI behavior changes.
- Use fake Keychain fixtures in tests, not real credentials.
- Keep examples realistic but fake.
- Do not add generated docs or screenshots that include local secrets.
