# Implementation status

**PARTIAL — installable settings-only plugin source; no microphone processing.**

The plugin uses Endcord's Vendetta-style URL loader, `vendetta.plugin.storage` for persistent preferences, and its exposed `Forms.FormSwitchRow` / `Forms.FormSliderRow` components. Its settings clearly report that the backend is unavailable. No audio capture, microphone permission, call interception, credential access, telemetry or native component is included.

The exact blocker is the official target API surface: `bundle/src/core/vendetta/api.tsx` exposes plugin storage, UI, patching, Metro lookup and general utilities, but no audio/PCM interface. `bundle/src/core/vendetta/plugins.ts` evaluates remote plugin JS and its loader API provides no native audio bridge. The previous experimental API 1.2.2 hook is a custom host change and is intentionally not used by this official URL plugin.

Upstream support needed for real gain: documented, app-scoped outgoing PCM processor registration with sample format/rate/channel metadata, bounded synchronous frame mutation, lifecycle-safe unregister, and host-side enforcement of permission, mute, PTT and call state around processing. Without that API, an external URL plugin cannot safely or legitimately affect outgoing audio.

This is not a working Mic Gain MVP yet. A successful UI load or synthetic PCM test must not be described as transmitted microphone gain.

