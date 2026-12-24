# Game design

## Vision

Create a cozy isometric village-building and management game inspired by researched Yemeni highland landscapes, architecture, clothing, and village life. The village is fictional and should not be presented as an exact reconstruction of a real community.

## Current direction

- First setting: Yemen's western highlands.
- Camera: 2D isometric.
- Art: soft illustrated / hand-painted / storybook-inspired, not pixel art.
- First release target: browser, single-player, local-first.
- A playable growing-village loop is implemented (shared deterministic shortest-path route finding, `3` to `9` villagers via house-driven family arrivals, repeating water/stone/independent multi-field food jobs, `Highland House`, `Growing Field`, and `Rain Cistern` construction, daily food and water upkeep with tiredness on shortage, guided `First village chapter` (goals `1`–`7`) followed by `A growing village` (3 goals), versioned local IndexedDB saves v7 migrating v1–v6, and synthesized Web Audio sound). Planned features beyond the current implementation must not be described as implemented.

## Intended player experience

Players gradually develop a small settlement, assign useful work to villagers, gather resources, and build a welcoming village. The experience should feel calm, legible, and grounded in the setting rather than like a generic fantasy town.

## First playable milestone

1. A compact highland landscape with paths, terraces, trees, and a village area.
2. A small group of distinct villagers and a few culturally researched buildings.
3. Villager selection and a small set of gathering/building tasks.
4. Reachable work targets, visible resource changes, and building placement.
5. A versioned local save that can restore the same village.

All five items above now have an initial implementation in the browser app (see `docs/PROJECT_STATUS.md` and `docs/PLAYER_GUIDE.md` for verified behavior and remaining placeholder/art/system gaps). Detailed future task order remains subject to user selection.

## Out of scope for the first playable milestone

Accounts, multiplayer, backend services, cloud saves, advertising, in-app purchases, combat, and a complex quest system. In-game generative AI and Rust are deferred for later discussion.
