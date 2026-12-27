# First browser playthrough on a real phone

Tracked in [issue #55](https://github.com/mu7arram/yemeni-highland-village/issues/55).

**Player outcome** — A new player can follow the opening goals by touch, hear the village comfortably and resume a saved session on a real phone.

Use an available physical phone in its usual browser and a reachable build from merged `main`. Record the phone model, OS, browser and build revision. Use a fresh test browser profile or a separate preview origin to protect any existing village save. Save and reload on the same origin.

1. **Start and navigate.** Open the game in portrait. Read the goal and supplies, select a villager, pan and zoom, and open and close Goals, Villagers, Build, Day and Menu. Try landscape once. Note any text that is hard to read over the map, panels that feel crowded or bright, targets that are hard to tap, and controls that hide important parts of the scene.
2. **Play the opening.** Gather water and stone, harvest food, place a house site and assign a builder. Record whether each step is possible by touch and whether the game makes the next action clear.
3. **Listen and resume.** Check the sound after the first tap and during work and a day/night transition. Try mute and volume. Switch away and back once. Save in Menu, reload the page and load the same village. Check that progress and sound preferences return without old cues replaying.

Report each part as **pass**, **fail** or **blocked**. For failures, include steps, impact on play and a screenshot or recording if useful. Flag anything that stops progress and separate it from visual preferences. If a second phone is available, repeat any device-specific failure there.

This cycle is a playthrough and a findings report. Menu redesign, dark mode, terrain changes, animation and 3D are separate proposals.

## Results

The first playthrough ran on December 27, 2026 against merged build `3749630`. It covered iPhone 14 Pro (iOS 27.2.1, Safari and Chrome) and Galaxy S9 (Android 10, Samsung Internet and Chrome) in portrait and landscape.

Core actions, map navigation, sound controls after interaction, and save/reload worked on both phones. Testers reported no progression blockers. They found HUD overlap in landscape with browser controls visible, resource wrapping in portrait on iPhone, and repeated trips to the Villagers panel when assigning jobs. See [issue #55](https://github.com/mu7arram/yemeni-highland-village/issues/55) for the playthrough record.

[Issue #56](https://github.com/mu7arram/yemeni-highland-village/issues/56) addressed those findings and merged via [PR #57](https://github.com/mu7arram/yemeni-highland-village/pull/57) (`f5bc084`). The focused retest passed on both phones. Android fullscreen worked. The fullscreen button stayed hidden in Safari and Chrome on iPhone, matching the baseline.
