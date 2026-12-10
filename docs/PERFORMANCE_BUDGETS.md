# Performance budgets

## Measured baseline (Cycle 0 shell)

No gameplay scene exists, so no gameplay performance baseline or numeric runtime budgets are finalized. The Cycle 0 production shell build emitted `1,589.52 kB` JS (`426.16 kB` gzip) and `3.66 kB` CSS (`1.35 kB` gzip), triggering Vite's over-500 kB chunk warning from the Phaser bundle. Treat this as a startup baseline to revisit when the first playable scene and approved asset set exist.

## Initial targets to measure (not yet numeric budgets)

- **Startup & transfer:** initial JS, CSS, and approved runtime asset download size (gzipped) plus time to first render on desktop and mobile browsers.
- **Rendering:** frame-time distribution (median and p95 frame times) during pan, zoom, and active village motion on desktop and a representative mid-range phone.
- **Simulation:** fixed or throttled simulation tick duration decoupled from render FPS as villager and task counts grow.
- **Memory & assets:** JS heap stability (no scene/listener leaks) and GPU texture memory, using display-scaled WebP/PNG exports and spritesheets/atlases once multiple sprites exist.

## Measurement plan

Record device/browser, build hash, scene, asset set, startup time, frame-time distribution, tick duration, memory, and transfer size. Compare before/after under identical conditions. Set numeric budgets only after the first representative playable scene exists; keep proposed targets distinct from measured baselines.
