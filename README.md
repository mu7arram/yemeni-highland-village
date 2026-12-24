# Yemeni Highland Village

A browser-first village-building simulation inspired by the landscapes, architecture, and village life of Yemen's western highlands.

## Project status

The first playable village loop is implemented: an interactive `16×16` isometric highland village map with three controllable villagers, repeating water, stone, and food jobs (crops need water), `2×2` house construction, a 4-phase day cycle with daily food and water upkeep (shortages slow work until the next good dawn), synthesized Web Audio village sound, a guided 7-goal `First village chapter`, and versioned local IndexedDB saves. Planned or unapproved features are not described as implemented.

## Technology stack

- TypeScript, React, Vite, Phaser 4, and browser Web Audio API (synthesized village sounds)
- Local-first browser saves (versioned IndexedDB storage, separate from sound preferences)
- GitHub for source control; Vercel is planned for Vite (`dist/`) web previews and hosting
- Capacitor may be considered after the browser game is stable

## Local setup

Use Node.js 24 (see `.nvmrc`) and npm:

```sh
npm ci
npm run dev
```

Available project commands:

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

## Project documents

- [Game design](docs/GAME_DESIGN.md)
- [Decisions](docs/DECISIONS.md)
- [Player guide](docs/PLAYER_GUIDE.md)
- [Roadmap](docs/ROADMAP.md)
- [Project status](docs/PROJECT_STATUS.md)
- [Development log](docs/DEVELOPMENT_LOG.md)
- [Visual history](docs/VISUAL_HISTORY.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Visual style guide](docs/VISUAL_STYLE_GUIDE.md)
- [Asset design spec](docs/ASSET_DESIGN_SPEC.md)
- [Asset pipeline](docs/ASSET_PIPELINE.md)
- [Asset credits](docs/ASSET_CREDITS.md)
- [UI and UX guidelines](docs/UI_UX_GUIDELINES.md)
- [Performance budgets](docs/PERFORMANCE_BUDGETS.md)
- [Security model](docs/SECURITY_MODEL.md)
- [Automation plan](docs/AUTOMATION.md)
- [Contributing](CONTRIBUTING.md)
- [Security policy](SECURITY.md)

## Art and cultural references

The setting is fictional and informed by researched Yemeni highland references. Asset sources, permissions, and provenance must be recorded before assets are included in the game.

## Copyright and reuse

Project-owned source code and original artwork/audio are all rights reserved by `mu7arram`; no general permission to reuse, modify, distribute, or sell them is granted. See [LICENSE](LICENSE). Third-party software and assets keep their own licenses and terms; see [asset credits](docs/ASSET_CREDITS.md).
