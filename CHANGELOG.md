# Changelog

## 0.1.1 — Experimental

- Fix plugin settings crash by removing unverified nested `Forms.*` components.
- Rebuild the settings page using verified Endcord-exposed React and React Native APIs.
- Add component guards and safe fallbacks for `Switch`, `Pressable`, `ScrollView`, persistent storage, and missing React Native primitives.
- Add persistent preference controls, bounded gain stepper, reset action, diagnostics, and light/dark colors.
- Add automated compatibility tests based on the Vendetta object exposed at Endcord commit `b7dfd7140bd12e620f8ef473c93bc740f3df05a9`.
- Keep the public GitHub Pages plugin URL unchanged so installed copies can use Endcord's **Refetch** update action.
- Keep microphone processing explicitly unavailable; no audio capture or modification was added.
