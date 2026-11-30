# SkyAPO-EC Mic Gain — EXPERIMENTAL

Endcord Vendetta URL plugin, installed from **Settings → Plugins → +**.

## Current capability

This experimental release provides a persistent enable preference and −12…+12 dB gain control using Endcord's exposed plugin UI and storage APIs. **It does not process microphone audio.** The official Endcord JavaScript plugin API at target commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9` exposes no outgoing PCM/audio-processing callback, and the supported URL plugin sandbox exposes no native audio bridge. The UI states this in the plugin settings. No microphone permission is requested.

Do not interpret saved values as active gain. Actual microphone processing requires an upstream, app-scoped outgoing PCM processor callback, invoked only after permission, mute and push-to-talk gates, and tied to call lifecycle.

## Install

In Endcord: **Settings → Endcord → Plugins → +**, then enter:

`https://raw.githubusercontent.com/skyteadev/SkyAPO-Endcord/791cd7aa1f1d76f65bb25dd398c2a087295d9210/`

Endcord fetches `manifest.json` and the manifest's `index.js`; the manifest SHA-256 is verified by Endcord. The URL above pins the source revision used for the device install attempt. Source updates can be reviewed before applying in Endcord's plugin UI.

## Build and checks

Requires PowerShell 7+ and Node.js 20+. Run `./BUILD.ps1`. The script verifies manifest hash and creates `dist/SkyAPO-EC-v0.1.0.zip`, containing exactly the URL-plugin root files. GitHub Actions runs the same checks and attaches the ZIP to tagged releases.

This repository deliberately contains no APK, DEX or native hook.

