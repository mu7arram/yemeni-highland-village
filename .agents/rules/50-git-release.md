---
trigger: model_decision
description: Apply when branching, committing, opening pull requests, configuring GitHub Actions, or preparing Vercel releases.
---

# GitHub and release workflow

## Version tags and releases

- Do not create a version tag for every merge or development cycle. Create a version tag only when the user approves a named, tested, and reviewable release point that is useful to preserve or share.
- Use Semantic Versioning with a leading `v` (`vMAJOR.MINOR.PATCH`). Before `1.0.0`, use `v0.MINOR.PATCH`: increment MINOR for a substantial playable milestone or meaningful feature set, and PATCH for a release-level fix that does not add a substantial feature. Reserve MAJOR for a deliberate post-1.0 breaking change.
- Treat milestone completion as a candidate release point, not an automatic release. Confirm the milestone's completion criteria, merged state on `main`, passing required checks, and user approval before creating the tag or GitHub release.
- Create an annotated tag on the exact approved `main` commit. Publish a GitHub release from that same tag with concise player-facing notes: what changed, notable limitations, and any required save or compatibility information. Never imply that a tag or release exists until GitHub confirms it.
- Record approved releases and their tags in the project history/status documentation. Do not rewrite or move a published version tag; issue a new patch version to correct a release.

- Keep `main` deployable and do approved cycle work on short-lived feature branches.
- Track the lockfile, docs, scripts, and approved assets in Git; exclude secrets, MCP credentials, build output (`dist/`), and unreviewed art (`art-workbench/*`).
- Use least-privilege GitHub Actions permissions (`contents: read` by default) and maintained action versions.
- CI must run only real scripts from `package.json` and must not publish, merge, or deploy without approval.
- Planned Vercel hosting builds the static Vite app (`npm run build` -> `dist/` on Node 24 from `.nvmrc`): PR branches may produce preview deployments for QA, while production deploys only from `main` after review and passing checks.
- Vercel preview URLs and production use separate browser origins; local IndexedDB/browser saves do not carry across origins.
- Do not commit, push, open a pull request, merge, or deploy unless the user asks.
