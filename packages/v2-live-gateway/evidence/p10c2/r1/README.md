# PR34 R1 · Preview rendering and launcher voice discovery

Reviewed PR34 `77bc410f0e28faff51faf941fe9c57b3907a5ac9`. Runtime/build execution `2328ef636a319632cb2b5f306d816a4a2cbb6875`. Frozen PR33 parent `7dc9fa871100b58e3efd59b9acf07c5816abca79`. [SA R1](https://github.com/nguyenbui5701/OnlinePagodaVer2/pull/34#pullrequestreview-6203975485)

## Preview

The Preview retains the same scene and 720×1280 display footprint. Its drawing buffer is 360×640 and its visible cadence is capped at approximately 8 FPS. A hidden Preview cancels browser draws and resumes with the latest mirrored frame on return. The capture authority remains 720×1280 at its existing cadence. Direct Chrome applies the lighter profile when it is following another authority. The profile returns to full resolution if it later takes authority.

Native Edge WebGL with an OBS-role fixture on Owner ports 5299/5304. Three 3.7 s observation windows on the same machine, unchanged QUALITY scene and continuous route. Native Preview visibility was confirmed by Chromium. Capture frames remained available throughout.

| Preview | Preview draws | Capture frame p95 |
| --- | ---: | ---: |
| Visible | 30 | 55.5 ms |
| Hidden | 0 | 35.0 ms |
| Visible again | 29 | 41.8 ms |

The Preview draws 75% fewer framebuffer pixels per frame. The p95 values are short checks on the shared Intel UHD GPU and use different route phases. They do not establish a hardware capture target. Physical OBS/CEF validation remains pending. The two earlier harness attempts could not switch the browser to a native hidden state. The final capture used native Edge CDP with Playwright focus emulation suppressed. [Native samples](preview-budget.jsonl)

## Launcher

The single Windows launcher checks the existing documented venv under LocalAppData or the historical TEMP install, active venv, repository venv or Python on PATH. It checks the pinned gTTS package locally and runs the existing FFmpeg filter on synthesized PCM. A configured interpreter or FFmpeg path takes precedence. Explicit gTTS disable and the Dashboard audio settings are preserved. If dependencies are available, the launcher passes them to Gateway. If discovery fails, it starts Gateway with generic thanks available. No packages are installed by discovery. A checkout change triggers a Viewer rebuild on startup.

Tests covered the documented venv with a WinGet FFmpeg path, invalid overrides and disabled configuration. A local isolated venv with real gTTS 2.5.4 and installed FFmpeg returned READY with no default interpreter override. Launcher HTTP smoke passed with installed dependencies and with generic fallback. No gTTS provider or real LIVE room was contacted. [Dependency receipts](voice-probes.jsonl) · [Launcher smoke](launcher-smoke.jsonl)

Viewer build exit 0, two focused tests pass. Earlier synchronization, gift, ACK and visual receipts were preserved. Run the focused native check with `node scripts/evidence-overlay-mirror.mjs --preview-budget` from the built Viewer, setting `V2_VIEWER_PORT=5299` and `V2_GATEWAY_PORT=5304` for the harness. Normal operation uses the [Windows launcher](../../../P10C2.md) with no extra commands.

[Build](build.log.txt) · [Focused tests](focused-tests.log.txt) · [SHA-256 and byte counts](sha256.json). Cost 0 VND. Request SA review. STOP `P10C2_OBS_PRIMARY_MIRROR_SA_REVIEW_REQUIRED`.
