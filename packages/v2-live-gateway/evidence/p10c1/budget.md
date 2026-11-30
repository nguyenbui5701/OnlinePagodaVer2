# C1 budget and exact PR32 audit

Base 0170657c8798ef022c33c9ff882dfcd272ee1ab2. Compare at QUALITY, R18a, gold, lush, B9, rings, rich, cinematic, seed 9, 720×1280.

- Analytic sky stays one draw at render order 100, far depth with depth writes off. Water remains at 101 for B9. Celestial uses no new textures, one static star sample, and one optional moon/hemi-light evaluation per sky pixel.
- B9 root/far-bank baseline uses 21 points, cap 150 px, with 0.52 gift attenuation. Enhanced root adds at most 12 points to the same draw, with tighter sprite caps than the baseline. Far-bank samples are carried through.
- Mountain mist uses 2–4 analytical quads in one mesh/draw, at most eight triangles, no texture, no shadows, no reflections, and bounds anchored to verified terrain.
- A/B target no more than one extra draw, eight triangles and 12 points. Investigate frame p95 increase over max(3 ms, 10% of baseline) on matching hardware with encoder off. Repeated frame timing varies with GPU scheduling. Owner GPU/capture gates are separate.
