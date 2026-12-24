# Yemeni Highland Village

## Project contract

Build a cozy, browser-first isometric village-management game inspired by researched Yemeni western-highland references. A playable first-village loop is implemented (three controllable villagers, repeating water/stone/food jobs, construction, daily food and water upkeep, guided onboarding chapter, local saves, and synthesized Web Audio sound); do not describe planned or unapproved features as implemented.

- Follow the roles, approval gates, and cycle handoff in `AGENTS.md` and `.agents/rules/00-project-cycle.md`.
- Include a task-matched model/mode recommendation in every Antigravity handoff. Default to Orchestrator (Gemini 4 Neon planner + Gemini 4 Hydrogen executor) for a normal feature cycle; use Neon for planning, exploration, or review, Hydrogen directly for small isolated implementation tasks, and reserve Carbon for unusually difficult architecture, simulation/pathfinding, debugging, or high-impact trade-offs. Keep image generation separate from coding-model selection; verify available model names and pairings in the IDE selector.
- Use TypeScript, React, Vite, and Phaser 4 for the web project, keeping simulation rules independent from React UI and Phaser display objects.
- For multi-file changes, outline a short plan first and keep each cycle to one player-facing outcome, built and checked part by part.
- Never create or promote production art without the user's visual/cultural approval and recorded provenance/license.
- Do not add accounts, backend services, multiplayer, cloud saves, or analytics without approval; treat in-game generative AI, Rust, and a separate asset repository as deferred decisions.

## Detailed rules, skills, and docs

Load only the applicable conditional rules in `.agents/rules/` and skills in `.agents/skills/` for the current task (see `.agents/rules/40-quality.md` for Definition of Done). Source-of-truth documents live in `docs/`:

- Product: `docs/GAME_DESIGN.md`, `docs/DECISIONS.md`
- Engineering: `docs/ARCHITECTURE.md`, `docs/SECURITY_MODEL.md`, `docs/PERFORMANCE_BUDGETS.md`, `docs/AUTOMATION.md`
- Art and interface: `docs/VISUAL_STYLE_GUIDE.md`, `docs/ASSET_DESIGN_SPEC.md`, `docs/ASSET_PIPELINE.md`, `docs/ASSET_CREDITS.md`, `docs/UI_UX_GUIDELINES.md`
- Project tracking: `docs/PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/DEVELOPMENT_LOG.md`, `docs/PLAYER_GUIDE.md`
