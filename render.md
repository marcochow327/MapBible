# 3D Rendering Benchmark and Optimization Plan

## Scope

This report covers the Zion 3D city quality presets shown in Settings: Auto, High, Medium, and Low. It separates measured browser results from code-derived workload estimates; the local browser used for this benchmark is not an iPhone.

## Current quality behavior

Auto selects a tier using mobile status, reported CPU cores, and reported device memory. Mobile devices select Medium only when both cores and memory are at least 6; otherwise they select Low. Desktop selects High at 6+ cores and 6+ GiB, Medium at 4+ cores, and Low below that. If `deviceMemory` is unavailable, the code assumes 4 GiB, which makes Auto choose Low on mobile.

| Tier | Render pixel-ratio cap | Shadow map | Material/detail work | Cold-start assets |
|---|---:|---:|---|---|
| High | 2.0x | 2048 × 2048 (4,194,304 texels) | Diffuse, normal, and roughness maps; antialiasing, shadows, dust, cloud shadow, and rain | Loads PBR textures, character models, and nature models |
| Medium | 1.5x | 1024 × 1024 (1,048,576 texels) | Diffuse maps; antialiasing, shadows, dust, cloud shadow, and rain | Loads diffuse textures, character models, and nature models |
| Low | 1.0x | Shadows disabled | No PBR maps; antialiasing, dust, cloud shadow, and rain disabled | Skips PBR and model downloads; uses procedural character fallbacks |
| Auto | Device-dependent | Same as resolved tier | Same as resolved tier | Same as resolved tier |

These settings are implemented in [`app-settings.js`](./src/app-settings.js#L120) and [`zion-3d-scene.js`](./src/zion-3d-scene.js#L1391). At a hypothetical 390 × 844 CSS-pixel iPhone viewport with device pixel ratio 3, the caps imply:

| Tier | Effective DPR | Approx. color-buffer pixels | Relative pixels vs Low |
|---|---:|---:|---:|
| High | 2.0x | 1,316,640 | 4.00x |
| Medium | 1.5x | 740,610 | 2.25x |
| Low | 1.0x | 329,160 | 1.00x |

These are pixel-count estimates, not measured GPU times. High and Medium also enable antialiasing, so their actual raster cost can be higher. Shadow texel counts are independent of the screen-pixel estimates.

### Applied optimizations

- New or preference-less installs now default to Medium quality and a 30 FPS cap. Settings let users switch to High/Medium/Low/Auto and choose a 30 or 60 FPS cap; saved preferences are preserved.
- The scene now skips render/update work between frame intervals, and stops its animation loop when the progress view is closed or the document is hidden. It resumes on return.
- Medium loads diffuse textures only. Normal and roughness maps are requested only for High quality, and concurrent initial requests are deduplicated.
- The render loop no longer creates a combined figure/villager array on every frame.
- Changing from High or Medium to Low disables features but does not unload models or textures already downloaded. The Low cold-start behavior is leaner than switching to Low after the scene has warmed up.
- The High-quality settings label no longer claims bloom; the renderer has no active bloom pass.
- The scene reports 9 villagers, 3 donkeys, 16 pasture animals, and 8 birds in the local debug snapshot (36 ambient actors total; no figures unlocked). The scene's debug API does not expose draw calls, triangle counts, texture memory, or GPU frame time.
- Older saved `Auto` selections remain in effect; the new Medium default applies when no quality preference has been saved.

## Pre-optimization local benchmark

This is the baseline measured before the frame cap and render-loop suspension were added.

| Item | Result |
|---|---|
| Date | 2026-12-03 |
| Browser | VS Code integrated browser, Chromium 150 / Electron 43 |
| Host-reported device | Windows, 24 logical cores, 32 GiB reported memory |
| Viewport | 390 × 844 CSS pixels |
| Device pixel ratio | 1 |
| Scene state | Warm; PBR, character, and nature assets already loaded |
| Measurement | 2.5-second `requestAnimationFrame` callback sample after each tier change |

| Tier | Observed callback rate | Median / p95 callback interval |
|---|---:|---:|
| High | 59 FPS | 17 ms / 17 ms |
| Medium | 59 FPS | 17 ms / 17 ms |
| Low | 60 FPS | 17 ms / 17 ms |

This is a warm desktop-browser result, not an iPhone performance result. At DPR 1, all three tier caps resolve to 1, so the benchmark does not exercise the main pixel-count difference. The callback rate is not GPU-completion timing, and Low was measured after High/Medium assets had already loaded. Treat it as a sanity check only; it cannot establish post-change mobile FPS, battery use, GPU memory, or cold-start download savings.

The latest production build also reports JavaScript chunks of about 1,047 kB (291 kB gzip) and 584 kB (174 kB gzip), with Vite's 500 kB chunk advisory. This affects startup transfer and parsing, not directly the 3D frame budget.

## Remaining optimization plan

Prioritize by likely user impact, especially on iPhone Safari and other memory-constrained devices.

1. **Reduce repeated draw work.** Instance repeated static trees, wall segments, and other repeated geometry where practical; share geometry/materials for repeated actor parts. Reuse scratch vectors in other hot paths.
2. **Reduce expensive lighting updates.** Keep Low shadows disabled; consider lower shadow refresh/resolution for Medium and update the environment map only when lighting changes enough to be visible.
3. **Add developer-only render diagnostics.** Report `renderer.info.render.calls`, triangles, geometry/texture counts, effective DPR, and rolling frame-time percentiles. Add GPU timing where supported; keep instrumentation out of production hot paths.
4. **Separate startup optimization from frame optimization.** Review dynamic imports and defer nonessential Bible/map features so the large JavaScript chunks do not delay first interaction. Keep the Zion scene's optional PBR/model assets lazy.

## Repeatable comparison protocol

For meaningful device comparisons, run each tier on a real iPhone Safari, a mid-range Android browser, and a desktop browser:

1. Use the same build, viewport orientation, network, scene, weather, and unlocked-figure state.
2. Start from a clean page load for each tier; separately test switching tiers after assets are loaded.
3. Warm up for 10 seconds, then sample at least 60 seconds. Repeat each case three times.
4. Record device/browser, viewport and DPR, resolved tier, p50/p95 frame time, draw calls, triangles, texture/geometry counts, transferred bytes, startup time, and memory where the platform exposes it.
5. Test a five-minute idle session and an external-tab round trip on iPhone Safari to check heat, battery drain, and background-tab recovery.

Suggested acceptance targets (goals, not current measurements): the default Medium/30 setting sustains 30 FPS with p95 frame time at or below 33 ms on supported phones; High/60 sustains near 60 FPS with p95 at or below 18 ms on capable desktops. Record memory and background-tab behavior separately, since browsers may evict a page under OS memory pressure.
