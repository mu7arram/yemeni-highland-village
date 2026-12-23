# Asset design specification

## Status

The first approved village art set (Set 01: three villagers, completed `2×2` highland dwelling, unfinished construction stage, and `1×1` cultivated plot) is exported to `public/assets/village/*.webp` and cataloged in `docs/ASSET_MANIFEST.md` and `docs/ASSET_CREDITS.md`. Remaining terrain tiles, walls, and landmark props still use geometric placeholders.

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
