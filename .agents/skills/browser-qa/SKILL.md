---
name: browser-qa
description: Performs focused browser checks of implemented screens, interactions, responsive behavior, and console errors. Don't use before a runnable app exists or as a substitute for a design review.
---

# Browser QA workflow

1. Read `docs/PLAYER_GUIDE.md`, `docs/UI_UX_GUIDELINES.md`, and the task's acceptance criteria.
2. Inspect the exact local (`vite dev` / `vite preview`) or preview URL requested; remember separate origins do not share local saves.
3. Exercise in-scope behavior across desktop and narrow mobile (`320px`) viewports using mouse, keyboard, and touch-sized checks where relevant.
4. Verify visible `:focus-visible` states, text scaling, safe-area/wrapping behavior, DOM canvas alternatives, console errors, and failed network requests.
5. Report exact viewports, commands, and observed results (including browser/device limits); never infer untested behavior or modify deployments during QA.
