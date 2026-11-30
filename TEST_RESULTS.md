# Test results

| Check | Status | Evidence |
|---|---|---|
| Endcord URL manifest/entrypoint layout | PASS | Root `manifest.json` with `main: index.js`; URL loader appends these paths and validates SHA-256. |
| Manifest source hash | PASS | Compared UTF-8 bytes served by pinned raw GitHub commit `791cd7aa1f1d76f65bb25dd398c2a087295d9210` against manifest hash `cdbe21d1c02eed37a527d957e14ed6c311ebf8fcd4a3e47df57ec62d7824bc36`. |
| Local build and ZIP packaging | PASS | `BUILD.ps1` completed; Node syntax check, hosted-entry hash, exact ZIP members and ZIP entrypoint hash all pass. The ZIP SHA-256 is emitted in the generated `.sha256` sidecar. |
| Official Endcord installer | FAIL | Device reached the built-in `+` installer and showed the repository trust confirmation. After confirmation, Endcord displayed `Addons can only be installed from an https:// link`. Source was hosted at an HTTPS public GitHub raw URL; local HTTP inspection showed 200 and no redirect. The app rejected its fetched response in `requireAddonResponse`; plugin was not installed. |
| Plugin load and settings persistence | BLOCKED | The failed installation means these were not exercised. |
| GitHub Pages publication | PASS | Latest deploy workflow run #11 (`46392244182`, commit `5347a0b8eb2afa03c94606bdae36276934275435`) completed successfully, including `configure-pages`, build/hash verification, artifact upload, and deploy. Repository reports `https_enforced: true`. |
| Public Pages endpoints | PASS | `https://skyteadev.github.io/SkyAPO-Endcord/manifest.json` and `/index.js` both returned HTTP 200 without redirect. Served entrypoint hash `cdbe21d1c02eed37a527d957e14ed6c311ebf8fcd4a3e47df57ec62d7824bc36` equals the manifest hash. |
| Endcord install from GitHub Pages | UNVERIFIED | The prior phone attempt used raw.githubusercontent.com and was rejected by the existing response guard. Per the latest instruction, no further phone/Computer Use attempts were made. |
| Outgoing microphone PCM gain | UNSUPPORTED | Target URL plugin API has no PCM callback/native audio bridge. Not tested and not claimed. |
| Mute/PTT/call lifecycle with processing | UNSUPPORTED | Cannot be validated without an upstream PCM API; plugin does not touch these states. |

Synthetic PCM test results from the separate Kotlin DSP engine do not validate this JavaScript plugin or real microphone transmission.
