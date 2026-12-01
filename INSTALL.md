# Installation

The stable Endcord URL installer address is:

`https://skyteadev.github.io/SkyAPO-Endcord/`

The locally built v0.2.0 package is `dist/SkyAPO-EC-v0.2.0.zip`. This workspace run did not publish it, so the public URL may still serve the prior release. Do not infer v0.2.0 deployment from the local ZIP.

When the release has been published, install/update through **Settings → Endcord → Plugins → +** and enter the URL above. Keep the URL identity when updating so plugin storage remains associated. Endcord verifies the manifest entrypoint hash.

## Audio limitation

In Endcord Official, the plugin is settings-only for audio: there is no supported outgoing PCM callback exposed to URL plugins at target commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9`. Microphone controls remain unavailable without a compatible supported native host API. Synthetic tests do not verify device audio processing.

## Local build

Run `./BUILD.ps1` using PowerShell, Node.js and JDK 17+. It runs plugin tests and synthetic Kotlin PCM tests, checks the manifest hash, and creates the URL plugin ZIP. See `TEST_RESULTS.md` for exact outcomes.
