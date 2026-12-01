# Test results — v0.2.0 candidate

| Check | Status | Evidence / scope |
|---|---|---|
| Plugin JavaScript syntax | PASS | `node --check index.js` |
| Plugin UI/storage/bridge fixtures | PASS | `node --test tests/plugin.test.cjs`: 27 passed, 0 failed. Fixtures test six sections, settings persistence, unavailable-host fallback, controls, presets, themes and forbidden feature/network checks; not a real Android renderer. |
| DSP/PCM/preset/WAV synthetic suite | PASS | `native/gradlew.bat testPcm --no-daemon --console=plain`: 38 passed, 0 failed, synthetic PCM only. Includes retained engine tests, mixer/effects, bounded output, queue, presets, WAV decode/mix, and PCM16 validation. |
| Synthetic DSP block benchmark | PASS (JVM only) | 0.682 ms for a 10 ms, 48 kHz PCM block on the current Windows JVM. Not an Android A31 benchmark. |
| URL plugin package | PASS | `BUILD.ps1` produced `dist/SkyAPO-EC-v0.2.0.zip`; exact entries `index.js`, `manifest.json`; ZIP entrypoint bytes match manifest hash. ZIP SHA-256 for this build: `c89825d31a16108eda7cba18c92b9adf892d97ff8e95b13445c2086f840f4c80`. |
| Entrypoint manifest hash | PASS | SHA-256 `2dcbd32a0da8da71afffc224549cbfd7e4c08db7d12077a512954ba34dc8be19` under the build's UTF-8/CRLF canonicalization. |
| Official Endcord audio API | BLOCKED | Source at `b7dfd7140bd12e620f8ef473c93bc740f3df05a9` exposes no supported outgoing PCM/native processing interface. The API grep against that commit returned no audio-capture/voice-processing symbols. |
| Experimental patched host/native adapter | UNVERIFIED | Not built in this run and not an Official API. No claim of app integration or transmitted audio is made. |
| Android runtime, permission, mute, PTT and disconnect | SKIP | No device/computer interaction. Synthetic unit cases test mixer gate behavior only; they do not validate Discord/Endcord runtime lifecycle. |
| Pages v0.2.0 deployment | PASS | Workflow [46596819692](https://github.com/skyteadev/SkyAPO-Endcord/actions/runs/46596819692) succeeded. Public `manifest.json` and `index.js` both returned HTTP 200; deployed version is `0.2.0`, and the served entrypoint SHA-256 matches the manifest: `2dcbd32a0da8da71afffc224549cbfd7e4c08db7d12077a512954ba34dc8be19`. |
| GitHub prerelease | PASS | [v0.2.0 Experimental](https://github.com/skyteadev/SkyAPO-Endcord/releases/tag/v0.2.0) is marked prerelease and contains the URL-plugin ZIP and `.sha256` sidecar. Downloaded ZIP SHA-256 `ddd415bcda12a0b67b5eb7cca24eb02d8facc5cc02c124b7649aabbebfcc18e2` matches the sidecar; ZIP contains exactly `manifest.json` and `index.js`. |

The suite verifies DSP math and package/UI fixtures. It does **not** establish that microphone audio is processed by Endcord Official.
