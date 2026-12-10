# Yemeni Highland Village

## Project contract

Build a cozy, browser-first isometric village-management game inspired by researched Yemeni western-highland references. The current phase is project foundation; do not describe planned gameplay as available.

- Follow the role split in `AGENTS.md`: Antigravity implements approved coding tasks; Codex leads planning and reviews changes without coding them.
- Do not start implementation until the user selects or approves the scoped task and acceptance criteria.
- Include a task-matched model/mode recommendation in every Antigravity handoff. Default to Orchestrator (Gemini 4 Neon planner + Gemini 4 Hydrogen executor) for a normal feature cycle; use Neon for planning, exploration, or review, Hydrogen directly for small isolated implementation tasks, and reserve Carbon for unusually difficult architecture, simulation/pathfinding, debugging, or high-impact trade-offs. Use a separate image-generation model for artwork. Verify model names and pairings in the IDE selector; availability can vary.

- Use TypeScript, React, Vite, and Phaser 4 for the web project.
- Keep simulation rules independent from React UI and Phaser display objects.
- Work only on tasks selected by the user. For multi-file changes, outline a short plan first.
- Keep each development cycle focused, review the full diff, and wait for the user's next task selection.
- Never create or promote production art without the user's visual approval and a recorded provenance/license.
- Do not add accounts, backend services, multiplayer, cloud saves, or analytics without approval.
- Treat in-game generative AI, Rust, and a separate asset repository as deferred decisions.

## Project instructions

Read only the applicable rules in `.agents/rules/` and skills in `.agents/skills/` for a task. Source-of-truth documents live in `docs/`:

- Product: `docs/GAME_DESIGN.md`, `docs/DECISIONS.md`
- Engineering: `docs/ARCHITECTURE.md`, `docs/SECURITY_MODEL.md`, `docs/PERFORMANCE_BUDGETS.md`
- Art and interface: `docs/ASSET_DESIGN_SPEC.md`, `docs/VISUAL_STYLE_GUIDE.md`, `docs/UI_UX_GUIDELINES.md`
- Project tracking: `docs/PROJECT_STATUS.md`, `docs/ROADMAP.md`, `docs/DEVELOPMENT_LOG.md`, `docs/PLAYER_GUIDE.md`

Before finishing a cycle, update documentation that changed and report actual verification results and known issues. Do not push, merge, deploy, generate paid assets, or expand scope without the user's instruction.
