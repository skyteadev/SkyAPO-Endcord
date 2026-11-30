# Implementation status — v0.1.1 experimental

**PARTIAL.** The settings crash has been repaired in source and passes 20 simulated compatibility tests. Android verification of v0.1.1 remains with the user. Outgoing microphone PCM processing is not implemented.

## Settings crash repair

The v0.1.0 code used `Forms.FormText`, `Forms.FormSwitchRow`, and `Forms.FormSliderRow` without checking those nested values. At the target commit, Endcord exposes `Forms` as a lazy Metro module resolved by `Form` and `FormSection`; it does not guarantee every nested property. The reported React error is consistent with an undefined nested component. The error message did not identify which exact member was undefined, so this report does not guess one.

v0.1.1 removes all nested Form dependencies. It builds settings from Endcord's React and React Native exports, validates component types before creating elements, falls back from optional Switch/Pressable/ScrollView exports, and returns safely with diagnostics if required primitives are missing. Preferences use the provided `vendetta.plugin.storage` object. The screen has an enable preference, a −12…+12 dB stepper, reset action, backend status, and light/dark colors. Stored gain remains a preference only.

## Audio boundary

At `b7dfd7140bd12e620f8ef473c93bc740f3df05a9`, `bundle/src/core/vendetta/api.tsx` exposes plugin storage, React Native/UI, patching and Metro helpers, but no outgoing PCM callback or native audio bridge. `bundle/src/core/vendetta/plugins.ts` evaluates URL plugin JS and manages lifecycle; it does not expose host audio processing. No supported API was found.

The minimum upstream requirement for real gain is a documented app-scoped outgoing PCM processor API with format/rate/channel metadata, bounded synchronous processing, lifecycle-safe unregister, and host enforcement of permission, mute, push-to-talk and call state.

The existing Kotlin DSP files and 18 synthetic tests remain unchanged in the separate `SkyAPO-EC-v0.1.0` source project. They are not called by this URL plugin and are not represented as microphone processing.

## Distribution and verification

- Plugin version: `0.1.1`, marked **EXPERIMENTAL**.
- Stable install/update URL: `https://skyteadev.github.io/SkyAPO-Endcord/`.
- GitHub Actions runs compatibility tests, hash/ZIP checks, Pages deploys and tagged release packaging.
- User reported v0.1.0 install/register/enable succeeded but settings crashed. v0.1.1 is not yet manually tested on Android.
- No audio capture, microphone permission request, credentials, telemetry, APK changes, or security bypass is included.
