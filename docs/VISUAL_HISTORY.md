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

### 2026-12-23 — First reviewed village art set (Set 01)

- **Date:** `2026-12-23`
- **Milestone:** Candidate Set 01 approved and integrated for the first guided village chapter ([issue #40](https://github.com/mu7arram/yemeni-highland-village/issues/40), captured from the uncommitted local working tree on branch `codex/issue-39-guided-first-chapter`, prior to branching from `main` after review)
- **Commit / build:** `26e1d27` + uncommitted issue #40 working tree (`npm run build`, `vite preview` on `http://localhost:4175/`)
- **Capture viewport:** `1280×800` (1× DPR, `75%` default desktop zoom)
- **Visible state / change:** Renders the mipmap-smoothed (`LINEAR_MIPMAP_LINEAR`) Set 01 RGBA WebP sprites (`public/assets/village/*.webp`, including the power-of-two `512×512` `dwelling-construction.webp` asset) for villagers, highland dwellings, construction sites, and the cultivated plot alongside updated `Stone House` / `Growing Plot` labels, remaining geometric placeholders for terrain, retaining walls, well, granary, trees, and boulders, and the `First village chapter` panel.

![Yemeni Highland Village with mipmap-smoothed Set 01 art on commit 26e1d27 working tree](screenshots/2026-12-23-first-village-art-set-26e1d27-1280x800.png)

### 2026-12-24 — Growing village UI, controls, and 9-villager village (issue #47)

- **Date:** `2026-12-24`
- **Milestone:** Issue #47 (`feature/issue-47-growing-village`, on top of `958383e`) — deterministic route finding, families up to 9 villagers, Growing Field & Rain Cistern build menu, `"A growing village"` second chapter, keys `1`–`9`, compact villager list (`Villagers (N), M idle`), and save schema v7.
- **Commit / build:** `feature/issue-47-growing-village` (`npm run build`, `vite preview` on `http://127.0.0.1:4173/`)
- **Capture viewports:** `1280×800` (desktop review capture) and `320×667` (mobile browser QA screenshot).
- **Visible state / change (desktop `1280×800`):** The village with 9 villagers and three family houses after finishing `"A growing village"`, captured by the review at `1280×800`. The second field and rain cistern are built but hidden behind houses.

![Yemeni Highland Village with 9 villagers and three family houses after finishing A growing village at 1280x800](screenshots/2026-12-24-growing-village-1280x800.png)

- **Visible state / change (mobile `320×667`):** Shows the phone-width `Villagers (3), 0 idle` compact roster, open/occupied work-spot badges, per-worker progress bars, and `>= 44px` task buttons wrapping cleanly with zero horizontal scrolling.

![Yemeni Highland Village growing-village mobile villager list at 320x667](screenshots/2026-12-24-growing-village-320x667.png)

### 2026-12-24 — Hand-painted village surroundings (issue #48)

- **Date:** `2026-12-24`
- **Milestone:** Set 02 pictures for the ground, terrace walls, trees, boulders, grain store, well, and rain cistern ([issue #48](https://github.com/mu7arram/yemeni-highland-village/issues/48))
- **Commit / build:** `feature/issue-48-village-surroundings`, on top of `a122a3f` (`npm run build`, `vite preview`)
- **Capture viewport:** `1280×800` (1× DPR)
- **Visible state / change:** The whole map is hand-painted. A saved village with 5 villagers, a family house, and a second field at midday.

![Yemeni Highland Village with hand-painted ground, terrace walls, trees and landmarks at 1280x800](screenshots/2026-12-24-village-surroundings-1280x800.png)

### 2026-12-24 — Full-screen village (issue #51)

- **Date:** `2026-12-24`
- **Milestone:** The map fills the window with controls on top, and land surrounds the village ([issue #51](https://github.com/mu7arram/yemeni-highland-village/issues/51))
- **Commit / build:** `feature/issue-51-full-screen-view`, on top of `ba65be6` (`npm run build`, `vite preview`)
- **Capture viewports:** `1440×900` and `375×667` (1× DPR)
- **Visible state / change:** A saved village with 9 villagers. `Villager 1` is selected and walking to the well.

![Yemeni Highland Village filling a 1440x900 window with controls over the map](screenshots/2026-12-24-full-screen-1440x900.png)

![Yemeni Highland Village filling a 375x667 phone-size window](screenshots/2026-12-24-full-screen-375x667.png)
