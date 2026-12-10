---
name: asset-pipeline
description: Processes, validates, catalogs, and integrates approved runtime art and audio assets with provenance. Don't use for generating candidates or changing art direction.
---

# Asset pipeline workflow

1. Read `docs/ASSET_PIPELINE.md`, `docs/ASSET_DESIGN_SPEC.md`, `docs/ASSET_MANIFEST.md`, and `docs/ASSET_CREDITS.md`.
2. Verify explicit user approval, permitted redistribution rights, and required attribution before moving any candidate out of ignored `art-workbench/`.
3. Keep master source artwork separate from optimized runtime exports, and never import `art-workbench/` from application code.
4. Validate format, dimensions, transparency, file size, naming, and anchor/footprint metadata.
5. Record the entry in `docs/ASSET_MANIFEST.md` and provenance/license terms in `docs/ASSET_CREDITS.md` in the same change as runtime integration.
