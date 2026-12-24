# Asset design specification

## Status

The first approved village art set (Set 01: three villagers, completed `2×2` highland dwelling, unfinished construction stage, and `1×1` cultivated plot) is exported to `public/assets/village/*.webp` and cataloged in `docs/ASSET_MANIFEST.md` and `docs/ASSET_CREDITS.md`. Set 02 adds the ground, terrace walls, trees, boulder, grain store, well, and rain cistern. Unfinished `1×1` sites are still drawn in code.

### Set 02 surfaces

- **Ground:** one `4096×2048` picture of the whole map, shown at `2048×1024`. It is laid out flat from the terrain in `src/world/sampleMap.ts`, then tilted to the 2:1 view. If the terrain layout changes, this picture must be made again.
- **Repeats:** each surface mirrors every second copy. One copy covers `4×4` cells for earth and farmland, `6×6` for the clearing, and `2×2` for the footpath and wall top.
- **Terrace walls:** `16` pieces in a `4×4` sheet of `256 px` frames. Columns are map column `% 4`. Rows are map row `% 2`, then the same two rows with the open east end drawn. Each piece reaches slightly under the next one, so no gap shows.
- **Trees:** fade to half strength while a villager is behind them.

## Fixed direction

- 2D isometric view.
- Soft illustrated / hand-painted / storybook appearance.
- Fictional rural Yemeni western-highland setting.
- Research architecture, landscape, clothing, crops, tools, and household objects by category.
- Do not use pixel art, generic European medieval fantasy cues, or unlicensed reference photography.

## Per-asset specification

Before creating an asset, record:

- Name, gameplay purpose, category, and target scene.
- Regional reference and the source's permitted use.
- Projection, tile/world scale, anchor point, footprint, and orientation.
- Silhouette, palette, lighting direction, and material cues.
- Required dimensions, file format, transparency, and animation needs.
- Author/provider, creation date, prompt or source, license, attribution, and review status.

## Approval gate

Concepts stay outside runtime folders until the user approves visual and cultural fit. Automated validation can check file properties; it cannot certify authenticity, style quality, or rights.
