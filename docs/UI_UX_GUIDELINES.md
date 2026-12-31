# UI and UX guidelines

- Keep the game approachable and calm; clearly distinguish information, actions, and status using the Direction C perimeter HUD (top-left single interactive Day button and supplies, left-edge `Goals` with collapsible active onboarding objective and `Villagers`, top-right `Menu`, right-edge view/zoom rails, bottom-right `Build`, and bottom-center contextual trays).
- Use semantic HTML landmarks and native controls for surrounding interface, with explicit accessible names (`aria-label`, `aria-expanded`, `aria-controls`, `aria-pressed`, and `role="radiogroup"` for Appearance).
- Support full keyboard navigation (`Tab` / `Shift+Tab`, arrow keys in the Appearance radio group, `Enter`/`Space`, and `Escape` closing panels with focus restored to the opener) and clear `:focus-visible` indicators (at least `3:1` contrast against adjacent colors).
- Meet WCAG 2.2 AA contrast in both Light and Dark themes: at least `4.5:1` for normal text and `3:1` for large text and interactive UI components. Do not communicate state through color alone (pair active/selected/warning states with checkmarks, borders, badges, or alert icons).
- Keep the interface appearance (`System` default, `Light`, `Dark`) independent of the simulated morning/midday/evening/night lighting cycle and persisted separately from village saves. Never apply darkening filters to the Phaser village canvas.
- Keep responsive layouts readable and free of clipping or horizontal overflow down to `320` CSS pixels and up to `200%` text scaling (using `@container hud-viewport` queries); allow the game canvas to preserve its projection.
- Size touch and pointer targets to at least `44×44` CSS pixels for primary controls (exceeding the WCAG 2.2 AA `24×24` minimum); respect mobile `env(safe-area-inset-*)` areas and browser chrome.
- Respect `prefers-reduced-motion` by disabling non-essential transitions and fade-in animations.
- Provide DOM text and control equivalents for important information rendered only on the Phaser canvas.
- Document verified player-facing controls and layout behavior in `docs/PLAYER_GUIDE.md`.
