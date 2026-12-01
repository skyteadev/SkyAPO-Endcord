# Installation

The stable Endcord URL installer address is:

`https://skyteadev.github.io/SkyAPO-Endcord/`

v0.2.0 is published at this URL. Deployment verification returned HTTP 200 for both `manifest.json` and `index.js`; the served `index.js` SHA-256 matches the manifest (`2dcbd32a0da8da71afffc224549cbfd7e4c08db7d12077a512954ba34dc8be19`).

To install, open **Settings → Endcord → Plugins → +** and enter the URL above. To update an existing install, keep the same URL, open the SkyAPO plugin menu and choose **Refetch**; do not choose **Clear data**. Endcord verifies the manifest entrypoint hash and the stable URL preserves plugin storage.

## Audio limitation

In Endcord Official, the plugin is settings-only for audio: there is no supported outgoing PCM callback exposed to URL plugins at target commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9`. Microphone controls remain unavailable without a compatible supported native host API. Synthetic tests do not verify device audio processing.

## Local build

Run `./BUILD.ps1` using PowerShell, Node.js and JDK 17+. It runs plugin tests and synthetic Kotlin PCM tests, checks the manifest hash, and creates the URL plugin ZIP. See `TEST_RESULTS.md` for exact outcomes.
