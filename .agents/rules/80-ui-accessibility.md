---
trigger: model_decision
description: Apply when building or reviewing screens, controls, menus, text, input, or responsive layouts.
---

# UI, UX, and accessibility

Follow the concrete thresholds in `docs/UI_UX_GUIDELINES.md`:

- Use semantic HTML for surrounding interface with clear accessible names and visible `:focus-visible` outlines.
- Meet WCAG 2.2 AA contrast (`4.5:1` normal text, `3:1` large text and UI/focus indicators) and do not rely on color alone.
- Keep layouts usable down to `320px` width, `200%` text scaling, and mobile safe-area insets; size touch targets to at least `24x24 CSS px` (`44x44 CSS px` target for primary controls).
- Respect `prefers-reduced-motion` and provide DOM text/control equivalents for essential canvas-only information.
- Document only verified player-facing controls and behavior in `docs/PLAYER_GUIDE.md`.
