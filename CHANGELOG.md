# Changelog

## 0.2.0 — Experimental

- Port the Sky Mic Gain settings experience into six guarded Endcord settings sections.
- Add the existing synthetic Kotlin DSP engine, bounded PCM/music buffer, safe presets and WAV decoder tests.
- Keep unsupported official-host audio processing, music selection/playback and monitoring clearly unavailable.
- Remove Tab Capture.
- Preserve the stable Pages URL and package the official URL-plugin format only (`manifest.json` and `index.js`).
- Release remains experimental: Endcord Official does not expose an outgoing PCM processing callback.

## 0.1.1 — Experimental

- Fix plugin settings crash by removing unverified nested `Forms.*` components.
- Rebuild the settings page using verified Endcord-exposed React and React Native APIs.
- Add component guards and safe fallbacks for `Switch`, `Pressable`, `ScrollView`, persistent storage, and missing React Native primitives.
- Add persistent preference controls, bounded gain stepper, reset action, diagnostics, and light/dark colors.
- Add automated compatibility tests based on the Vendetta object exposed at Endcord commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9`.
- Keep the public GitHub Pages plugin URL unchanged so installed copies can use Endcord's **Refetch** update action.
- Keep microphone processing explicitly unavailable; no audio capture or modification was added.
