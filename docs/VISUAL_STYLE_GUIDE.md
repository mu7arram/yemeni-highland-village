# Visual style guide

## Approved starting point

- Camera: 2D isometric.
- Rendering style: soft illustrated / hand-painted / storybook-inspired.
- Setting: fictional rural village informed by western Yemeni highland research.
- Tone: calm, welcoming, lived-in, and respectful.

## Regional care

Use references specific to the highlands for settlement forms, terraces, walls, vegetation, clothing, and objects. Sana'ani details may appear only when appropriate to the researched context. Keep Hadrami, Tihami, coastal, and highland styles distinct.

## Consistency checks

Before a set is approved, align camera projection, scale, light direction, palette, object anchors, and level of detail. Review assets together at actual gameplay size, not only as isolated large images.

## Current status

The first reviewed village art set (`public/assets/village/*.webp`, Set 01) renders the three villagers, highland dwellings, unfinished construction stages, and cultivated plot in the Phaser scene. Set 02 renders the ground, terrace walls, trees, boulders, grain store, well, and finished rain cistern in the same style. Wall fronts are slightly darker than wall tops, ground types blend softly, and the footpath keeps the clearest edge. Unfinished `1×1` sites are still drawn in code.

## Environmental motion (in review, issue #70)

All three tree pictures (`tree-olive.webp`, `tree-juniper-a.webp`, `tree-juniper-b.webp`) respond to a subtle, intermittent shared mountain breeze with quiet stillness intervals and gentle spatially delayed gusts. Trunks, roots, and painted ground shadows stay strictly locked while upper and outer foliage sway softly (olive trees slightly broader and softer; junipers more restrained and upright). Sparse, world-anchored drifting leaves originate only from visible olive trees in muted olive-green, yellow-green, and soft earthy tones (maximum `6` active simultaneously). Operating-system `prefers-reduced-motion: reduce` disables decorative canopy motion and drifting leaves while keeping functional villager-behind-tree transparency intact.
