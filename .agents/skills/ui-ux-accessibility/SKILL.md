---
name: ui-ux-accessibility
description: Designs or reviews responsive game interfaces, input patterns, keyboard access, touch controls, and accessibility. Don't use for game simulation rules or asset-generation prompts.
---

# UI and accessibility workflow

1. Read `docs/UI_UX_GUIDELINES.md` and `docs/DESIGN_SYSTEM.md` for current thresholds and tokens.
2. Audit or build surrounding UI with semantic HTML landmarks/controls, accessible names, and non-color state indicators.
3. Verify keyboard navigation, `:focus-visible` visibility, WCAG AA contrast, `320px` wrapping, `200%` text scaling, touch-target sizing, safe-area insets, and `prefers-reduced-motion`.
4. Confirm essential canvas-only information has a DOM text or control equivalent.
5. Follow up with `browser-qa` for implemented UI changes and update `docs/PLAYER_GUIDE.md` only for verified user-facing behavior.
