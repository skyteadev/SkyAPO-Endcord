# Installation

## Official Endcord URL installer

1. In Endcord, open **Settings → Endcord → Plugins**.
2. Tap **+** and enter `https://skyteadev.github.io/SkyAPO-Endcord/`.
3. Review the source/risk prompt and install. Endcord retrieves `manifest.json` and `index.js` over HTTPS and verifies the manifest SHA-256.
4. Enable the plugin and open its settings to see the persistent preference controls and backend status.

The settings do not alter microphone audio. Real gain is blocked by the absence of a supported outgoing PCM callback in the target Endcord API.

**Hosting status:** GitHub Pages is live with source **GitHub Actions**. Both public files return HTTP 200, and the served `index.js` SHA-256 matches `manifest.json`. The prior device attempt was against the raw GitHub host, which Endcord rejected under its existing HTTPS response-validation guard. The Pages URL has not been installed/tested in-app yet; no security guard was bypassed.

## Local build

Run `./BUILD.ps1` from this directory using PowerShell 7+ and Node.js 20+. The install URL is a directory URL and must retain its trailing slash.

No APK replacement, root, ADB sideload, or separate installer is used. The experimental `com.endcord.skyapo.debug` app is not removed by these steps; uninstalling it can erase its app data, and the existing device state has previously shown account data in that package.
