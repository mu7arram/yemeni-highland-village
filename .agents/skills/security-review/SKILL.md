---
name: security-review
description: Reviews code, dependencies, saves, secrets, CI, or external integrations for security concerns and least-privilege access. Don't use for visual or gameplay design reviews.
---

# Security review workflow

1. Read docs/SECURITY_MODEL.md and inspect only files relevant to the requested review.
2. Check secret exposure, untrusted input, persistence boundaries, dependency changes, and workflow permissions.
3. Trace how data enters, is validated, stored, and rendered.
4. Report concrete findings with impact and location; do not print secret values.
5. Keep the review read-only unless the user separately asks for fixes.
6. Do not install, upgrade, or auto-fix dependencies as part of a review.
