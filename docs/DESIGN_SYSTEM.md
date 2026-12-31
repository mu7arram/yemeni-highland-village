# Design system

## Status

Implemented by **Issue #68 — Direction C: Village Management HUD** with semantic **Light** and **Dark** appearance modes (`System` default). Appearance is independent of the simulated morning, midday, evening, and night lighting cycle and stored separately from village saves.

## Appearance color tokens (`src/App.css`)

| Semantic token | Light (`[data-theme="light"]`) | Dark (`[data-theme="dark"]`) | Use |
|---|---|---|---|
| `--page-bg` | `#e5dcc8` | `#181e1a` | Viewport background behind canvas |
| `--surface-bg` | `rgb(250 245 236 / 86%)` | `rgb(26 32 28 / 86%)` | Floating perimeter pills, tiles, trays |
| `--surface-strong` | `rgb(251 247 239 / 95%)` | `rgb(24 30 26 / 95%)` | Open drawers, placement bar, Village View restore |
| `--surface-elevated` | `rgb(241 233 217 / 92%)` | `rgb(38 46 41 / 92%)` | Secondary buttons and drawer sections |
| `--surface-card` | `#fbf7ef` | `#222a25` | Inner cards, progress tracks, chips |
| `--surface-active` | `rgb(221 236 226 / 95%)` | `rgb(45 78 62 / 94%)` | Selected cards, open toggles, active chips |
| `--text-primary` | `#1f342a` | `#f3ede1` | Main headings, values, primary labels |
| `--text-secondary` | `#435449` | `#bdc7bd` | Supporting copy, supply day suffixes |
| `--accent-primary` | `#244638` | `#7ec7a5` | Primary buttons, active task/theme pills |
| `--text-on-accent` | `#faf6ee` | `#131a16` | Text and icons on `--accent-primary` |
| `--accent-clay` | `#8f522e` | `#e1a56e` | Highland clay accents, idle badges, costs |
| `--build-bg` | `#9f5f37 → #834925` | `#9a582c → #7c431e` | Primary bottom-right Build button gradient |
| `--warning-bg` / `--warning-text` | `rgb(250 236 214 / 95%)` / `#592e0a` | `rgb(58 39 20 / 95%)` / `#fde5c6` | Shortage pills and dawn warnings |
| `--error-bg` / `--error-text` | `#f6e7e3` / `#5c190f` | `#40211d` / `#fbd6cf` | Rejected placement and error feedback |
| `--focus-ring` | `#1f342a` | `#f3ede1` | `3px` `:focus-visible` indicator |

No continuous `backdrop-filter: blur()` is used on floating HUD surfaces.

## Typography, spacing, and icons

- **Typography:** System sans-serif stack (`Inter, ui-sans-serif, system-ui, ...`) for HUD utility text; restrained serif (`Georgia, "Iowan Old Style", "Palatino Linotype", serif`) for drawer titles. Numeric counters use `font-variant-numeric: tabular-nums`.
- **Spacing & targets:** Outer safe-area insets use `max(0.75rem, env(safe-area-inset-*))` on desktop (`0.5rem` mobile portrait, `0.35rem` `320px` / short landscape). Primary touch controls enforce `>= 44×44 CSS px`.
- **Icons (`src/ui/HudIcon.tsx`):** Original inline SVGs with zero emoji — including the highland tower house (Build), traditional clay water vessel (`waterVessel`), limestone blocks (`stoneBlocks`), grain sheaf (`grainSheaf`), parchment scroll (`scrollGoal`), villager portrait (`villagerPortrait`), time-of-day (`sun`, `eveningSun`, `moon`), and utility/theme controls.
