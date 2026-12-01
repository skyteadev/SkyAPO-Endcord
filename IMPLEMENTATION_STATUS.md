# Implementation status — v0.2.0 experimental

**PARTIAL.** The plugin UI, settings bridge contract and local synthetic PCM/DSP pipeline are implemented and pass their automated checks. Outgoing PCM processing is **not integrated with Endcord Official**.

## Verified in this workspace

- Endcord URL plugin entrypoint renders six sections and safely degrades when optional exports or the native host bridge are missing.
- Enable, bounded gain and DSP settings are persisted through the plugin storage fixture and forwarded only when the optional native bridge reports itself available.
- DSP, PCM16 conversion, bounded SPSC music buffer, presets, WAV decoding/mixing and regression cases pass synthetic tests.
- `BUILD.ps1` produces the URL-plugin ZIP and validates the manifest entrypoint SHA-256.

## Endcord Official blocker

At official target commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9`, the supported URL plugin APIs expose JavaScript plugin lifecycle, storage and UI facilities, but no outgoing PCM callback or supported native audio bridge. The committed API source also has no audio-capture/voice-processing API. Thus the official plugin can display capability status and saved preferences, but it cannot change microphone audio. Its audio controls remain disabled when the custom development API is absent.

A separate, uncommitted development worktree contains an experimental `AudioCaptureController` patch and native plugin adapter. That API is not in the target commit or Endcord Official, and this check did not build that patched host or validate a real call. It is not represented as a supported or installable production path.

For a safe supported integration, upstream would need an app-scoped outgoing PCM processor callback after the host's permission, mute and push-to-talk gates and before encoding, plus format metadata, call/disconnect lifecycle, bounded real-time buffer semantics, registration cleanup, and an explicit enable/disable contract. The callback must retain host control over permission and transmission state.

## Feature availability

- **Implemented and tested synthetically:** microphone DSP engine; gain and bounded output; effects in the existing engine; PCM ring buffer; preset catalog; WAV PCM/float decode and synthetic mixing; plugin settings/controls and fallbacks.
- **Not connected to Endcord Official audio:** all microphone PCM processing and outgoing transmission.
- **Disabled or unavailable in the official plugin UI:** local file picker/playback/mixing, HTTPS audio playback and monitoring. Decoder-related code is not a user-connected Endcord feature.
- **Unverified:** Android rendering, codec support on the target device, custom host API build, actual audio callback behavior, transmitted call audio, mute/PTT/disconnect behavior, Android latency and CPU usage.
- **Removed:** Tab Capture.

No phone interaction, audio recording, permission bypass, credential access or system-wide audio modification was performed.
