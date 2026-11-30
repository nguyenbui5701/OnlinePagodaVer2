# C1 · QUALITY WebGL evidence

Parent PR #32 `0170657c8798ef022c33c9ff882dfcd272ee1ab2`. Viewer and fixture execution `17e88ec377887db3a0541703294dbe7ae5a7c174`. Windows 10, native Microsoft Edge 158.0.4370.45, ANGLE Direct3D11 on Intel UHD, 720×1280. The RTX 3050 Ti listed by Windows was not selected by the browser. [Hardware](hardware.json) · [Windows runbook](../../P10C1.md)

| SA scope | Action and evidence | Gate |
| --- | --- | --- |
| P0 · Preserve B9 and C0 | 21 staged GLBs byte-equal to PR #32, unchanged lotus instance bytes by layout hash, three admitted seats, identity/nameplate and generic voice matched A → B → C → A. ACK 10/10 and nonzero background PCM. Gift interrupted return and the same route resumed. [Asset/layout proof](asset-layout.json) · [Gift A](gift-1-A.png) · [Runtime summary](runtime-summary.json) | PASS · local fixture |
| P1-01 · Sky | Extend the same far-depth draw with dense static stars in world direction. Six candidate-OFF screenshots yielded exact PNG parity with PR #32. Sky crop stayed byte-identical at 0 and 60 s from the same pose. [Pixel receipt](pixel-receipt.json) · [Gallery receipt](gallery.json) | PASS · native |
| P1-02 · Moon | Camera moves past a fixed world ray. Visible full-disc centroid follows projected direction within 0.39 px across time, translation and yaw. Same-pose illuminated pixel counts were 741, 2,644 and 3,246. [Crescent](moon-crescent.png) · [Gibbous](moon-gibbous.png) · [Full](moon-full.png) | PASS · native |
| P1-03 · Root mist | 12 additional low wisps, same Points draw and 0.52 gift attenuation, same 21 original root/far-bank samples. Changed region in the matched pair was x194–542, y854–915. [Existing](roots-existing.png) · [Enhanced](roots-enhanced.png) | PASS · native |
| P1-04 · Mountain mist | Four seeded pockets on raycast shoulders of loaded Middle hills/Far ridges. Matched bank-facing pose shows a soft band below the ridgeline. A deliberate terrain 404 reports `TERRAIN_UNAVAILABLE` and keeps the existing B9 fallback. [OFF](mountains-off.png) · [Subtle](mountains-subtle.png) · [Bounds and fallback](gallery.json) | PASS · native |
| Settings/lifecycle | Dashboard Save/Apply exercised in offline fixture, migration defaults, incompatible combinations rejected, resource disposal tested, and live fixture restored WebGL once with the same receiver. Native shader errors were empty, with only the deliberate context loss during recovery. [Tests](regression.log.txt) · [Live trace](quick-cinematic.jsonl) | PASS |
| Performance | p95 increase 1.0 ms within the prespecified 3 ms tolerance. Fixed-pose load increased by 1 draw, 8 triangles and 12 submitted sprites. [Budget](budget.md) · [Bench summary](performance.json) | PASS · Intel UHD |
| SA / Owner | SA integration and art review pending. Owner combined PR31/PR32/C1, real room, named gTTS listening, OBS/Studio, RTX and long soak remain separate. | PENDING |

## Matched C1 OFF and ON pairs

Each pair uses the same route pose, event time, gold look and seed 9. The separate moving-overlay screenshots come from the Dashboard-applied all-on settings.

| Cinematic composition | PR #32 | C1 all on | Moving Overlay |
| --- | --- | --- | --- |
| HERO_WIDE | [OFF](baseline-HERO_WIDE.png) | [ON](all-on-HERO_WIDE.png) | [Frame](HERO_WIDE.png) |
| COMMUNITY | [OFF](baseline-COMMUNITY.png) | [ON](all-on-COMMUNITY.png) | [Frame](COMMUNITY.png) |
| LOW_WATER_KOI | [OFF](baseline-LOW_WATER_KOI.png) | [ON](all-on-LOW_WATER_KOI.png) | [Frame](LOW_WATER_KOI.png) |
| AERIAL_RING | [OFF](baseline-AERIAL_RING.png) | [ON](all-on-AERIAL_RING.png) | [Frame](AERIAL_RING.png) |
| UNDER_TREE_GOLD | [OFF](baseline-UNDER_TREE_GOLD.png) | [ON](all-on-UNDER_TREE_GOLD.png) | [Frame](UNDER_TREE_GOLD.png) |
| FAR_ATMOSPHERE | [OFF](baseline-FAR_ATMOSPHERE.png) | [ON](all-on-FAR_ATMOSPHERE.png) | [Frame](FAR_ATMOSPHERE.png) |

Two complete 68 s cycles, **137.0865 s** of advancing route time. FFprobe reports **142.495 s**, H.264, 720×1280. The continuous clip captures the rendered canvas. Separate screenshots and trace verify the HTML nameplate during gifts. [Video](quality-overlay.mp4) · [Native receipt](native-cinematic.jsonl) · [Raw trajectory](native-cinematic-idle-frames.jsonl) · [Gift frames](quick-cinematic-live-frames.jsonl) · [Audio marks](audio-marks.json)

## Matched performance without encoder

Four windows of five fixed route poses, ordered baseline → candidate → candidate → baseline. Scene effects continue animating during each window. Values are end-to-end frame intervals, not GPU-only timings.

| Measure | Exact PR #32 | C1 all on |
| --- | ---: | ---: |
| p50 / p95 / p99, ms | 20.5 / 23.9 / 28.9 | 21.2 / 24.9 / 27.6 |
| Draw calls | 75–141 | 76–142 |
| Triangles including existing passes | 775,186–1,597,878 | 775,194–1,597,886 |
| Submitted points | 405 | 417 |
| Renderer main-thread time, CDP | 26.87% | 25.85% |
| End-of-window JS heap, MB | 13.6–38.0 | 12.8–38.7 |

GPU timing and per-process VRAM were unavailable in the collected browser telemetry. Measurements include browser and Windows scheduling variability. [Raw samples](benchmark.json) · [Per-pose metrics](performance.json)

## Receipts and iterations

- Commands executed were `npm.cmd ci` for Viewer and Gateway, the six staging scripts, Viewer `npm.cmd run build`, both package `npm.cmd test` commands, `npm.cmd start` and `npm.cmd run capture:p10b2`. Startup returned HTTP 200 on both pages and Gateway status/settings while offline. **118 Viewer and 34 Gateway tests passed**. The Viewer build passed with the existing Vite chunk-size warning. [Staging](staging.log.txt) · [Build](viewer-build.log.txt) · [Regression](regression.log.txt) · [Offline startup](local-startup.json)
- Edge via Playwright/Vite produced the captures. FFmpeg encoded the video and FFprobe verified dimensions/duration. Node and Python/Pillow checked trace and pixels. The first comparison included variable asset load times and was corrected to compare asset identity. The first shader compile identified the GLSL reserved word `patch`, renamed to `mistUv`. The first mountain A/B was pixel-identical because of occlusion. Raycast placement and a bank-facing inspection pose resolved that issue. All published metrics and media use the validated build.
- [Evidence bytes and SHA-256](sha256.json) refer to Git blobs. Windows line ending conversion can change local text file bytes. Runtime assets are listed separately in [asset-layout.json](asset-layout.json).

Cost 0 VND. Request SA review of the scoped C1 candidate.

`P10C1_CELESTIAL_SKY_SA_REVIEW_REQUIRED`
