# Test results

| Check | Status | Evidence |
|---|---|---|
| Endcord URL manifest/entrypoint layout | PASS | Root `manifest.json` with `main: index.js`; URL loader appends these paths and validates SHA-256. |
| Manifest source hash | PASS | Compared UTF-8 bytes served by pinned raw GitHub commit `791cd7aa1f1d76f65bb25dd398c2a087295d9210` against manifest hash `cdbe21d1c02eed37a527d957e14ed6c311ebf8fcd4a3e47df57ec62d7824bc36`. |
| Local build and ZIP packaging | PASS | `BUILD.ps1` completed; hosted-entry hash verified; ZIP expanded to root `manifest.json` and `index.js`; ZIP entrypoint hash matches manifest. Latest ZIP SHA-256: `3e1621e9fb5856c77b703080bc5ed4e7b03a4d2f2b57636f3efd7dfb46609296` (ZIP timestamps vary between builds). |
| Official Endcord installer | FAIL | Device reached the built-in `+` installer and showed the repository trust confirmation. After confirmation, Endcord displayed `Addons can only be installed from an https:// link`. Source was hosted at an HTTPS public GitHub raw URL; local HTTP inspection showed 200 and no redirect. The app rejected its fetched response in `requireAddonResponse`; plugin was not installed. |
| Plugin load and settings persistence | BLOCKED | The failed installation means these were not exercised. |
| Outgoing microphone PCM gain | UNSUPPORTED | Target URL plugin API has no PCM callback/native audio bridge. Not tested and not claimed. |
| Mute/PTT/call lifecycle with processing | UNSUPPORTED | Cannot be validated without an upstream PCM API; plugin does not touch these states. |

Synthetic PCM test results from the separate Kotlin DSP engine do not validate this JavaScript plugin or real microphone transmission.

