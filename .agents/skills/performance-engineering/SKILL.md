---
name: performance-engineering
description: Measures or improves browser rendering, simulation, asset loading, memory, or startup performance using project budgets. Don't use for speculative optimization without a measured concern.
---

# Performance workflow

1. Read docs/PERFORMANCE_BUDGETS.md and identify target device and scene.
2. Establish a reproducible measurement before changing implementation.
3. Find the bottleneck with browser profiling or focused measurement.
4. Make the smallest change that addresses the measured bottleneck.
5. Compare before and after under the same conditions and report limits.
6. Keep measured results separate from proposed budgets.
