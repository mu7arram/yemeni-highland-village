# Performance budgets

This document tracks reproducible performance baselines, build artifact sizes, and proposed targets. **Build artifact sizes**, **measured runtime results**, and **proposed targets** are kept separate.

## Issue #77 — Independent walking for Villagers 1, 4 and 7 (desktop 9-villager check, NOT physical mobile)

- **Baseline commit (`BEFORE`):** `a96e95a` (clean `main`, PR #76)
- **Feature branch (`AFTER`):** `feat/issue-77-independent-walking` (uncommitted working tree, pending independent review & physical device retest)
- **Preview & fixture:** `npx vite preview --host 127.0.0.1 --port 4187 --strictPort`, isolated contexts (`issue-77-baseline` / `issue-77-after`), identical valid v8 9-villager fixture (`art-workbench/issue-77/nine-villagers-save.json`: `villager-1` moving to well, `villager-4` moving to stone, `villager-7` resting at home, default `47` ticks/cell, `75%` default zoom, `1440×714` inner viewport, DPR `2`, `500 ms` warmup + `5000 ms` `rAF` sample).

| Metric | `BEFORE` (`a96e95a`) | `AFTER` (Issue #77) | Delta |
| --- | ---: | ---: | ---: |
| `dist/index.html` | `0.94 kB` (`0.55 kB` gzip) | `0.94 kB` (`0.55 kB` gzip) | `0.00 kB` |
| `dist/assets/index-*.css` | `39.22 kB` (`7.38 kB` gzip) | `39.22 kB` (`7.38 kB` gzip) | `0.00 kB` |
| `dist/assets/index-*.js` | `1,919.50 kB` (`504.43 kB` gzip) | `1,919.78 kB` (`504.50 kB` gzip) | `+0.28 kB` raw (`+0.07 kB` gzip) |
| Atlas HTTP requests (fresh load) | `1` WebP + `1` JSON | `1` WebP + `1` JSON | `0` |
| Median frame interval (`600` frames) | `8.3 ms` | `8.3 ms` | `0.0 ms` |
| p95 frame interval | `9.3 ms` | `9.3 ms` | `0.0 ms` |
| Max frame interval | `16.7 ms` | `9.4 ms` | `-7.3 ms` |
| Frames `> 33.3 ms` | `0` | `0` | `0` |

- **Additional checks:** Max zoom (`180` frames): `8.3 ms` median, `9.2 ms` p95, `0` frames `> 33.3 ms`, `0` horizontal overflow. Emulated mobile viewports `390×844` (DPR 3, touch) and `320×667` (DPR 2, touch) passed with `0` console errors and `0` horizontal overflow.
- **Limitations:** Physical iPhone 14 Pro and Galaxy S9 preview testing with 9 villagers is **pending** owner review.

## Issue #74 — Villager 1 walk atlas desktop check (in review, NOT physical mobile)

- **Baseline commit (`BEFORE`):** `a56230a` (merged `main`, PR #71)
- **Feature branch (`AFTER`):** `feat/issue-74-villager-walking` (uncommitted working tree, pending owner review & physical device retest)
- **Preview setup:** `npx vite preview --host 127.0.0.1 --port 4181 --strictPort` (isolated Chrome context `issue-74-qa`)

### Build artifact & transfer comparison (`a56230a` vs Issue #74)

| Artifact | `BEFORE` (`a56230a`) | `AFTER` (Issue #74) | Delta |
| --- | ---: | ---: | ---: |
| `dist/index.html` | `0.94 kB` (`0.55 kB` gzip) | `0.94 kB` (`0.55 kB` gzip) | `0.00 kB` |
| `dist/assets/index-*.css` | `39.22 kB` (`7.38 kB` gzip) | `39.22 kB` (`7.38 kB` gzip) | `0.00 kB` |
| `dist/assets/index-*.js` | `1,902.29 kB` (`500.18 kB` gzip) | `1,916.12 kB` (`503.92 kB` gzip) | `+13.83 kB` raw (`+3.74 kB` gzip) |
| `villager-1-walk-atlas.webp` | `0 B` | `332,298 B` (`332,598 B` transfer) | `+332,298 B` (`~6.47 MiB` est. decoded RGBA) |
| `villager-1-walk-atlas.json` | `0 B` | `41,154 B` raw / `1,054 B` gzip (`1,354 B` transfer) | `+1,054 B` gzipped transfer |

- **Measured desktop startup & frame pacing (`1440×707`, WebGL):** `2,791,235 B` total transfer before first tap (`0` audio fetches before gesture, `1` atlas WebP + `1` JSON request); warmed `2 s` `rAF` sample (`241` frames): `8.3 ms` median, `9.3 ms` p95, `9.4 ms` max, `0` frames `> 33.3 ms`.
- **Emulated mobile viewports:** `390×844` (DPR 3, reduced motion) and `320×667` (DPR 2) passed with `0` console errors and `0` horizontal overflow.
- **Limitations:** Physical iPhone 14 Pro and Galaxy S9 retest of the integrated build is **pending** (only the earlier `#73` preview was tested on physical phones). Decoded RGBA (`~6.47 MiB`) is an arithmetic estimate (`1302 × 1302 × 4`), not directly GPU-measured.

## Issue #70 — Environmental motion desktop comparison (merged PR #71, `a56230a`)

- **Baseline commit (`BEFORE`):** `ca1d45a` (merged `main`, PR #69)
- **Feature branch (`AFTER`):** `feat/issue-70-environmental-motion` (uncommitted working tree, pending owner review)
- **Preview setup:** `npx vite preview --host 127.0.0.1 --port 4180 --strictPort` (isolated context `issue-70-qa`, Chrome DevTools MCP)
- **Viewport / display:** Desktop `1440×900` (`deviceScaleFactor: 1`, `120 Hz` display refresh), WebGL1 renderer, `20 s` `requestAnimationFrame` samples (~`2,401` frames per scenario)

### Build artifact comparison (`BEFORE` vs `AFTER`)

| Artifact | `BEFORE` (`ca1d45a`) | `AFTER` (Issue #70) | Delta |
| --- | ---: | ---: | ---: |
| `dist/index.html` | `0.94 kB` (`0.55 kB` gzip) | `0.94 kB` (`0.55 kB` gzip) | `0.00 kB` |
| `dist/assets/index-*.css` | `39.22 kB` (`7.38 kB` gzip) | `39.22 kB` (`7.38 kB` gzip) | `0.00 kB` |
| `dist/assets/index-*.js` | `1,889.54 kB` (`495.86 kB` gzip) | `1,902.29 kB` (`500.18 kB` gzip) | `+12.75 kB` raw (`+4.32 kB` gzip) |
| New runtime HTTP asset requests | `0` | `0` (`40` total requests matched) | `0` |

*(Vite continues to emit the pre-existing `> 500 kB` chunk warning from the monolithic Phaser bundle.)*

### Desktop frame-interval comparison (`1440×900`, `20 s` rAF samples)

| Scenario | `BEFORE` median / p95 / max | `BEFORE` `> 33.3 ms` | `AFTER` median / p95 / max | `AFTER` `> 33.3 ms` |
| --- | ---: | ---: | ---: | ---: |
| Fresh village (`3` idle villagers) | `8.3 / 10.0 / 10.4 ms` | `0` | `8.3 / 9.8 / 10.4 ms` | `0` |
| Active village (`3` working: water, stone, food) | `8.3 / 10.0 / 10.4 ms` | `0` | `8.3 / 10.2 / 10.4 ms` | `0` |
| Camera pan & zoom sequence | `8.3 / 10.0 / 85.0 ms` | `1` | `8.3 / 10.0 / 10.4 ms` | `0` |
| Village View (`3` idle villagers) | `8.3 / 9.3 / 9.4 ms` | `0` | `8.3 / 10.2 / 10.4 ms` | `0` |
| Reduced motion (`prefers-reduced-motion: reduce`) | `8.3 / 10.0 / 10.4 ms` | `0` | `8.3 / 10.2 / 10.4 ms` | `0` |

- **Decorative object counts:** Fixed pool of `6` reusable olive-leaf sprites (`1` procedural `32×16` `CanvasTexture`); existing tree sprites converted in place to WebGL vertical `Rope` strips (`16` vertical segments / `17` vertex pairs each), culled off-screen when outside camera bounds + `140 px` margin. Repeated `loadSave()` and `create()`/`shutdown()`/`destroy()` cycles verified bounded counts with zero listener leaks in unit tests.
- **Limitations:** Physical Galaxy S9 (and physical iPhone 14 Pro) frame timing for Issue #70 was **not measured** in this desktop session; desktop viewport emulation does not represent mobile GPU/CPU performance. The `9`-villager live browser scenario was not re-injected into IndexedDB during this desktop pass.

## Mobile performance baseline (Issue #59 — LAN baseline)

- **Build commit:** `2698f01` (`2698f01efabb021a6bba2a36548b1473f9544e15`, merged `main`)
- **Build command:** `npm run build` (`tsc --noEmit && vite build`, Node `v24.13.0`, npm `11.6.2`, Vite `8.4.1`)
- **Preview command:** `npx vite preview --host 0.0.0.0 --port 4179 --strictPort`
- **Network conditions:** Local Wi-Fi (**LAN baseline**, no throttling)
- **Save isolation:** Dedicated preview port (`4179`) plus a Private/Secret browser session to keep existing IndexedDB saves (`yemeni-highland-village`) untouched.

### Test procedure

1. Build clean `main` with `npm run build` and serve via `npx vite preview --host 0.0.0.0 --port 4179 --strictPort` over local Wi-Fi.
2. **Fresh private-tab startup estimates (screen recordings, both devices):** In portrait, close existing tabs on the test origin and open a fresh Private/Secret tab for each of 3 trials. Start the phone screen recorder, navigate to `http://<MAC_LAN_IP>:4179/`, and immediately pan as soon as the village appears. Measure navigation → first visible village and the additional time from first visible village → first visible pan response (reported both as the delta and as cumulative navigation → first pan response). Label all video timings as **fresh private-tab startup estimates** (explicit cache disabling is documented only for the instrumented iPhone check below).
3. **Cold startup (instrumented check, iPhone 14 Pro only):** Using Safari Web Inspector over USB with cache disabled, inspect Console `PerformanceResourceTiming` for last village image `responseEnd`, reported transfer bytes, and pre-gesture audio request count.
4. **Gameplay pan & pinch-zoom (both devices):** Run the same ~15–20 s gesture sequence in portrait (3 continuous drag pans, pinch-zoom out to min, pinch-zoom in to max, pinch back to comfortable zoom, tap-select a villager) in both a fresh village (`3` villagers, `0` active jobs) and a larger active village. On iPhone 14 Pro, sample frame intervals via a 20 s `requestAnimationFrame` script in Web Inspector; on Galaxy S9 (where `chrome://inspect` was unavailable), record via phone screen recording and log visible stalls with population/jobs confirmed before sampling.

### Build artifact sizes (`2698f01`, separate from network transfer)

| Artifact group | Files | Uncompressed size | Gzip size | Notes |
| --- | ---: | ---: | ---: | --- |
| `dist/index.html` | 1 | `0.94 kB` | `0.56 kB` | Entry HTML |
| `dist/assets/index-D4ladAiK.css` | 1 | `23.22 kB` | `4.55 kB` | App stylesheet |
| `dist/assets/index-Qv2RkZN5.js` | 1 | `1,871.61 kB` | `490.74 kB` | Single bundle; triggers Vite `> 500 kB` chunk warning |
| `dist/assets/village/*.webp` | 16 | `1,943,518 B` (`1,897.97 KiB`) | n/a (WebP) | Loaded at startup; largest: `outer-land.webp` (`727.55 KiB`, `4096×2048`), `village-ground.webp` (`558.53 KiB`, `4096×2048`), `dwelling-completed.webp` (`154.11 KiB`), `terrace-walls.webp` (`110.72 KiB`) |
| `dist/assets/audio/*.m4a` | 19 | `1,002,564 B` (`979.07 KiB`) | n/a (AAC-LC) | Lazy-loaded after first user gesture |

### Devices and profiling availability

| Device | OS / Browser | Viewport / DPR / Orientation | Network | Profiling status |
| --- | --- | --- | --- | --- |
| **iPhone 14 Pro** | Request User-Agent reported `iPhone OS 18_7` / `Safari Version/27.2` *(installed iOS version not independently verified)* | `393×695` CSS px @ `3×` DPR, `portrait` | LAN baseline (local Wi-Fi) | Phone screen recording (3 fresh private-tab startup trials) + Safari Web Inspector over USB (1 Resource Timing check with cache disabled; 20 s `requestAnimationFrame` gameplay sampler). First timeline trace saved; export of later trace unconfirmed. |
| **Galaxy S9** | Android `10` / Samsung Internet `29.0.5.3` | `360×740` CSS px, `portrait` | LAN baseline (local Wi-Fi) | Phone screen recording only. **Remote inspection via `chrome://inspect` unavailable** due to connection difficulties; network transfer and frame-time metrics are unavailable. |

### Fresh private-tab startup estimates — screen recordings (LAN baseline)

All timings in this table are **fresh private-tab startup estimates** from phone screen recordings (explicit cache disabling was documented only for the instrumented iPhone check below). `First pan response` was measured as additional time after the first visible village and is shown both as the cumulative time from navigation and as the delta (`+Δ`).

| Device | Trial | Nav → first visible village *(video estimate)* | Nav → first visible pan response *(video estimate, cumulative / +Δ after visible)* |
| --- | --- | ---: | ---: |
| iPhone 14 Pro (Safari) | Trial 1 | `0.53 s` (`530 ms`) | `0.96 s` (`960 ms`, `+0.43 s`) |
| iPhone 14 Pro (Safari) | Trial 2 | `0.76 s` (`760 ms`) | `1.20 s` (`1,200 ms`, `+0.44 s`) |
| iPhone 14 Pro (Safari) | Trial 3 | `0.78 s` (`780 ms`) | `1.39 s` (`1,390 ms`, `+0.61 s`) |
| iPhone 14 Pro (Safari) | **Median (3 trials)** | **`0.76 s` (`760 ms`)** | **`1.20 s` (`1,200 ms`, `+0.44 s`)** |
| Galaxy S9 (Samsung Internet) | Trial 1 | `0.61 s` (`610 ms`) | `1.12 s` (`1,120 ms`, `+0.51 s`) |
| Galaxy S9 (Samsung Internet) | Trial 2 | `0.76 s` (`760 ms`) | `1.31 s` (`1,310 ms`, `+0.55 s`) |
| Galaxy S9 (Samsung Internet) | Trial 3 | `0.77 s` (`770 ms`) | `1.35 s` (`1,350 ms`, `+0.58 s`) |
| Galaxy S9 (Samsung Internet) | **Median (3 trials)** | **`0.76 s` (`760 ms`)** | **`1.31 s` (`1,310 ms`, `+0.55 s`)** |

### Measured cold startup — instrumented transfer & image-response check (LAN baseline)

*(Kept separate from the build artifact gzip/raw table above.)*

| Device | Trials captured | Last village image `responseEnd` | Reported initial transfer (before first tap) | Audio requests before first tap | Capture method & caveats |
| --- | --- | ---: | ---: | ---: | --- |
| iPhone 14 Pro (Safari) | 1 of 3 *(Trials 2–3 not extracted reliably)* | `1,446 ms` *(last image response, not first-paint)* | `2,385.8 KiB` *(not cross-checked in Network tab)* | `0` | Console `PerformanceResourceTiming` with Web Inspector cache disabled; first tap was deliberately delayed in this instrumented pass. |
| Galaxy S9 (Samsung Internet) | Unavailable | Unavailable | Unavailable | Unavailable | Remote inspection via `chrome://inspect` unavailable. |

### Measured gameplay responsiveness (LAN baseline — pan & pinch-zoom)

| Device | Scenario | Population & active jobs | Orientation | Median frame interval | p95 frame interval | Intervals `> 33.3 ms` | Visible stalls | Capture method & caveats |
| --- | --- | --- | --- | ---: | ---: | ---: | --- | --- |
| iPhone 14 Pro (Safari) | Fresh village | `3` villagers, `0` active jobs, `0` player-built structures | `portrait` | `17 ms` | `18 ms` | `0` | None noticed | 20 s `requestAnimationFrame` sampler. Sample included some idle time and may not cover the entire gesture sequence. |
| iPhone 14 Pro (Safari) | Active village | Highland House placed and builder assigned; post-sample report: `5` villagers (`2` water, `1` stone, `1` food, `1` idle); additional houses built afterward *(exact state during sample unconfirmed)* | `portrait` | `17 ms` | `17 ms` | `0` | None noticed | 20 s `requestAnimationFrame` sampler. Sample included some idle time and may not cover the entire gesture sequence. |
| Galaxy S9 (Samsung Internet) | Fresh village | Recorded before sampling: `3` villagers, `0` active jobs, `0` placed buildings | `portrait` | Unavailable | Unavailable | Unavailable | None — smooth pan, pinch-zoom, and tap | Phone screen recording; remote frame timing unavailable. |
| Galaxy S9 (Samsung Internet) | Larger active village | Recorded before sampling: `9` villagers, `7` active jobs (`2` water, `1` stone, `3` food, `1` building), `4` placed buildings | `portrait` | Unavailable | Unavailable | Unavailable | None — smooth pan, pinch-zoom, and tap | Phone screen recording; remote frame timing unavailable. |

### Limitations and missing data

- **LAN baseline only:** All measurements ran over unthrottled local Wi-Fi; real-world cellular/4G latency and bandwidth were not tested.
- **Video-estimate precision:** All 3-trial fresh private-tab startup timings on both phones are manual estimates from screen recordings (explicit cache disabling was documented only for the instrumented iPhone check), and cumulative `Nav → first visible pan response` includes human reaction time after the village appears.
- **Galaxy S9 instrumentation unavailable:** Remote inspection via `chrome://inspect` failed due to connection difficulties, so Galaxy S9 network transfer bytes and numeric frame-time distributions (median/p95) are unavailable.
- **Incomplete instrumented cold startup on iPhone 14 Pro:** Only 1 trial yielded Resource Timing output (`1,446 ms` last image response, `2,385.8 KiB` reported transfer, `0` audio requests), and the transfer total was not cross-checked in Web Inspector's Network tab.
- **iPhone 14 Pro gameplay sampling & metadata caveats:** Both 20-second `requestAnimationFrame` samples included some idle time and may not cover the full pan/pinch-zoom sequence; the active-village state (`5` villagers, `4` active jobs) was reported after the sample rather than confirmed before it; OS/Safari versions (`iPhone OS 18_7` / `Safari Version/27.2`) came from the request User-Agent rather than independent on-device verification; export of the second Web Inspector timeline trace is unconfirmed.

### Bottleneck analysis and recommendation

- **Measured startup speed (LAN):** Both phones reached a first visible village at a `0.76 s` median (video estimate) and responded visibly to an immediate pan at a `1.20 s` median on iPhone 14 Pro and `1.31 s` median on Galaxy S9. On iPhone 14 Pro, the last village image finished downloading at `1,446 ms` with `0` audio requests before interaction, confirming audio lazy-loading works as designed.
- **Measured gameplay responsiveness:** iPhone 14 Pro maintained `17 ms` median / `17–18 ms` p95 frame intervals with `0` intervals over `33.3 ms` and no visible stuttering across fresh and active runs. Galaxy S9 showed no visible stalls during pan, pinch-zoom, and tap in either the fresh village (`3` villagers) or a max-population active village (`9` villagers, `7` active jobs, `4` placed buildings).
- **Transfer observation and build measurements (potential non-LAN risk):** In the one instrumented iPhone 14 Pro check, `PerformanceResourceTiming` reported `2,385.8 KiB` transferred before the first tap (not cross-checked in the Network tab, and per-asset contributions to that transfer total were not verified). Separately, build measurements for `2698f01` show a `1,871.61 kB` raw (`490.74 kB` gzip) monolithic JS bundle and `1,897.97 KiB` of startup WebP images—of which two `4096×2048` background images (`outer-land.webp` at `727.55 KiB` and `village-ground.webp` at `558.53 KiB`) account for `67.8%` of startup image bytes.
- **Recommendation:** **No release-blocking performance fix is needed based on what was measured.** Both primary phones start cleanly in under `1.4 s` on LAN and pan/pinch-zoom smoothly without visible stalls even at 9 villagers on the older Galaxy S9. Do not open a pre-release optimization issue from this baseline; only revisit startup payload size (`outer-land.webp` / `village-ground.webp` or JS chunk splitting) if a future test over a real or throttled cellular connection shows an unacceptable startup delay.

---

## Historical baseline (Cycle 0 shell)

No gameplay scene existed in Cycle 0, so no gameplay performance baseline or numeric runtime budgets were finalized. The Cycle 0 production shell build emitted `1,589.52 kB` JS (`426.16 kB` gzip) and `3.66 kB` CSS (`1.35 kB` gzip), triggering Vite's over-500 kB chunk warning from the Phaser bundle.

---

## Initial targets to measure (proposed, not yet numeric budgets)

- **Startup & transfer:** initial JS, CSS, and approved runtime asset download size (gzipped) plus time to first render on desktop and mobile browsers.
- **Rendering:** frame-time distribution (median and p95 frame times) during pan, zoom, and active village motion on desktop and a representative mid-range phone.
- **Simulation:** fixed or throttled simulation tick duration decoupled from render FPS as villager and task counts grow.
- **Memory & assets:** JS heap stability (no scene/listener leaks) and GPU texture memory, using display-scaled WebP/PNG exports and spritesheets/atlases once multiple sprites exist.

## Measurement plan

Record device/browser, build hash, scene, asset set, startup time, frame-time distribution, tick duration, memory, and transfer size. Compare before/after under identical conditions. Set numeric budgets only after representative playable baselines exist across target devices; keep proposed targets distinct from measured baselines.
