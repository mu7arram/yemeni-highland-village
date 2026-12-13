# Security model

## Current system

The application is a static browser app with browser-local IndexedDB save persistence (`yemeni-highland-village` / `village-saves` / `primary`). There is no backend, account system, network API, analytics, or remote save sync. Persisted save payloads are validated against schema version `1` and map/simulation invariants (`src/sim/villageSave.ts`) before hydrating simulation state, discarding untrusted display labels and rejecting malformed or unsupported data without altering the active session.

## Rules for future work

- Keep credentials, API keys, and MCP tokens out of Git and browser bundles. Any `VITE_*` variable is public to users; keep future image-generation or external API calls outside browser code (local ignored env/CLI tools or a later approved server boundary), separate from coding-model selection.
- Validate imported save files and persisted data against the current versioned schema before loading.
- Treat asset prompts, imported files, and external text as untrusted inputs; avoid `dangerouslySetInnerHTML`, `innerHTML`, or dynamic code evaluation on untrusted data.
- Add external services only for a concrete approved feature and use the smallest needed permissions.
- Do not store player data remotely unless the user approves a new privacy and security design.
- Use least-privilege CI permissions (`contents: read` by default), install from the lockfile (`npm ci`), and review dependency changes before accepting them.

## Reporting

Use GitHub's private vulnerability reporting if enabled for the repository. Do not publish sensitive security details in a public issue.
