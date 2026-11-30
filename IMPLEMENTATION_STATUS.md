# Implementation status

**BLOCKED/PARTIAL — published settings-only plugin source; device URL install rejected by Endcord response validation; no microphone processing.**

The plugin uses Endcord's Vendetta-style URL loader, `vendetta.plugin.storage` for persistent preferences, and its exposed `Forms.FormSwitchRow` / `Forms.FormSliderRow` components. Its settings clearly report that the backend is unavailable. No audio capture, microphone permission, call interception, credential access, telemetry or native component is included.

The exact blocker is the official target API surface: `bundle/src/core/vendetta/api.tsx` exposes plugin storage, UI, patching, Metro lookup and general utilities, but no audio/PCM interface. `bundle/src/core/vendetta/plugins.ts` evaluates remote plugin JS and its loader API provides no native audio bridge. The previous experimental API 1.2.2 hook is a custom host change and is intentionally not used by this official URL plugin.

Upstream support needed for real gain: documented, app-scoped outgoing PCM processor registration with sample format/rate/channel metadata, bounded synchronous frame mutation, lifecycle-safe unregister, and host-side enforcement of permission, mute, PTT and call state around processing. Without that API, an external URL plugin cannot safely or legitimately affect outgoing audio.

The source is published in `skyteadev/SkyAPO-Endcord` with automated build/release workflow configuration, and the raw hosted manifest/JS hash was verified. On the Galaxy A31, the official Endcord `+` installer reached the unverified source confirmation, but after confirmation reported `Addons can only be installed from an https:// link`. The app did not install the plugin, so settings load/persistence remain unverified. A local `Invoke-WebRequest` of the exact pinned HTTPS manifest returned 200 with no redirect, and the served JavaScript bytes match the manifest hash. The remaining device-specific blocker is the rejection of the response URL by Endcord's `requireAddonResponse` path; the current UI does not reveal the response URL it evaluated.

This is not a working Mic Gain MVP yet. A successful UI load or synthetic PCM test must not be described as transmitted microphone gain.

