# PR #33 · R1 enhanced root mist

Reviewed PR #33 HEAD `678704a59fc71b7722ca6248131f5fc2d5684eda`. Frozen PR #32 parent `0170657c8798ef022c33c9ff882dfcd272ee1ab2`. Runtime execution `9bb244fa544b948b15a8fdc32fabca25f3eb5b12`. [SA R1](https://github.com/nguyenbui5701/OnlinePagodaVer2/pull/33#pullrequestreview-6113092911)

| SA finding | Action and evidence | Gate |
| --- | --- | --- |
| P1-03 · Thin, isolated wisps | Six denser inner and six softer outer wisps overlap. Layered elliptical cores and skirts increase perceived volume while keeping mist near the roots. Slow radial and lateral components disperse the outer edge without spawning new particles. [Budget and old envelope](budget.md) | PASS · local evidence, visual acceptance pending |
| P0 · Keep existing visuals and gift readability | Existing is pixel-identical at both matched poses. Lighting, asset and lotus layout receipts match. The baseline root/far-bank Points and 0.52 gift multiplier are unchanged. On the running Overlay, the rendered gift request, actor, seat and nameplate all match, ACK 5/5. [Gift screenshot](gift-root-nameplate.png) · [Fixture receipt](quick-cinematic.jsonl) | PASS · fixture |
| Runtime limits | 33 mist points total in B9, 12 enhanced in the same draw. Matched resource counters are identical. Overall p95 rose 0.1 ms, within the 3 ms tolerance. [Performance and runtime verification](results.json) | PASS · Intel UHD |
| Handoff | Viewer build and focused tests passed. SA re-review and combined Owner review remain pending. | PENDING · SA / Owner |

## Matched native comparison

Edge native WebGL, QUALITY, 720×1280, seed 9, R18a, Gold, lush B9. Every row uses identical pose, animation time, golden lighting and exposure. The two variants are compared separately against Existing. Pixel figures count pixels where at least one RGB channel differs from Existing by more than four on the 0–255 scale. They quantify area affected by mist, not artistic density.

| Pose and animation time | Existing | Reviewed PR #33 | Refined |
| --- | --- | --- | --- |
| HERO_WIDE · 0 s | [Existing](existing-HERO_WIDE.png) | [Reviewed](reviewed-HERO_WIDE.png) · 4,581 px | [Refined](refined-HERO_WIDE.png) · 10,890 px |
| UNDER_TREE_GOLD · 49 s | [Existing](existing-UNDER_TREE_GOLD.png) | [Reviewed](reviewed-UNDER_TREE_GOLD.png) · 5,626 px | [Refined](refined-UNDER_TREE_GOLD.png) · 10,237 px |

[Pixel receipt](pixel-receipt.json) · [Matched render details](compare.json) · [Runtime clip](root-mist-motion.mp4) · [Motion trace](video.json). FFprobe reports 16.625 seconds, H.264, 720×1280. The video uses the moving Viewer route. The separate gift PNG captures the HTML nameplate and lotus seat after the renderer confirmed focus at phase 52.4277 s. The Dashboard label is now **Tăng cường** with the existing `enhanced` enum.

## Performance

Reviewed → refined → refined → reviewed using two fixed native camera windows per run, encoder off. Frame intervals include the browser/Windows scheduler. Intel UHD through ANGLE/D3D11. Per-process VRAM and GPU-only frame time were unavailable.

| Metric | Reviewed | Refined |
| --- | ---: | ---: |
| Frame p50 / p95 / p99 · ms | 24.3 / 27.6 / 32.8 | 23.8 / 27.7 / 34.8 |
| HERO_WIDE p95 · ms | 28.1 | 30.6 |
| UNDER_TREE_GOLD p95 · ms | 26.8 | 24.7 |
| Submitted points | 417 | 417 |

[Raw benchmark](perf.json) · [Budget](budget.md). Shader sprite coverage ceiling increased within the existing draw to let the lobes overlap. The local result covers two views and one GPU. RTX, OBS/Studio and actual LIVE remain separate Owner checks.

## Reproduce

Build the reviewed detached worktree and candidate using the existing staged assets. The new runner assumes the reviewed detached worktree is a sibling named `.p10c1-r1-base`, or set `C1_R1_BASE_VIEWER` to its Viewer directory. Use installed Edge, FFmpeg and FFprobe. Commands run from `apps/v2-viewer` on Windows.

```powershell
npm.cmd run build
node --test --test-name-pattern='enhanced root mist|FX includes seat emitters' test/celestial.test.ts test/environment-b9.test.ts
node scripts/evidence-root-mist-r1.mjs compare
node scripts/evidence-root-mist-r1.mjs video
node scripts/evidence-root-mist-r1.mjs perf
$env:C0_OUTPUT = (Resolve-Path '../../packages/v2-live-gateway/evidence/p10c1/r1').Path
$env:C1_CELESTIAL = 'full'
node scripts/evidence-cinematic-rotation.mjs quick --root-mist-gift
```

[Viewer build](viewer-build.log.txt) · [Focused test log](regression.log.txt) · [SHA-256 and bytes](sha256.json) · [Windows runbook](../../../P10C1.md).

Request SA re-review of P1-03. Cost 0 VND.

`P10C1_CELESTIAL_SKY_SA_REVIEW_REQUIRED`
