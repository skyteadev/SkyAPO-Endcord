# SkyAPO-EC — EXPERIMENTAL v0.2.0

SkyAPO-EC ports portions of the Sky Mic Gain browser extension to Endcord's URL-plugin UI. Tab Capture is removed.

## Honest audio status

**Endcord Official does not expose an outgoing PCM processing callback to URL plugins at target commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9`.** The plugin cannot currently alter microphone audio in Endcord Official. The UI reports the missing backend and disables processing controls when the optional native API is absent. The separately edited development-host API is experimental and is not Endcord Official or a verified phone installation.

The Kotlin DSP, buffer, preset and WAV components pass synthetic PCM tests. That verifies the processing code in isolation, not microphone transmission, Android device performance or voice-call behavior. See [TEST_RESULTS.md](TEST_RESULTS.md) and [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md).

## Current state

- The URL plugin settings UI has Overview, Microphone, Music, Master, Presets and Diagnostics sections, persistent preferences, safe component fallbacks, theme support and backend diagnostics.
- The synthetic Kotlin engine includes microphone/music processing and bounded output. The test suite covers effects, PCM buffers, presets and WAV decoding/mixing.
- Music selection/playback, HTTPS playback and local monitoring are unavailable in the Official URL-plugin flow and remain disabled in its UI.
- Presets and processing controls do not imply that Official Endcord is processing audio.

## Build

Run `./BUILD.ps1` from PowerShell. It syntax-checks and tests the JavaScript plugin, runs the synthetic Kotlin test task, verifies `manifest.json` against `index.js`, and creates `dist/SkyAPO-EC-v0.2.0.zip`.

The stable Pages directory URL remains `https://skyteadev.github.io/SkyAPO-Endcord/`. v0.2.0 is deployed there; both `manifest.json` and `index.js` returned HTTP 200, and the served entrypoint SHA-256 matches the manifest: `2dcbd32a0da8da71afffc224549cbfd7e4c08db7d12077a512954ba34dc8be19`. Manual update steps are in [INSTALL.md](INSTALL.md).

## License

Distributed under [GPL-3.0-only](LICENSE). See [NOTICE.md](NOTICE.md) for upstream attribution and provenance notes.
