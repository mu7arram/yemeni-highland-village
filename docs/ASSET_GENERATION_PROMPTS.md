# Asset generation prompts

Approved candidate provider: Nano Banana through the Gemini app (`D-009`, `docs/DECISIONS.md`). Manual concept candidates are stored only in ignored `art-workbench/`. This approval does not authorize production art or API integration. See [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en), [Google Terms of Service](https://policies.google.com/terms?hl=en-US) (Google not claiming ownership does not establish exclusivity or settle commercial-distribution rights), and the [Gemini Apps Privacy Hub](https://support.google.com/gemini/answer/13594961?hl=en).

Use this record for each approved concept request:

| Field | Details |
|---|---|
| Asset and gameplay role | |
| Regional references and usage rights | |
| Model/version and date | |
| Prompt and constraints | |
| Camera, scale, anchor, dimensions, format | |
| Candidate location | `art-workbench/` |
| Human review and decision | |

Do not expose API keys to browser code or commit them. Ask before paid generation or batches.

## Prompting and intake guidelines (learned from Studies 01–04)

- **Describe positively:** State what *should* appear rather than listing forbidden motifs (`qamariya`, `Sana'a`, `palace`, `labels`, `multiple buildings`), which image models often latch onto and draw anyway.
- **Specify technical output constraints before generation:** State the intended output format, dimensions, object footprint (`2:1` isometric base), ground-contact anchor, generous margin, crisp outer contours, and tight tucked-only contact shadow behavior in the prompt before generating. Request a transparent background with alpha when the image tool supports it; if it only produces opaque images, specify a plain solid background as temporary and remove it conservatively in `art-workbench/`.
- **Isolate the subject:** Ask for a **square `1:1`** composition on a blank background with generous margin, and avoid layout triggers like `"concept-art study"` or `"visual direction sheet"`. Start a fresh chat if a thread produces an unwanted layout or earlier objects begin bleeding into new ones.
- **Paste only the prompt:** Copy only the paste-ready prompt block into Gemini—never the surrounding Markdown metadata table or review checklist.
- **Download full-size and use the approved workflow:** Save outputs using Gemini's **Download** button into `art-workbench/` rather than copying or screenshotting. Follow the manual Gemini app workflow under `D-009` (`docs/DECISIONS.md`).
- **Use text-only prompting:** Do not upload or attach existing study images as references or use image-editing workflows. Never upload third-party images without clear upload rights (`D-009`).
- **Preserve originals and inspect alpha/edges at intake:** Keep the untouched downloaded original in ignored `art-workbench/`. Inspect alpha bounds and edge pixels for canvas-wide low-alpha veils, corner/far specks, exterior bright wisps, and white-matte-contaminated antialiasing before scene-fit evaluation.
- **Clean conservatively and compare at game scale:** Avoid broad color-keying that can erode similarly colored stone or wood; preserve opaque object silhouettes/edges and meaningful ground-contact shadows. Compare original and cleaned derivative side-by-side over the project terrain colors and dark/checker backgrounds at game scale, recording exact changes and any remaining visible fringe.
- **Keep all unapproved work in ignored `art-workbench/`:** Never import candidates, review pages, or cleanup derivatives into `src/`, `public/`, or any runtime bundle.

## Candidate study 01 — Highland dwelling (visual direction benchmark)

| Field | Details |
|---|---|
| Asset and gameplay role | Small rural dwelling used as a visual direction study for the village. Not a production asset. |
| Regional references and usage rights | The scholarly source *Traditional Dwellings* includes a plan described as a characteristic rural house in Haraz, western highlands: [source PDF](https://citeseerx.ist.psu.edu/document?doi=96d539c136a7c4a8473953d0364cdec7ab137bfe&repid=rep1&type=pdf). UNESCO describes Yemen's agricultural terraces as a defining feature across the mountain range: [UNESCO reference](https://whc.unesco.org/en/tentativelists/6875/). Use these as text-only research pointers. Do not upload or reproduce their photographs, diagrams, or drawings; image reuse rights have not been established. |
| Model/version and date | Nano Banana 3 through the Gemini app (`2026-12-11`). |
| Prompt and constraints | Attempt 01 used the original prompt with a long negative list; Attempt 02 switched to the positive-only `1:1` isolated prompt below. |
| Camera, scale, anchor, dimensions, format | 2:1 isometric view; one modest rural dwelling centered on a blank solid background; ground-contact anchor at the center of the footprint. Attempt 02 output: `2048×2048` JPEG (`392 KB`). |
| Candidate location | `art-workbench/study-01-highland-dwelling/` (ignored). |
| Human review and decision | **Approved as visual-direction benchmark (`2026-12-11`):** User confirmed satisfaction with `attempt-02-isolated.jpeg` for style, warmth, silhouette, and rural restraint. Concept-only—not approved as a runtime production asset (future production sprite needs strict `2:1` alignment, flush ground contact without a baked-in courtyard plinth, and transparent PNG/WebP export). |

### Candidate log

| Attempt | File (in `art-workbench/`) | Model & date | Summary & technical notes | Decision |
|---|---|---|---|---|
| 01 | `study-01-highland-dwelling/attempt-01-sheet.jpg` (`828 KB`) | Nano Banana 3, `2026-12-11` | Initial prompt triggered a 16:9 multi-panel design sheet with Sana'ani tower house, `QAMARIYA` callout, date palms, mixed camera angles, and garbled labels. Rendering style and palette were strong. | Rejected as sprite; kept only as early style-tone note. |
| 02 | `study-01-highland-dwelling/attempt-02-isolated.jpeg` (`2048×2048`, `392 KB`) | Nano Banana 3, `2026-12-11` | Positive-only `1:1` prompt produced one clean, isolated rural stone house on a small terraced stone plinth with warm hand-painted storybook linework and zero text or unintended regional motifs. Measured base diamond ratio `dx/dy ≈ 1.78` (left) / `1.85` (right) vs strict `2:1` (`2.000`). | **Approved as visual-direction benchmark** (concept-only; not production art). |

### Paste-ready prompt (revised positive-only prompt used for Attempt 02)

Generate a single square 1:1 isometric 2D game sprite of one modest, compact two-story rural stone house inspired by Yemen's western mountain highlands, isolated in the center of a completely blank solid cream background with generous empty margin on all four sides.

Show rough-hewn warm earth-toned mountain stone walls, plain weathered timber lintels, small simple rectangular wooden-shuttered windows, a plain wooden door, and a flat earthen roof with a low plain stone parapet. Rest the house cleanly on a small diamond-shaped base of dry-stone terrace wall and packed earth.

Use a strict 2:1 isometric game-asset camera angle (orthographic feel, no perspective horizon), soft hand-painted storybook illustration with delicate warm ink outlines, muted sandstone and earth tones, calm warm daylight from the upper left, and a soft ground shadow only directly under the base.

Show only this one isolated building on a completely empty solid background—no surrounding scenery, no extra props, no borders, and no writing.

### Review checklist

- Does the concept read as a modest rural western-highland dwelling rather than an urban landmark or palace?
- Are any architectural details unsupported by the cited research? Flag them for Mu7arram's review rather than treating them as authentic.
- Does it avoid visually importing Sana'ani, Hadhrami, Tihami, or generic fantasy motifs?
- Is its footprint, ground contact, 2:1 view, and silhouette useful at the game's `128×64` logical ground-tile scale?
- Record the exact prompt, model/version, date, output filenames, and rights/review status before retaining candidates.

## Candidate study 02 — Flush-ground highland dwelling (`2×2` placeable sprite study)

| Field | Details |
|---|---|
| Asset and gameplay role | Modest rural stone dwelling (`stone-house`, `2×2` tile footprint in `src/world/sampleMap.ts`) without a baked-in courtyard wall or terrace plinth, to test how a standalone building sits flush on separate isometric terrain tiles and whether Nano Banana 3 holds style consistency across generations. Concept study only; not a production asset. |
| Regional references and usage rights | Same text-only western-highland Haraz and UNESCO terrace references as Study 01 (do not upload third-party images). Run text-only with no reference image attached. |
| Model/version and date | Nano Banana 3 through the Gemini app (`2026-12-11`), text-only. |
| Prompt and constraints | Positive-only `1:1` isolated prompt below; removes the stone courtyard base so the building footprint meets flat ground directly. |
| Camera, scale, anchor, dimensions, format | 2:1 isometric view; single `2×2` tile-footprint rural stone dwelling sitting flush on flat ground with no courtyard wall or terrace slab; ground-contact anchor at bottom diamond center; output `2048×2048` JPEG (`535 KB`) on blank solid cream background. |
| Candidate location | `art-workbench/study-02-flush-dwelling/` (ignored). |
| Human review and decision | **Approved as flush-ground building concept benchmark (`2026-12-11`):** User confirmed satisfaction with `attempt-01-flush.jpeg`. Strong style match to Study 01 even text-only, clean flush ground contact, and grounded stonework. Concept-only—not a production asset (future production pass will true up minor yaw asymmetry and export transparent PNG/WebP). |

### Candidate log

| Attempt | File (in `art-workbench/`) | Model & date | Summary & technical notes | Decision |
|---|---|---|---|---|
| 01 | `study-02-flush-dwelling/attempt-01-flush.jpeg` (`2048×2048`, `535 KB`) | Nano Banana 3, `2026-12-11` (text-only) | Clean standalone two-story stone house sitting flush on blank cream background with snug front-right entry steps, heavier foundation stones, weathered timber beams/lintels, and open/closed shutters. Matches Study 01 ink weight, palette, and upper-left daylight without attaching an image. Measured bottom wall edges `dx/dy ≈ 2.13` (left) / `1.79` (right) (avg `~1.96` vs strict `2.000`). Includes a small upper-left corbelled stone projection (flagged to verify/decide during production). | **Approved as flush-ground building concept benchmark** (concept-only; not production art). |

### Paste-ready prompt (used for Attempt 01)

Generate a single square 1:1 isometric 2D game sprite of one modest, compact two-story rural stone house inspired by Yemen's western mountain highlands, isolated in the center of a completely blank solid cream background with generous empty margin on all four sides.

Show rough-hewn warm earth-toned mountain stone walls, plain weathered timber lintels, small simple rectangular wooden-shuttered windows, a plain wooden door with two small stone entry steps snug against the threshold, and a flat earthen roof with a low plain stone parapet. The bare stone walls of the house meet the empty cream background directly along a clean, crisp bottom diamond edge, with only a short soft contact shadow tucked immediately underneath the walls.

Use a strict 2:1 isometric game-asset camera angle (orthographic feel, no perspective horizon), soft hand-painted storybook illustration with delicate warm ink outlines, muted sandstone and earth tones, calm warm daylight from the upper left.

Show strictly this single standalone stone building floating cleanly on a blank solid cream background—nothing around its base, no surrounding scenery, no borders, and no writing.

### Review checklist

- Does the rendering style (ink line weight, stone shading, palette, daylight angle) match `study-01-highland-dwelling/attempt-02-isolated.jpeg`?
- Do the walls terminate cleanly along a flush ground-contact base without an extra courtyard plinth or floating slab?
- How close is the base angle to `2:1` (`dx/dy = 2.000`) for placement onto the `128×64` isometric grid?
- Does the building still read clearly and warmly at gameplay scale (`~128–256px` wide) without losing its silhouette?
- Record output filename, date, model/version, and review verdict before retaining.

## Candidate study 03 — Highland terraced farmland tile (`terrace-soil` / `terrace-wall` style-anchor test)

| Field | Details |
|---|---|
| Asset and gameplay role | Single `2:1` isometric terraced farmland plot (`terrace-soil` with dry-stone `terrace-wall` front retaining edge in `src/world/sampleMap.ts`) to test cross-category style consistency (organic soil + muted highland greens + dry-stone wall) against the approved house style. Concept study only; not a production asset. |
| Regional references and usage rights | UNESCO describes Yemen's mountain agricultural terraces and stone retaining walls as a defining highland landscape feature: [UNESCO reference](https://whc.unesco.org/en/tentativelists/6875/) (text-only research pointer; do not upload third-party images). Generated in the same Gemini chat session as Study 02 without uploading an image file; future studies should use text-only prompting. |
| Model/version and date | Nano Banana 3 through the Gemini app (`2026-12-11`), same chat as Study 02. |
| Prompt and constraints | Positive-only `1:1` isolated prompt below, referencing the Study 02 house strictly for visual style. |
| Camera, scale, anchor, dimensions, format | 2:1 isometric diamond tile (`128×64` logical proportion); shallow dry-stone retaining edge on the two front diamond faces, warm tilled highland earth and neat rows of modest green highland crops on top; output `2048×2048` JPEG (`395 KB`) on blank solid cream background. |
| Candidate location | `art-workbench/study-03-terrace-farm/` (ignored). |
| Human review and decision | **Approved as terrain/farmland concept benchmark (`2026-12-11`):** User confirmed satisfaction with `attempt-01-anchored.jpeg`. Validated cross-category style consistency (stonework, muted highland greens, tilled soil, ink linework, daylight) with zero building bleed-through. Concept-only—not a production asset. **Concept art exploration paused here** with visual direction strongly validated across Studies 01–03. |

### Candidate log

| Attempt | File (in `art-workbench/`) | Model & date | Summary & technical notes | Decision |
|---|---|---|---|---|
| 01 | `study-03-terrace-farm/attempt-01-anchored.jpeg` (`2048×2048`, `395 KB`) | Nano Banana 3, `2026-12-11` (same clean chat as Study 02) | Clean isolated terraced farmland diamond with warm tilled furrows, muted green sprout rows, and dry-laid mountain-stone front retaining walls matching Study 02's ink weight, palette, and upper-left daylight. Zero house bleed-through. Measured bottom retaining-wall edges `dx/dy ≈ 1.80` (left) / `1.85` (right) (clean symmetry, slightly steeper than strict `2:1` = `2.000`). Gemini's faint bottom-right corner watermark sits outside the asset crop (`x=279..1772, y=701..1607`). Note for future modular tiling: works as a standalone plot or outer terrace-edge tile; interior multi-tile fields will omit front retaining walls. | **Approved as terrain/farmland concept benchmark** (concept-only; not production art). |

### Historical prompt record (used in Study 02 chat; for future studies use text-only prompting without referencing an attached image)

Using the attached image ONLY as a visual style reference for ink line weight, hand-painted storybook watercolor texture, muted warm earth-and-stone palette, and upper-left daylight, generate a completely different game asset: a single square 1:1 isometric 2D game tile of a modest rural Yemeni western-highland terraced farmland plot, isolated in the center of a completely blank solid cream background with generous empty margin on all four sides.

Draw ONLY one clean diamond-shaped agricultural terrace patch: a flat top surface of warm tilled brown highland soil with three neat, gently varied rows of low leafy green mountain grain and herb sprouts, supported along the two front diamond edges by a low, sturdy, dry-laid rough mountain-stone retaining wall. Keep the top diamond flat and readable like a modular game terrain tile, with a crisp bottom edge and a soft short ground shadow tucked directly underneath.

Use a strict 2:1 isometric game-asset camera angle (orthographic feel, wide diamond twice as wide as it is tall, no perspective horizon), matching the exact warm ink outlines, muted earthy greens, sandstone stonework, and calm daylight of the attached style reference.

Show strictly this single standalone terraced farmland tile on a completely blank solid cream background—only soil, sprouts, and low retaining stone, with nothing else on top or around it, no borders, and no writing.

### Review checklist

- Does the tile match the exact ink line weight, palette warmth, and lighting direction of `study-02-flush-dwelling/attempt-01-flush.jpeg`?
- Did any unwanted building shapes or extra props bleed into the terrain tile?
- Are the crop greens calm and muted (blending naturally with the sandstone/ochre palette) rather than neon/tropical?
- How close is the diamond tile proportion to strict `2:1` (`dx/dy = 2.000`)?
- Record output filename, date, model/version, and review verdict before retaining.

## Candidate study 04 — Shared village water source

| Field | Details |
|---|---|
| Asset and gameplay role | Landmark and work target for the villager water-gathering loop (`village-well`, `1×1` footprint at `(6, 6)` in `src/world/sampleMap.ts` with adjacent work cells `(6, 7)` and `(7, 6)`). Tested communal cistern/reservoir and shallow-well interpretations as separate concept alternatives while gameplay keeps geometric placeholders. |
| Regional references and usage rights | A Yemen highlands watershed study reports communal water-harvesting reservoirs and springs, and occasionally shallow wells, serving household needs: [CGIAR research record](https://repo.mel.cgiar.org/items/018ecad0-2583-4094-9ad2-4eef38903788). A Sana'a University-hosted manual documents mountain rainwater harvesting, cistern types, and village water sources: [manual PDF](https://su.edu.ye/wp-content/uploads/sites/42/2024/03/manual-for-rooftop.pdf). UNESCO describes seasonal rainwater retention and agricultural terraces across Yemen's mountain landscapes: [UNESCO reference](https://whc.unesco.org/en/tentativelists/6875/). Use these as text-only research pointers. Do not upload, trace, or reproduce source photographs or diagrams; image reuse rights are not established. |
| Model/version and date | User-reported provenance: Nano Banana 3 through the Gemini app (not independently verified metadata); generation date **unknown** (not recorded and not inferred from review dates). |
| Prompt and constraints | Positive-only text prompts comparing communal cistern and shallow well as separate candidates; next pass tightened each prop to fit a `1×1` footprint without a baked-in terrace apron and requested transparent `2048×2048` PNG output. |
| Camera, scale, anchor, dimensions, format | Square `1:1` (`2048×2048`) isolated object targeting a strict `2:1` isometric (`128×64` tile) footprint with a ground-contact anchor; measured next-pass RGBA base slopes were slightly steeper (`dy/dx ≈ 0.548` cistern; `≈ 0.542` shallow well vs. strict `0.500`). |
| Candidate location | `art-workbench/study-04-water-source/` (ignored), including `next-pass/` and `next-pass/cleanup-01/`. |
| Human review and decision | **Selected, cleaned concept only (`2026-12-12`):** Mu7arram selected the shallow-well direction and confirmed the conservative cleanup review copy (`next-pass/cleanup-01/shallow-well-cleanup-01.png`) looks clean enough as a concept study. **Not approved or promoted as a runtime asset;** cultural verification, provider/distribution rights, and production technical export requirements remain unresolved. |

### Prompt variant A — Communal rainwater cistern

Generate a single square `1:1` isometric 2D game sprite of a modest communal rainwater cistern serving a fictional rural village in Yemen's western highlands. Base the concept on documented Yemeni mountain rainwater harvesting and communal reservoirs. Show one practical stone-lined storage opening integrated into a small patch of agricultural terrace, with restrained rough-stone masonry, a simple water-drawing cue, and a clear standing/work area. Keep the structure compact and ordinary. Treat details beyond the written research as fictional choices for review. Use a strict `2:1` isometric game-asset camera, soft hand-painted storybook illustration with delicate warm ink outlines, muted sandstone and earth tones, and calm warm daylight from the upper left. Center the asset on a completely blank solid cream background with generous empty margin and a soft contact shadow directly under the footprint. Match the approved house study's warm linework and palette using text description only; do not attach or edit a reference image. Show one asset only, with no surrounding scenery or writing.

### Prompt variant B — Shallow well

Generate a single square `1:1` isometric 2D game sprite of a modest communal shallow well in a fictional rural mountain watershed in Yemen's western highlands. Regional research reports that shallow wells occur occasionally in or near main wadis, alongside communal water-harvesting reservoirs and springs, so present this as one plausible local source rather than a universal form. Show one simple stone-edged opening integrated into a small patch of agricultural terrace near a dry seasonal channel, with a clear standing/work area and a restrained hand-drawn water cue. Keep construction details beyond the written research simple and visibly fictional for review. Use a strict `2:1` isometric game-asset camera, soft hand-painted storybook illustration with delicate warm ink outlines, muted sandstone and earth tones, and calm warm daylight from the upper left. Center the asset on a completely blank solid cream background with generous empty margin and a soft contact shadow directly under the footprint. Match the approved house study's warm linework and palette using text description only; do not attach or edit a reference image. Show one asset only, with no surrounding scenery or writing.

### Review checklist

- Which interpretation is better supported for this fictional village: communal cistern/reservoir, shallow well, or another source needing research?
- Are unverified construction details clearly treated as fictional choices for Mu7arram to review?
- Does the concept avoid importing regional styles or decorative motifs from elsewhere in Yemen?
- Can the object and its approach/work area read beside the villager at gameplay scale without blocking the path or obscuring the work point?
- Record exact prompt, model/version, generation date (keeping unknown dates unknown), output filenames, provider terms, and review status; keep candidates outside runtime folders.

### Candidate log (initial study)

| Attempt | File (in `art-workbench/`) | Model and date | Visual notes | Decision |
|---|---|---|---|---|
| 01 | `study-04-water-source/candidate-01-communal-cistern.jpeg` (`2048×2048` JPEG) | Nano Banana 3 (user-reported, unverified); generation date unknown | Open rectangular stone-lined basin with water, bucket/winch, and a broad stone working apron. Reads clearly as a communal cistern, but the built-in apron makes the prop much larger than the current `1×1` gameplay footprint. | **Approved by Mu7arram for continued concept exploration alongside candidate 02.** Concept only; no production approval. |
| 02 | `study-04-water-source/candidate-02-shallow-well.jpeg` (`2048×2048` JPEG) | Nano Banana 3 (user-reported, unverified); generation date unknown | Round stone well with a timber windlass and bucket, set into a broad terraced ground patch. Reads immediately as a conventional well, but the windlass and surrounding ground are unverified details and the built-in ground patch exceeds the current `1×1` footprint. | **Approved by Mu7arram for continued concept exploration alongside candidate 01.** Concept only; no production approval. |

Both initial candidates used the warm, hand-painted storybook direction and were approved for parallel footprint-fit exploration. Because `village-well` occupies a `1×1` movement-blocking footprint (`src/world/sampleMap.ts`), the next pass narrowed each prop to a single-tile ground-contact base with no baked-in terrace apron. Unknown generation dates remain marked unknown rather than inferred from review dates.

### Next-pass prompts — footprint fit

Use these prompts with the manual text-only workflow under `D-009` (one candidate per fresh conversation). Record the actual model/version and date manually beside each downloaded original; preserve the file extension Gemini downloads without renaming a JPEG to PNG. Request `2048×2048` PNG output with alpha transparency on a `1:1` square canvas ([Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en)), and verify dimensions, format, and alpha bounds before retaining.

#### Communal cistern — compact `1×1` prop

Generate one isolated isometric 2D game sprite of a compact communal rainwater cistern for a fictional rural village inspired by Yemen's western highlands. The delivered image must be a `2048×2048` PNG with a truly transparent background and alpha transparency outside the sprite. Show a small, practical stone-lined water opening with still water visible and a modest raised stone rim, designed to fit entirely within one ground tile. The sprite's ground-contact footprint must be a strict `2:1` isometric diamond, with its front edge clearly visible and touching the ground directly. Keep the cistern itself as the only object; no surrounding terrace apron, terrain slab, path, or additional props. Use the approved visual direction: soft hand-painted storybook illustration, delicate warm ink outlines, muted sandstone and earth tones, and calm daylight from the upper left. Center the sprite within the transparent square canvas with generous transparent margin and a short contact shadow directly beneath the footprint. Treat this as a fictional design informed by documented Yemeni communal water storage, not a reconstruction of one specific site.

#### Shallow well — compact `1×1` prop

Generate one isolated isometric 2D game sprite of a compact shallow stone well for a fictional rural mountain village inspired by Yemen's western highlands. The delivered image must be a `2048×2048` PNG with a truly transparent background and alpha transparency outside the sprite. Show a modest round stone-lined opening and a simple timber water-drawing beam with rope and bucket, designed to fit entirely within one ground tile. The sprite's ground-contact footprint must be a strict `2:1` isometric diamond, with its front edge clearly visible and the structure touching the ground directly. Keep the well itself as the only object; no surrounding terrace apron, terrain slab, path, or additional props. Use the approved visual direction: soft hand-painted storybook illustration, delicate warm ink outlines, muted sandstone and earth tones, and calm daylight from the upper left. Center the sprite within the transparent square canvas with generous transparent margin and a short contact shadow directly beneath the footprint. Treat the shallow-well form and drawing mechanism as fictional choices pending regional review, not as a claim about a specific western-highland village.

### Next-pass candidate log and transparency check

| Candidate | File (in `art-workbench/`) | Model and date | Visual and technical assessment | Decision |
|---|---|---|---|---|
| Compact cistern 01 (JPEG pass) | `study-04-water-source/next-pass/cistern-footprint-01.jpeg` (`2048×2048` JPEG) | Nano Banana 3 (user-reported, unverified); generation date unknown | Compact raised stone cistern with visible water, no broad apron, and clear isometric base. Cream background baked in; no alpha transparency. | Superseded by PNG pass; concept only. |
| Compact shallow well 01 (JPEG pass) | `study-04-water-source/next-pass/shallow-well-footprint-01.jpeg` (`2048×2048` JPEG) | Nano Banana 3 (user-reported, unverified); generation date unknown | Compact stone well with timber rope-and-bucket mechanism and no broad apron. Cream background baked in; no alpha transparency. | Superseded by PNG pass; concept only. |
| Cistern (PNG pass) | `study-04-water-source/next-pass/cistern-footprint-01.png` (`2048×2048` RGBA, `8,013,744` bytes) | Nano Banana 3 (user-reported, unverified); generation date unknown | Compact cistern silhouette in warm masonry and muted blue-green water; actual RGBA alpha confirmed, with a wide baked south-east drop shadow (`~11.9%` semi-transparent canvas pixels) and faint outer-border haze (`alpha ≤ 16`). | Evaluated in scene-fit review; not selected. Concept only. |
| Shallow well (PNG pass) | `study-04-water-source/next-pass/shallow-well-footprint-01.png` (`2048×2048` RGBA, `6,839,914` bytes) | Nano Banana 3 (user-reported, unverified); generation date unknown | Compact stone plinth, circular collar, timber post-and-crossbar frame, coiled rope, wooden bucket, and recessed water; actual RGBA alpha confirmed with tight silhouette (`~2.3%` semi-transparent pixels) plus faint canvas-wide alpha veil, corner/far specks, bright wisps, and white-matte AA rim contamination. | **Selected by Mu7arram as concept direction**; cleaned review copy verified in `cleanup-01`. Concept only; untouched source preserved. |

### Scene-fit review (`fit-preview.html`)

Both next-pass PNGs were evaluated side-by-side in ignored `art-workbench/study-04-water-source/fit-preview.html` registered to the `(6, 6)` `128×64` 2:1 isometric tile diamond, `0.84×` prop footprint guide, `44×24` placeholder well rim, and the primary south-west villager work cell `(6, 7)` over all five project terrain colors from `src/game/isometricMapScene.ts` plus inspection backgrounds; clearance for the second concurrent south-east work cell `(7, 6)` (`DEFAULT_WELL_WORK_CELLS` in `src/sim/waterGathering.ts`) was checked against each sprite's measured symmetric base and shadow bounds:

- **Backgrounds checked:** Clearing (`#e3d9c0`), Highland earth (`#d8ccb0`), Terrace soil (`#c8bd98`), Path (`#c9c0ac`), Terrace wall (`#b7aa8f`), Dark matte (`#2b2722`), and Alpha checkerboard.
- **Measured base slopes:** Cistern `dy/dx ≈ 0.548` (`~28.7°`), shallow well `dy/dx ≈ 0.542` (`~28.5°`), compared with strict `2:1` isometric `0.500` (`26.57°`). Both bases dip slightly steeper than strict `2:1` at larger scales (`112 px`), which future production alignment would need to reconcile if pixel-exact tile borders are required.
- **Work-cell clearance and silhouette comparison (`(6, 7)` and `(7, 6)`):** At the reviewed gameplay scale (up to about `96–104 px` masonry base width inside the `128 px` tile), both candidates' masonry footprints clear the south-west `(6, 7)` tile (`Δx = -64, Δy = +32`) and its rendered villager marker in `fit-preview.html`, as well as the south-east `(7, 6)` tile (`Δx = +64, Δy = +32`) based on measured symmetric base bounds. However, the cistern carries a wider baked south-east drop shadow (`~11.9%` semi-transparent canvas pixels, extending past the east tile edge into `(7, 6)`) plus lower sunlit-stone contrast against Clearing `#e3d9c0`, whereas the shallow well has a tighter silhouette (`~2.3%` semi-transparent pixels, tucked contact shadow with no spill into `(6, 7)` or `(7, 6)`), upright timber crossbar rising north-ward away from both front work cells, and stronger value separation across all five terrains.

### Selection and conservative cleanup review (`cleanup-01`)

Mu7arram selected the **shallow-well** concept direction and reviewed a conservative cleanup derivative at `art-workbench/study-04-water-source/next-pass/cleanup-01/shallow-well-cleanup-01.png`, compared side-by-side against the untouched source `next-pass/shallow-well-footprint-01.png` in `next-pass/cleanup-01/review.html` at `1× World` scale (`128×64` tile, `96 px` masonry base) plus `2×` and `3×` zoom over Alpha checkerboard, all five game terrain colors, and Dark matte (`#2b2722`):

- **Output and size:** `2048×2048` RGBA PNG, `2,048,818` bytes (down from `6,839,914` bytes on the untouched source).
- **Conservative pixel checks (no broad color-keying):** `0` pixels with `alpha ≥ 220` modified (`895,497` opaque core pixels covering stone blocks, wood supports, rope, bucket, and water remain bitwise identical); removed `78,298 px` of canvas-wide low-alpha veil (`alpha ≤ 5` beyond `1.5 px`), `352 px` of detached far-field/corner specks (`> 20 px`), and `1,815 px` of bright exterior wisps (`alpha ≤ 90`, `lum ≥ 180`, `> 2.0 px` out); decontaminated `8,405 px` of white-matte-contaminated AA rim RGB (`dist ≤ 2.5 px`) toward the adjacent dark outline while keeping alpha unchanged; retained all `1,194 px` of warm dark ground-contact shadow (`lum < 155`).
- **Remaining visible fringe:** No clouds, corner specks, or white halo wisps are visible at `1× World` scale across checkerboard, `#2b2722` dark matte, or the five game terrains. At `3×` inspection over `#2b2722`, only a subtle ~`1 px` partial-alpha anti-aliasing transition rim remains along high-contrast outer outlines.

### Open cultural verification flags and non-promotion gate

- **Culturally specific details flagged for verification:** The square dressed-stone base plinth, circular inner stone collar, upright timber post-and-crossbar frame, coiled rope, and wooden stave bucket are illustrative concept choices pending regional/cultural verification for Yemen's western highlands. Do not present this concept as an authenticated example of a particular community.
- **Concept-only / not promoted:** `shallow-well-cleanup-01.png` is a **selected, cleaned concept only**; it is **not** approved or promoted as a runtime asset. Provider/commercial distribution rights, final cultural review, and production export specifications (such as strict `2:1` base alignment and runtime format/sizing) remain unresolved.

## Candidate study 05 — Unfinished building construction site (`2×2` site concept)

| Field | Details |
|---|---|
| Asset and gameplay role | Concept study for an unfinished `2×2` rural stone building construction site ([issue #28](https://github.com/mu7arram/yemeni-highland-village/issues/28)), exploring a future visual direction for the `under-construction` state of `PLACEHOLDER_BUILDING_SPEC` (`src/sim/buildingPlacement.ts`, `src/sim/construction.ts`) while runtime gameplay keeps geometric placeholders. Concept only; not a production asset. |
| Regional references and usage rights | Same text-only western-highland Haraz (*Traditional Dwellings*) and UNESCO mountain terrace research pointers as Studies 01–02 (text-only references; do not upload or reproduce source photographs or diagrams; image reuse rights are not established). Specific construction staging and masonry details are illustrative fictional choices pending review. |
| Model/version and date | User-reported provenance: Nano Banana 3 via Google's `image_gen` tool (not independently verified metadata); generation date: `2026-12-13` (manual text-only workflow under `D-009`). |
| Prompt and constraints | Text-only `1:1` (`2048×2048`) isolated sprite prompt targeting a `2×2` (`256×128`) strict `2:1` isometric footprint with low first-course foundation walls, no workers/tools/scaffolding, and transparent PNG output; identical prompt used for Attempt 01 and Attempt 02. |
| Camera, scale, anchor, dimensions, format | Square `1:1` (`2048×2048`) RGBA PNG targeting a strict `2:1` isometric `2×2` (`256×128` logical grid) footprint with a front-edge center anchor requested in the prompt (`src/world/iso.ts` `getFootprintAnchor` uses the `2×2` diamond center). Measured Attempt 02 masonry base slopes (`dy/dx ≈ 0.591` SW / `≈ 0.594` SE) are steeper than strict `2:1` (`0.500`). |
| Candidate location | `art-workbench/study-05-construction-site/` (ignored). |
| Human review and decision | **Attempt 02 selected by Mu7arram as concept direction (`2026-12-13`):** Mu7arram selected `attempt-02-unfinished-site.png` over `attempt-01-unfinished-site.png`. **Concept-only — not production-ready and not promoted to runtime;** strict `2:1` alignment, earth-skirt handling, anchor alignment, cultural verification, provider/commercial distribution rights (`D-009`), and runtime export specifications remain unresolved. |

### Exact prompt (used identically for Attempt 01 and Attempt 02)

Create one isolated 2D isometric game sprite concept of an unfinished small rural stone building site for a fictional village inspired by Yemen’s western highlands.

Show a clearly unfinished, low stone foundation with only the first courses of wall in progress, so the silhouette reads differently from a completed house at small gameplay size. Keep the layout compact and simple. Treat the specific construction method and details as fictional design choices for review, not as a claim about an authentic local building practice. Do not add workers, tools, scaffolding, or other separate props.

The ground footprint must be a clean, strict 2:1 isometric diamond sized for a 2×2 game-tile building site on a 128×64 logical tile grid (256×128 ground footprint). Show the full footprint clearly, with a crisp ground-contact edge and the anchor at the center of the front edge. Keep all walls and materials within that footprint.

Use a soft hand-painted storybook style, delicate warm ink outlines, muted sandstone and earth tones, and calm daylight from the upper left. Compose one sprite only, centered on a square 2048×2048 canvas with generous margin. Deliver a PNG with true alpha transparency outside the sprite if supported. Keep the ground shadow short and tucked directly under the footprint. If alpha PNG is unavailable, use a plain solid cream background as a temporary workbench background for conservative cleanup later.

No surrounding scenery, terrain apron, path, text, labels, borders, collage, or watermark.

### Candidate log

| Attempt | File (in `art-workbench/`) | Model and date | Verified file properties & visual notes | Decision |
|---|---|---|---|---|
| 01 | `study-05-construction-site/attempt-01-unfinished-site.png` | Nano Banana 3 (user-reported, unverified); `2026-12-13` | `2048×2048` PNG, RGBA (`6,948,110` bytes; `1,034,591` core pixels with `alpha ≥ 220`, `1738×1122` opaque bbox). Low coursed stone walls with front-left doorway gap and interior stone stubs sitting on a thick, beveled diamond earth slab/plinth (`dy/dx ≈ 0.580` / `0.579` outer slab edges). Existing workbench cleanup copy `cleanup-01/attempt-01-unfinished-site-cleaned.png` also retained in ignored `art-workbench/`. | Not selected; untouched original preserved. Concept only. |
| 02 | `study-05-construction-site/attempt-02-unfinished-site.png` | Nano Banana 3 (user-reported, unverified); `2026-12-13` | `2048×2048` PNG, RGBA (`6,752,908` bytes; `1,087,914` core pixels with `alpha ≥ 220`, `1834×1145` opaque bbox). Low coursed stone foundation walls with front-left doorway gap and interior wall stubs, matching Study 02's warm ink linework, palette, and upper-left daylight, with a softer irregular flush packed-earth skirt instead of a thick beveled slab. | **Selected by Mu7arram as concept direction**; untouched original preserved. Concept only; not production art. |

### Direct `2:1` footprint overlay and gameplay-scale review

Attempt 02 (`attempt-02-unfinished-site.png`) was evaluated in ignored `art-workbench/study-05-construction-site/` (`review-overlay-attempt-02.png` and `review-backgrounds-attempt-02.png`) with a direct strict `2:1` `2×2` ground-diamond overlay (`256×128 px` outer tile grid and `0.92×` `~235.5×117.8 px` `getFootprintCorners` inset from `src/game/isometricMapScene.ts`) and at `1×` (`256 px` `2×2`), `0.75×`, and native `1:1` detail zoom over all five project terrain colors (`Clearing #e3d9c0`, `Highland soil #d8ccb0`, `Terrace soil #c8bd98`, `Path #c9c0ac`, `Terrace wall #b7aa8f`), `Dark matte #2b2722`, and `Alpha checkerboard`:

- **What the overlay and scale check verify:** At `1×` gameplay scale (`256×128 px` `2×2` footprint) and `0.75×` zoom, the low perimeter courses, open interior earth, interior wall stubs, and front-left doorway gap read clearly as an unfinished site distinct from the completed two-story Study 02 dwelling (`attempt-01-flush.jpeg`). Line weight, sandstone/earth palette, and upper-left daylight match Study 02 cleanly across all five project terrain colors, and the West (`(247, 1099)`) and East (`(1801, 1099)`) outer masonry corners align horizontally (`1554 px` wide).
- **Alignment limit — not strict `2:1`:** Measured masonry outer base corners (`West (247, 1099)` → `South (1026, 1559)` → `East (1801, 1099)`) give base slopes of `dy/dx ≈ 0.591` (SW, `dx/dy ≈ 1.69`, `~30.6°`) and `dy/dx ≈ 0.594` (SE, `dx/dy ≈ 1.68`, `~30.7°`), which are steeper than strict `2:1` (`dy/dx = 0.500`, `dx/dy = 2.000`, `26.57°`). As a result, the South masonry corner sits `~71.5 px` on the `2048×2048` canvas (`~11 px` at `1×` gameplay scale) below the strict `2:1` vertex implied by the West–East span (`y = 1487.5`).
- **Unrequested earth-skirt overhang:** Despite the prompt requesting no surrounding scenery or terrain apron, Attempt 02 includes an irregular packed-earth skirt extending `~140 px` beyond the West/East masonry corners (`x = 107..1941`) and `~90 px` past the South masonry corner (`y = 1649`). When scaled so the masonry base matches the `0.92×` inset (`235.5 px`), the earth skirt overhangs the `2×2` tile diamond by `~12–24 px` at `1×` scale toward adjacent cells/work spots; when scaled so the outer skirt fits `256 px`, the masonry shrinks to `~217 px` and pulls away from the strict `2:1` side corners.
- **Anchor offset limit:** The prompt placed the anchor at the center of the front edge (South vertex), whereas `src/world/iso.ts` (`getFootprintAnchor`) centers `2×2` structures at the footprint diamond center (`(1024, 1099)` on the W/E axis).

### Exterior-fringe and cleanup evaluation (`cleanup-01` stop decision)

- **Raw alpha inspection:** `attempt-02-unfinished-site.png` has `1,151,941` non-zero alpha pixels (`1,087,914` core pixels with `alpha ≥ 220`, `54,219` faint canvas-veil pixels with `alpha 1–5`, and `9,808` semi-transparent edge/shadow pixels with `alpha 6–219`, of which `~8,169` have luminance `≥ 175`). In `1:1` native-resolution crops over `Dark matte #2b2722`, faint pale exterior wisps and white-matte AA rim contamination are visible along the outer edge of the translucent earth skirt.
- **Side-by-side gameplay-scale test and stop decision:** A subtle conservative cleanup test pass (preserving all `1,087,914` core pixels with `alpha ≥ 220` and `1,830` warm/dark grounding shadow pixels with `lum < 180`, stripping `54,107` veil pixels, `36` far specks, and `2,602` pale exterior wisps, and decontaminating `5,412` rim RGB pixels) was compared side-by-side against the untouched original at `1×` gameplay scale (`256 px` `2×2`) across all five project terrains, `#2b2722`, and Alpha checkerboard. At `1×` gameplay scale, the pale exterior fringe is **not visibly distracting** on the project terrain colors (`max RGB channel difference ≤ 11` on `Terrace wall #b7aa8f` and `≤ 8` on `Clearing #e3d9c0`, with `0` pixels differing by `> 15`) and the side-by-side difference is **imperceptible on project terrains and barely perceptible even on `#2b2722`** (`max diff = 26`, only `8 px > 15`, `0 px > 30`). Because the difference is not perceptible at gameplay scale, **no `cleanup-01` derivative was retained for Attempt 02**, and both untouched originals (`attempt-01-unfinished-site.png` and `attempt-02-unfinished-site.png`) remain preserved in ignored `art-workbench/study-05-construction-site/`.

### Open cultural verification flags and non-promotion gate

- **Culturally specific details flagged for verification:** The uniformly coursed dressed-stone perimeter foundation, simultaneous low interior partition wall stubs, centered front-left doorway opening without threshold/lintel staging, absence of documented foundation trenching or regional mortar/bonding cues, and the cleared packed-earth apron skirt are illustrative fictional choices pending western-highland research and human cultural review. Do not present this concept as an authenticated example of local construction practice.
- **Concept-only / not promoted:** `attempt-02-unfinished-site.png` is a **selected concept direction only**; it is **not** production-ready and **not** promoted to runtime (`src/`, `public/`, `docs/ASSET_MANIFEST.md`, and `docs/ASSET_CREDITS.md` remain untouched). Production promotion would require resolving cultural verification, provider/commercial distribution rights (`D-009`), strict `2:1` base alignment, earth-skirt trimming or blending, anchor alignment to `getFootprintAnchor`, and final runtime sizing/format export.
