---
trigger: model_decision
description: Apply when branching, committing, opening pull requests, configuring GitHub Actions, or preparing Vercel releases.
---

# GitHub and release workflow

- Keep main deployable and use focused branches for feature work.
- Keep the lockfile, docs, scripts, and approved assets in Git; exclude secrets, generated output, and unreviewed art.
- Use least-privilege workflow permissions and maintained action versions.
- CI must run only scripts that exist and must not publish, merge, or deploy without approval.
- Vercel previews have separate browser origins; local save data will not carry between origins.
- Do not push or open a pull request unless the user asks.
