# Yemeni Highland Village

A browser-first village-building simulation inspired by the landscapes, architecture, and village life of Yemen's western highlands.

## Project status

The technical foundation is complete and first-playable milestone planning is next. No gameplay is available yet, and planned features must not be described as implemented.

## Technology stack

- TypeScript, React, Vite, and Phaser 4 (current starter shell)
- Local-first browser saves (planned, IndexedDB once the save model exists)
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
