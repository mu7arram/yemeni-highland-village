# Asset pipeline

## Current status

There is no production asset pipeline or generation API configured. Under `D-009` (`docs/DECISIONS.md`), only manual candidate exploration through the Gemini app using text-only prompts with Nano Banana ([Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en)) is approved (see `D-009` for cost, credential, and revisit criteria).

## Isolation and credential rules

- Unreviewed candidates, review pages, and cleanup derivatives live only in ignored `art-workbench/` and must never be imported by `src/` or bundled into `dist/`.
- Image generation is kept separate from coding-model selection and browser runtime code; any future generation CLI/script runs outside the browser using ignored local credentials, never `VITE_*` variables.
- Approved runtime exports live in `public/assets/village/` as display-scaled RGBA WebP files (`256×256`–`1024×1024`), keeping untouched `2048×2048` master sources and cleaned intermediates separate in ignored `art-workbench/`.

## Early prompting and conservative intake-cleanup rule

Apply this workflow from initial generation through workbench review for all future art candidates:

1. **Specify technical constraints in the prompt before generation:** State intended output format, dimensions, object footprint (`2:1` isometric base), ground-contact anchor, generous margin, crisp outer contours, and tight tucked-only contact shadow behavior. Request a transparent background with alpha when the image tool supports it; if it only produces opaque images, specify a plain solid background as temporary and remove it conservatively in `art-workbench/`.
2. **Use the approved manual workflow:** Follow `D-009` (`docs/DECISIONS.md`).
3. **Preserve untouched originals and inspect alpha/edges at intake:** Keep untouched downloaded originals in ignored `art-workbench/`. Inspect alpha bounds and semi-transparent edge pixels for canvas-wide low-alpha veils, detached corner/far specks, bright exterior wisps, and white-matte-contaminated antialiasing.
4. **Apply conservative cleanup without broad color-keying:** Never run broad color-keys that strip similarly colored stone, wood, or earth tones. Preserve opaque object silhouettes/edges and meaningful ground-contact shadows, limiting alpha stripping to exterior haze/specks/wisps and RGB decontamination to the immediate contaminated AA rim.
5. **Compare original vs. cleaned derivative at game scale:** Review both side-by-side over the project's terrain colors and dark/checker backgrounds at gameplay scale, and record exact changes plus any remaining visible fringe in `docs/ASSET_GENERATION_PROMPTS.md`.

## Proposed flow

1. Define asset role, technical specification, regional research, and rights.
2. Draft a prompt (including technical output, footprint, background, and shadow constraints) and references for review in `docs/ASSET_GENERATION_PROMPTS.md`.
3. Keep untouched originals, conservative cleanup derivatives, and fit-review pages in ignored `art-workbench/`.
4. Verify game-scale fit, edge/shadow cleanup, cultural fit, style, silhouette, scale, and rights with the user.
5. Process only approved candidates into optimized runtime files.
6. Validate format, dimensions, transparency, file size, naming, and anchors.
7. Update `docs/ASSET_MANIFEST.md` and `docs/ASSET_CREDITS.md` before integrating into a scene.

Generation, batch processing, and promotion remain manual and user-approved until a later workflow is designed.
