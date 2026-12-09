---
trigger: model_decision
description: Apply when changing rendering, simulation frequency, assets, loading, memory use, or performance budgets.
---

# Performance

- Measure representative devices and real scenes before optimizing.
- Keep rendering and simulation work bounded; avoid per-frame allocations where profiling shows they matter.
- Optimize image dimensions, format, and loading for actual runtime assets.
- Record measured baselines separately from proposed budgets in docs/PERFORMANCE_BUDGETS.md.
- Avoid adding Rust, workers, caches, or other complexity without a measured bottleneck.
