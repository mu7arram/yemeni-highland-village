# Architecture

## Planned boundaries

- React provides the surrounding management interface.
- Phaser 4 renders the game world and handles in-world input.
- TypeScript is used across the browser application.
- Vite serves development and produces the web build.
- Future simulation state should remain independent of React and Phaser display objects.
- IndexedDB is the planned browser save store after a real save model exists.

## Current foundation

The current app shell mounts React from `src/main.tsx`. `src/App.tsx` owns the page shell and creates/destroys the Phaser game through `src/game/createGame.ts`. `BootScene` is a non-interactive technical preview only. No simulation model, map, assets, or persistence layer exists yet.

The initial locked dependency set uses Phaser 4.2.1, React 19.3.1, and Vite 8.4.1. These are the Cycle 0 starting versions, not a promise to automatically update dependencies.

## Dependency direction

`React UI -> typed application boundary -> simulation model`

`Phaser scene -> renderable view of simulation state`

Keep simulation rules and save data independent from either display layer. Introduce shared services only when a selected feature needs them.

## Data and persistence

The game will be local-first. Save data should use a versioned schema and migrations when implemented. The full world state should not be stored in `localStorage`. No save code is present yet.

## Deployment

Vercel is planned (not connected yet) for static web hosting and pull-request previews:

- **Build settings:** Vite framework preset, Node.js `24` (matching `.nvmrc`), locked install (`npm ci`), build command `npm run build`, static output directory `dist`.
- **PR workflow:** Short-lived feature-branch PRs may generate Vercel Preview URLs for visual and browser QA; production deploys only from `main` after review and passing GitHub Actions checks.
- **Storage and secrets:** The app is a static browser bundle with no server functions yet. Any `VITE_*` variable is public to users, and each preview URL has a separate browser origin from production so local IndexedDB saves do not carry across origins.

Native packaging with Capacitor is a later decision after the web version is stable.
