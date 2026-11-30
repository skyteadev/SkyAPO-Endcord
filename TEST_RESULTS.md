# Test results

| Check | Status | Evidence |
|---|---|---|
| Endcord URL manifest/entrypoint layout | PASS | Root `manifest.json` with `main: index.js`; URL loader appends these paths and validates SHA-256. |
| Manifest source hash | PENDING | Run `BUILD.ps1` after editing source; this must pass before install. |
| ZIP packaging | PENDING | Run `BUILD.ps1`; ZIP contains only URL plugin files. |
| Plugin install/load on official Endcord | PENDING | Must be exercised through the built-in `+` installer on device. |
| Settings persistence | PENDING | Change controls, navigate away/reopen settings, then restart app and verify values. |
| Outgoing microphone PCM gain | UNSUPPORTED | Target URL plugin API has no PCM callback/native audio bridge. Not tested and not claimed. |
| Mute/PTT/call lifecycle with processing | UNSUPPORTED | Cannot be validated without an upstream PCM API; plugin does not touch these states. |

Synthetic PCM test results from the separate Kotlin DSP engine do not validate this JavaScript plugin or real microphone transmission.

