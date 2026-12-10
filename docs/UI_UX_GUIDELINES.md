# UI and UX guidelines

- Keep the game approachable and calm; clearly distinguish information, actions, and status.
- Use semantic HTML landmarks and native controls for surrounding interface, with explicit accessible names.
- Support full keyboard navigation and clear `:focus-visible` indicators (at least `3:1` contrast against adjacent colors).
- Meet WCAG 2.2 AA contrast: at least `4.5:1` for normal text and `3:1` for large text and interactive UI components. Do not communicate state through color alone.
- Keep responsive layouts readable and free of clipping or horizontal overflow down to `320` CSS pixels and up to `200%` text scaling; allow the game canvas to preserve its projection.
- Size touch and pointer targets to at least `24x24` CSS pixels (WCAG 2.2 AA minimum) and aim for `44x44` CSS pixels with spacing for primary touch controls; respect mobile `env(safe-area-inset-*)` areas.
- Respect `prefers-reduced-motion` by toning down or disabling non-essential motion and transitions.
- Provide DOM text and control equivalents for important information rendered only on the Phaser canvas.
- The current shell is only a foundation preview. There are no player controls to document yet.
