# Implementation status

**BLOCKED/PARTIAL — published settings-only plugin source; device URL install rejected by Endcord response validation; no microphone processing.**

The plugin uses Endcord's Vendetta-style URL loader, `vendetta.plugin.storage` for persistent preferences, and its exposed `Forms.FormSwitchRow` / `Forms.FormSliderRow` components. Its settings clearly report that the backend is unavailable. No audio capture, microphone permission, call interception, credential access, telemetry or native component is included.

The exact blocker is the official target API surface: `bundle/src/core/vendetta/api.tsx` exposes plugin storage, UI, patching, Metro lookup and general utilities, but no audio/PCM interface. `bundle/src/core/vendetta/plugins.ts` evaluates remote plugin JS and its loader API provides no native audio bridge. The previous experimental API 1.2.2 hook is a custom host change and is intentionally not used by this official URL plugin.

Upstream support needed for real gain: documented, app-scoped outgoing PCM processor registration with sample format/rate/channel metadata, bounded synchronous frame mutation, lifecycle-safe unregister, and host-side enforcement of permission, mute, PTT and call state around processing. Without that API, an external URL plugin cannot safely or legitimately affect outgoing audio.

The source is published in `skyteadev/SkyAPO-Endcord`. Automated build/release workflow passes. Raw GitHub HTTPS manifest and JavaScript return 200 and their SHA-256 matches. On the Galaxy A31, the official Endcord `+` installer reached the unverified source confirmation, but after confirmation reported `Addons can only be installed from an https:// link`. The app did not install the plugin, so settings load/persistence remain unverified. Endcord's `requireAddonResponse` path rejected the response; the UI does not expose the `Response.url` value it evaluated, so the underlying URL normalization issue remains unverified.

GitHub Pages deployment is configured in `.github/workflows/pages.yml` but blocked before build: `actions/configure-pages@v5` reports `Get Pages site failed` / `Not Found`. The public Pages API endpoint returns 404 and the proposed `skyteadev.github.io` plugin files return 404. The repository must first enable Pages with source `GitHub Actions` in Settings → Pages. The workflow token can publish an enabled Pages site but cannot create/enable the initial site; no Pages configuration or HTTPS check is claimed as complete.

This is not a working Mic Gain MVP yet. A successful UI load or synthetic PCM test must not be described as transmitted microphone gain.

