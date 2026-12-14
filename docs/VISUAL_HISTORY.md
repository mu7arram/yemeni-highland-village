# Visual history

A chronological visual record of notable playable milestones in **Yemeni Highland Village**. This document complements [the development log](DEVELOPMENT_LOG.md) and preserves it unchanged.

## When to add a screenshot

Add a new entry only for **notable visual milestones**, not for every routine task:

- **Qualifies:**
  - A baseline capture of the playable application.
  - Major new visible gameplay systems (such as new world elements, buildings, villager roles, or HUD panels).
  - Approved production art or visual-style transitions replacing geometric placeholders.
  - Significant layout, readability, or responsive UI redesigns.
- **Does not qualify:**
  - Routine bug fixes, refactors, pure simulation or test additions, CI/tooling updates, or documentation-only changes.
  - Unapproved experiments or concept studies (those stay in `art-workbench/`).

## Capture and safety rules

- **Genuine captures:** Screenshot the real application served from a clean production build (`npm run build` followed by `vite preview`), never mockups or edited composites.
- **Safe framing:** Capture only the application viewport so no unrelated desktop windows, OS chrome, browser bookmarks, local file paths, or personal information appear.
- **Traceability:** Save screenshots as PNGs in `docs/screenshots/` using the naming pattern `YYYY-MM-DD-<slug>-<short-sha>-<width>x<height>.png` and link them with relative paths from this document.

## Entry format

Copy this template for each qualifying milestone (newest entries can be added at the bottom in chronological order):

```markdown
### YYYY-MM-DD — <Milestone title>

- **Date:** `YYYY-MM-DD`
- **Milestone:** <Cycle / issue / milestone summary>
- **Commit / build:** `<short-sha>` (`npm run build`, `vite preview`)
- **Capture viewport:** `<width>×<height>` (<DPR>)
- **Visible state / change:** <1–2 sentences describing what is visibly rendered or changed.>

![<Descriptive alt text>](screenshots/YYYY-MM-DD-<slug>-<short-sha>-<width>x<height>.png)
```

## Milestones

### 2026-12-14 — Baseline: First playable task loop

- **Date:** `2026-12-14`
- **Milestone:** Cycle 1 baseline — interactive 16×16 isometric map, 3-villager water, stone, and food-growing loops, 2×2 construction, and local save/load (through Issue #34 / `origin/main`)
- **Commit / build:** `960a6db` (`npm run build`, `vite preview` on `http://localhost:4174/`)
- **Capture viewport:** `1280×800` (1× DPR)
- **Visible state / change:** Renders the `Cycle 1 · Food-growing loop` header, hero title, resource counters (`Water: 0`, `Stone: 0`, `Food: 0`), `16×16 isometric map` badge, and the isometric stage with geometric placeholders (terrace walls, footpaths, central well, upper stone boulder, placeholder houses, lower-left food plot, and three walking villagers).

![Yemeni Highland Village baseline at commit 960a6db](screenshots/2026-12-14-baseline-960a6db-1280x800.png)
