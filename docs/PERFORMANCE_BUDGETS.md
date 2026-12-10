# Performance budgets

## Status

No gameplay scene exists, so no gameplay performance baseline or final budgets are available. The Cycle 0 production shell build emitted a 1.59 MB JavaScript bundle (426 KB gzip) and Vite's over-500 KB chunk warning. Treat this as a startup baseline to revisit when the first real scene and asset set exist.

## Initial targets to measure

- Responsive desktop and mobile browser startup.
- Stable input/rendering on a representative mid-range phone.
- Bounded simulation cost as villager count grows.
- Reasonable initial download size after approved assets are integrated.

## Measurement plan

Record device/browser, build, scene, asset set, frame-time distribution, memory, and transfer size. Compare before/after under the same conditions. Set numeric budgets after the first representative playable scene exists; do not present targets as measured results.
