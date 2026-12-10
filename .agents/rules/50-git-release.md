---
trigger: model_decision
description: Apply when branching, committing, opening pull requests, configuring GitHub Actions, or preparing Vercel releases.
---

# GitHub and release workflow

- Keep `main` deployable and do approved cycle work on short-lived feature branches.
- Track the lockfile, docs, scripts, and approved assets in Git; exclude secrets, MCP credentials, build output (`dist/`), and unreviewed art (`art-workbench/*`).
- Use least-privilege GitHub Actions permissions (`contents: read` by default) and maintained action versions.
- CI must run only real scripts from `package.json` and must not publish, merge, or deploy without approval.
- Planned Vercel hosting builds the static Vite app (`npm run build` -> `dist/` on Node 24 from `.nvmrc`): PR branches may produce preview deployments for QA, while production deploys only from `main` after review and passing checks.
- Vercel preview URLs and production use separate browser origins; local IndexedDB/browser saves do not carry across origins.
- Do not commit, push, open a pull request, merge, or deploy unless the user asks.
