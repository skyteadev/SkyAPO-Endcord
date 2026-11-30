# SkyAPO-EC Mic Gain — EXPERIMENTAL v0.1.1

Endcord Vendetta URL plugin, installed from **Settings → Plugins → +**.

## Current capability

This experimental release provides a persistent enable preference, a bounded −12…+12 dB saved gain preference, and reset control using Endcord's exposed React Native and storage APIs. **It does not process microphone audio.** The official Endcord JavaScript plugin API at target commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9` exposes no outgoing PCM/audio-processing callback, and the supported URL plugin sandbox exposes no native audio bridge. The UI states this in the plugin settings. No microphone permission is requested.

Do not interpret saved values as active gain. Actual microphone processing requires an upstream, app-scoped outgoing PCM processor callback, invoked only after permission, mute and push-to-talk gates, and tied to call lifecycle.

## Install

In Endcord: **Settings → Endcord → Plugins → +**, then enter:

`https://skyteadev.github.io/SkyAPO-Endcord/`

This is the live HTTPS URL-plugin directory. Its `manifest.json` and `index.js` endpoints return HTTP 200, and the served entrypoint SHA-256 matches the manifest. The user reports v0.1.0 installed and enabled, but its settings crashed. v0.1.1 fixes the settings component compatibility issue and passes simulated API-fixture tests; the new settings screen still needs the user's Android re-test. The release remains experimental and does not process microphone PCM.

### Update an existing installation

Keep the same plugin URL. In **Settings → Endcord → Plugins**, open the SkyAPO-EC info menu and choose **Refetch**. Endcord fetches the updated manifest/entrypoint and reloads the enabled plugin. Then open its settings again. Do not choose **Clear data**; the preferences are stored by the plugin URL.

## Build and checks

Requires PowerShell 7+ and Node.js 20+. Run `./BUILD.ps1`. It runs the compatibility tests, verifies the exact hosted entrypoint SHA-256, and creates `dist/SkyAPO-EC-v0.1.1.zip`, containing exactly the URL-plugin root files. GitHub Actions runs the same checks, deploys the URL files to Pages, and attaches the ZIP to tagged releases.

This repository deliberately contains no APK, DEX or native hook.
