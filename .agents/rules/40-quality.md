---
trigger: model_decision
description: Apply when changing code, configuration, dependencies, or release readiness.
---

# Quality and verification

- Prefer small, typed changes that solve the selected task without unrelated refactoring.
- Use the lockfile and real package scripts; do not invent commands or report checks that were not run.
- Add focused tests for behavior changes when included in the approved task scope.
- Check the production build and relevant behavior before declaring a code change complete.
- Review changed files for stale documentation, secrets, and accidental output.
- Keep publishing, merging, and deployment under user control.
