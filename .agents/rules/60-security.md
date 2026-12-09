---
trigger: model_decision
description: Apply when handling credentials, dependencies, local saves, external integrations, CI, or repository permissions.
---

# Security and secrets

- Never commit tokens, API keys, private reference material, or credential-bearing MCP configuration.
- Keep secrets in ignored local environment files or a later approved secret store; browser-exposed VITE_* values are public.
- Validate and version imported or persisted save data before using it.
- Add integrations only for an identified need and request minimum permissions.
- Do not automatically install, generate paid assets, push, merge, or deploy from hooks.
- Record security-relevant changes in docs/SECURITY_MODEL.md.
