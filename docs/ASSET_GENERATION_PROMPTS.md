# Asset generation prompts

Approved candidate provider: Nano Banana through the Gemini app (`D-009`, `docs/DECISIONS.md`). Manual concept candidates are stored only in ignored `art-workbench/`. This approval does not authorize production art, API integration, or age-restricted features: per [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en), Nano Banana 3 and image editing require users to be **18+** (not eligible for continued use for an under-18 user), while under-18 personal accounts may generate with older Nano Banana models if offered for their age and region. See [Google Terms of Service](https://policies.google.com/terms?hl=en-US) (Google not claiming ownership does not establish exclusivity or settle commercial-distribution rights) and the [Gemini Apps Privacy Hub](https://support.google.com/gemini/answer/13594961?hl=en).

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

## Prompting guidelines (learned from Studies 01–03)

- **Describe positively:** State what *should* appear rather than listing forbidden motifs (`qamariya`, `Sana'a`, `palace`, `labels`, `multiple buildings`), which image models often latch onto and draw anyway.
- **Isolate the subject:** Ask for a **square `1:1`** composition on a blank solid background with generous margin, and avoid layout triggers like `"concept-art study"` or `"visual direction sheet"`. Start a fresh chat if a thread produces an unwanted layout or earlier objects begin bleeding into new ones.
- **Paste only the prompt:** Copy only the paste-ready prompt block into Gemini—never the surrounding Markdown metadata table or review checklist.
- **Download full-size:** Save outputs using Gemini's **Download** button into `art-workbench/` rather than copying or screenshotting.
- **Use text-only prompting:** Do not upload or attach existing study images as references or use image-editing workflows unless current official guidance confirms an age-eligible reference workflow (image editing and Nano Banana 3 require 18+ per [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en)). Never upload third-party images without clear upload rights (`D-009`), and never attempt to bypass age restrictions.

## Candidate study 01 — Highland dwelling (visual direction benchmark)

| Field | Details |
|---|---|
| Asset and gameplay role | Small rural dwelling used as a visual direction study for the village. Not a production asset. |
| Regional references and usage rights | The scholarly source *Traditional Dwellings* includes a plan described as a characteristic rural house in Haraz, western highlands: [source PDF](https://citeseerx.ist.psu.edu/document?doi=96d539c136a7c4a8473953d0364cdec7ab137bfe&repid=rep1&type=pdf). UNESCO describes Yemen's agricultural terraces as a defining feature across the mountain range: [UNESCO reference](https://whc.unesco.org/en/tentativelists/6875/). Use these as text-only research pointers. Do not upload or reproduce their photographs, diagrams, or drawings; image reuse rights have not been established. |
| Model/version and date | Historical provenance: Nano Banana 3 through the Gemini app (`2026-12-11`). Note: Nano Banana 3 requires 18+ per [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en) and is not eligible for continued use for an under-18 user; future studies must use an age- and region-eligible Nano Banana model if offered. |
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
| Model/version and date | Historical provenance: Nano Banana 3 through the Gemini app (`2026-12-11`), text-only. Note: Nano Banana 3 requires 18+ per [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en) and is not eligible for continued use for an under-18 user; future studies must use an age- and region-eligible Nano Banana model if offered. |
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
| Regional references and usage rights | UNESCO describes Yemen's mountain agricultural terraces and stone retaining walls as a defining highland landscape feature: [UNESCO reference](https://whc.unesco.org/en/tentativelists/6875/) (text-only research pointer; do not upload third-party images). Historical provenance: generated in the same Gemini chat session as Study 02 without uploading an image file; future studies should use text-only prompting on an age-eligible model unless official guidance confirms an age-eligible reference workflow. |
| Model/version and date | Historical provenance: Nano Banana 3 through the Gemini app (`2026-12-11`), same chat as Study 02. Note: Nano Banana 3 and image editing require 18+ per [Gemini image help](https://support.google.com/gemini/answer/14286560?hl=en) and are not eligible for continued use for an under-18 user. |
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
