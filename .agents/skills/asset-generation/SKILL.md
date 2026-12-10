---
name: asset-generation
description: Plans image-generation requests, reference inputs, prompt variants, and candidate review for game art. Don't use for coding, automatic generation, or promoting unapproved assets.
---

# Asset generation workflow

1. Read `docs/VISUAL_STYLE_GUIDE.md`, `docs/ASSET_DESIGN_SPEC.md`, `docs/ASSET_GENERATION_PROMPTS.md`, and `docs/ASSET_CREDITS.md`.
2. Define the asset's gameplay role, isometric projection, scale, anchor, silhouette, lighting, and output specs.
3. Verify reference usage rights and flag uncertain western-highland cultural details for research rather than guessing.
4. Draft one focused prompt record and review checklist; keep image-generation model/provider choices separate from coding-model selection and keep API keys out of Git and browser code.
5. Wait for explicit user approval before running any image API call or batch generation, and save candidates only in ignored `art-workbench/`.
6. Require human visual and cultural review before handing off to `asset-pipeline`.
