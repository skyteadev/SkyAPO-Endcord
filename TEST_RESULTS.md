# Test results — v0.1.1 candidate

| Check | Status | Result |
|---|---|---|
| Endcord API audit | PASS | Reviewed the exact `b7dfd7140bd12e620f8ef473c93bc740f3df05a9` implementation: Vendetta bootstrap/eval, settings registration, plugin lifecycle, storage, React/React Native exports, Forms resolver, URL manifest/update path. |
| v0.1.0 settings crash cause | CONFIRMED AT API BOUNDARY | Old plugin passed nested `Forms.FormText`, `Forms.FormSwitchRow`, `Forms.FormSliderRow` directly to React. The API resolves `Forms` by the `Form` and `FormSection` exports only; those nested exports were not validated. The provided error does not identify which individual element was undefined. |
| JavaScript compatibility suite | PASS | `node --test tests/plugin.test.cjs`: **20 passed, 0 failed**. Covers plugin evaluation/default export, lifecycle, settings tree, light/dark theme, missing/lazy native exports, storage, enable toggle, gain boundaries, reset, persisted values, update URL continuity, manifest hash and forbidden audio/network API use. Uses an Endcord API fixture; it is not a real Android renderer. |
| Original Kotlin DSP suite | PASS | Recompiled the unchanged `Pcm16Gain.kt`, `SkyMixer.kt`, and `Test.kt` into a temporary output directory: **18 synthetic PCM tests passed**. This does not prove app audio integration. |
| Build and distribution ZIP | PASS | `BUILD.ps1`: JavaScript syntax, all 20 tests, manifest hash, exact ZIP members and ZIP entrypoint hash passed. ZIP: `dist/SkyAPO-EC-v0.1.1.zip`; build emits its SHA-256 sidecar (ZIP timestamps vary by build). |
| v0.1.0 Android result | USER-REPORTED | Installation, registration and enabling succeeded; opening settings failed with the invalid React element error. |
| v0.1.1 Android settings | UNVERIFIED | No phone or Computer Use was performed. Manual testing is left to the user. |
| GitHub Pages v0.1.0 | PASS | Pages and public endpoints had previously returned HTTP 200; deployed JS matched its manifest. The v0.1.1 commit will redeploy via Actions; verify the new run/endpoints before calling it published. |
| Outgoing mic PCM processing | NOT IMPLEMENTED | Official URL plugin API exposes no PCM callback or native audio bridge. No transmitted audio change is claimed. |
| Mute/PTT/call lifecycle with processing | NOT TESTED | There is no supported processing callback to validate. Existing Endcord/Discord controls are untouched. |

The 18 synthetic Kotlin checks verify DSP math only. The 20 JavaScript fixture tests verify plugin/settings compatibility only. Neither test group demonstrates microphone transmission.
