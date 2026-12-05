# CODEX28 · OBS primary / Preview mirror

Frozen PR33 R2 `7dc9fa871100b58e3efd59b9acf07c5816abca79`. Native runtime execution `8b8ec1cfc6358a535a3d468e00000a0f727ec533`. [Task and Owner simplicity override](https://github.com/nguyenbui5701/OnlinePagodaVer2/blob/336c0d0f80f775a8cdd52e531f34089b0bccee68/Task/CODEX_28_P10C2_OBS_PRIMARY_MIRROR_HOTFIX.md)

| Finding | Action and evidence | Status |
| --- | --- | --- |
| Second receiver stays empty | Exact PR33 HTTP reproduced 204/200 for the first attach/poll and 409 for the second, in both launch orders. C2 synchronizes the losing window through read-only presentation. [Baseline](baseline-http.jsonl) · [Candidate](native.jsonl) | PASS · local |
| OBS priority and no LIVE preemption | Existing URL tries OBS Browser Source's permission-level callback. Explicit `?role=primary` is available as a one-time designation. Chrome-first swaps offline only. A late capture sees the active session as a mirror while the original owner and launch count stay unchanged. Expired owner abandons unconfirmed data with the existing uncertainty flag. [Native receipt](native.jsonl) · [Unit/HTTP tests](focused-tests.log.txt) | PASS · simulated OBS role |
| Names, gift, camera and one audio output | Native WebGL 720×1280 in isolated Edge contexts on 5299/5304. The Preview reload picked up existing A, B and C occupied seats after joining, and A → B → C Gift Focus matched donor, seat and camera in both views. Final gift ACK 7/7, empty names after disconnect, offline Apply at revision 3. Preview sent zero attach, poll/ACK, presentation or voice requests. Web Audio PCM was nonzero on primary, absent in Preview, and Master OFF zeroed primary PCM. [Primary PNG](primary.png) · [Mirror PNG](mirror.png) · [Native log](native.jsonl) | PASS · controlled fixture |
| Local boundaries and resource caps | Same exact loopback Host/Origin scope, bounded POST only, frame schema and size limit, separate delivery/presentation rate buckets. Owner-only publish with stream, revision and increasing sequence checks. Latest frame only, ephemeral, expiry 2.5 seconds. 294 publish requests over 31.126 seconds, max request body 1,553 bytes. [Budget](budget.txt) · [Tests](focused-tests.log.txt) | PASS · scoped |
| Build and operation | 27 Gateway tests, 21 Viewer tests and Viewer build exit zero. Offline PowerShell launcher returned 200 from Dashboard, Overlay and Gateway routes. [Build](build.log.txt) · [Launcher](launcher.json) · [Windows runbook](../../P10C2.md) | PASS |
| GPU/capture | Physical OBS/Chrome and real CEF behavior were unavailable in this environment. Both views are QUALITY and need their own GPU draw. Live named speech was not exercised with a real provider. | PENDING · Owner |

## Short render measurements

On Intel UHD via ANGLE D3D11 without encoder, exact PR33 single-overlay idle p95 was **27.9 ms**, C2 primary alone with three occupied seats was **28.0 ms**, and C2 with one simultaneous Preview was **69.5 ms** over a 2.8 s window. The samples use the same quality and scene config with different phases/occupancy. They are short local observations, so C2 multi-view performance remains **PARTIAL** on this hardware. The earlier three-window trial gave 90.5 ms before the Preview cadence cap. The current Preview draws at up to about 16 Hz. The capture remains on its original renderer cadence. Primary heap in the PR33 single-overlay run was 27.2 MB, and paired CPU/heap/VRAM was not collected. [Exact parent idle trace](parent-perf/perf-cinematic.jsonl) · [Candidate](native.jsonl) · [Earlier provisional run](provisional.jsonl)

The running Preview receives a bounded view of the latest visible state. Its FX particles and camera interpolation can differ by presentation time. It has no scheduler or audio. An OBS source that joins after Chrome owns an active session displays the mirrored scene and the existing primary keeps the audio. Recovery from a lost active primary can require reconnecting the LIVE session to protect gift delivery semantics.

## Commands

- `npm.cmd ci` for Viewer and Gateway, then Viewer `npm.cmd run build` with `V2_VIEWER_PORT=5299`, `V2_GATEWAY_PORT=5304`.
- `node scripts/evidence-overlay-mirror.mjs` from Viewer with the same env. Edge is used by default, with two independent browser contexts and an injected OBS API callback. No external LIVE or gTTS provider is contacted.
- `node --test` on the affected Gateway/Viewer files listed in [the receipt](focused-tests.log.txt).
- PowerShell `Start-P10C2.ps1` and loopback HTTP checks. No package reinstall needed on subsequent launches.
- `node scripts/evidence-cinematic-rotation.mjs perf` from exact PR33 Viewer for the short idle reference. Prior artwork and cinematic evidence retained.

[Git blob sizes and SHA-256](sha256.json). Cost 0 VND. Request SA review. STOP `P10C2_OBS_PRIMARY_MIRROR_SA_REVIEW_REQUIRED`.
