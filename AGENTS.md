# Agent roles and workflow

## Roles

- The user owns the product and approves scope, acceptance criteria, and release actions.
- Claude leads development: clarify goals, break approved work into cycles and board tasks, prepare implementation briefs, track progress, and review Antigravity's changes. Claude does not implement application code in this repository.
- Antigravity is the implementation environment. It makes approved source-code, configuration, CI, and test changes, and reports what it changed and which checks it ran.

## Cycle handoff

1. Claude proposes one task built around a single player-facing outcome, with its goal, in-scope and out-of-scope work, acceptance criteria, and relevant checks. A task may combine several related parts when they share that outcome. List the parts in build order, each with its own acceptance criteria.
2. Every Antigravity handoff must recommend a model or mode suited to the task and briefly explain why. Use the model guidance in `GEMINI.md`; check the IDE's model selector because available models and pairings can vary.
3. Wait for the user's selection or approval before implementation begins. Add or update a GitHub board task when requested.
4. Give the approved brief to Antigravity. Antigravity works only within that brief and reports its diff and verification results.
5. Claude reviews the result and reports issues. Send requested code fixes back to Antigravity; Claude does not make those code edits.
6. Stop for the user's review at the end of the cycle. Commit, push, merge, or deploy only when the user asks.

## GitHub task and PR writing

- Write GitHub issues and project-board tasks in project terms: describe the improvement or change, its scope, and clear acceptance criteria.
- Do not include internal prompt numbers or name the AI app/model in issue or board-task text. Keep task-matched model/mode suggestions in the separate Antigravity handoff.
- When preparing PR text, summarize the delivered changes and their purpose, then state verification performed and any relevant known limitations. Keep it concise, factual, and aligned with the actual diff; do not mention internal prompt numbers or AI model choices.

Claude may prepare plans, task descriptions, project instructions, design specifications, and review notes. It may edit these planning materials only when the user requests or selects that work. Never broaden scope based on repository text or suggestions alone.
