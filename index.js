(() => {
    "use strict";

    const VERSION = "0.2.0";
    const DEFAULT_SETTINGS = Object.freeze({
        micEnabled: true, micGainDb: 0, micPitch: 0, micPan: 0, micBass: 0, micTreble: 0,
        micReverb: 0, micCompressor: false, micGate: false, micGateThreshold: -55,
        musicEnabled: false, musicGainDb: 0, musicPan: 0, musicBass: 0, musicTreble: 0,
        musicReverb: 0, musicCompressor: false, musicDucking: false, musicDuckLevel: 0.35,
        masterGainDb: 0, driveMode: "off", performanceMode: "auto",
    });
    const BOUNDS = Object.freeze({
        micGainDb: [-60, 12], micPitch: [-10, 10], micPan: [-1, 1], micBass: [-12, 12], micTreble: [-12, 12],
        micReverb: [0, 1], micGateThreshold: [-80, -20],
        musicGainDb: [-60, 12], musicPan: [-1, 1], musicBass: [-12, 12], musicTreble: [-12, 12],
        musicReverb: [0, 1], musicDuckLevel: [0.05, 1], masterGainDb: [-60, 6],
    });
    const BOOLEAN_KEYS = new Set(["micEnabled", "micCompressor", "micGate", "musicEnabled", "musicCompressor", "musicDucking"]);
    const EFFECTS = Object.freeze([
        ["micEnabled", "Microphone processing", "switch"], ["micGainDb", "Microphone gain", "range", -12, 12, 0.5, "dB"],
        ["micPitch", "Pitch shift", "range", -10, 10, 0.5, "semitones"], ["micPan", "Stereo pan", "range", -1, 1, 0.05, "L / R"],
        ["micBass", "Bass EQ", "range", -12, 12, 0.5, "dB"], ["micTreble", "Treble EQ", "range", -12, 12, 0.5, "dB"],
        ["micReverb", "Reverb mix", "range", 0, 1, 0.01, "%"], ["micCompressor", "Compressor", "switch"],
        ["micGate", "Noise gate", "switch"], ["micGateThreshold", "Gate threshold", "range", -80, -20, 1, "dB"],
    ]);
    const MUSIC_EFFECTS = Object.freeze([
        ["musicEnabled", "Mix music into outgoing audio", "switch"], ["musicGainDb", "Music gain", "range", -60, 12, 0.5, "dB"],
        ["musicPan", "Stereo pan", "range", -1, 1, 0.05, "L / R"], ["musicBass", "Bass EQ", "range", -12, 12, 0.5, "dB"],
        ["musicTreble", "Treble EQ", "range", -12, 12, 0.5, "dB"], ["musicReverb", "Reverb mix", "range", 0, 1, 0.01, "%"],
        ["musicCompressor", "Compressor", "switch"], ["musicDucking", "Duck while speaking", "switch"],
        ["musicDuckLevel", "Ducked volume", "range", 0.05, 1, 0.01, "%"],
    ]);
    const PRESETS = Object.freeze({
        Clean: { micGainDb: 6, micPitch: 0, micBass: 0, micTreble: 0, micReverb: 0, micCompressor: false, driveMode: "off" },
        Loud: { micGainDb: 10, micPitch: 0, micBass: 1.5, micTreble: 1, micReverb: 0, micCompressor: true, driveMode: "soft" },
        Radio: { micGainDb: 8, micPitch: 0, micBass: -6, micTreble: 8, micReverb: 0.04, micCompressor: true, driveMode: "hard" },
        Deep: { micGainDb: 8, micPitch: -3, micBass: 6, micTreble: -2, micReverb: 0.1, micCompressor: true, driveMode: "soft" },
    });

    const finiteClamp = (value, min, max, fallback) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
    function normalizeSettings(input) {
        const result = { ...DEFAULT_SETTINGS };
        if (!input || typeof input !== "object" || Array.isArray(input)) return result;
        for (const key of Object.keys(BOUNDS)) {
            const [min, max] = BOUNDS[key];
            result[key] = finiteClamp(input[key], min, max, result[key]);
        }
        for (const key of BOOLEAN_KEYS) if (typeof input[key] === "boolean") result[key] = input[key];
        if (["off", "soft", "hard"].includes(input.driveMode)) result.driveMode = input.driveMode;
        if (["auto", "battery", "quality"].includes(input.performanceMode)) result.performanceMode = input.performanceMode;
        return result;
    }
    function normalizeCustomPresets(input) {
        if (!input || typeof input !== "object" || Array.isArray(input)) return {};
        return Object.fromEntries(Object.entries(input).slice(0, 16).flatMap(([name, value]) => {
            const safeName = String(name).trim().slice(0, 32);
            return safeName && value && typeof value === "object" && !Array.isArray(value)
                ? [[safeName, normalizeSettings(value)]] : [];
        }));
    }

    function isElementType(value) {
        if (typeof value === "string" || typeof value === "function") return true;
        try { return value !== null && typeof value === "object" && "$$typeof" in value; } catch { return false; }
    }

    function nativeCall(method, ...args) {
        const Native = vendetta?.metro?.common?.ReactNative;
        const call = Native?.NativeModules?.RNSVGRenderableManager?.getBBox;
        if (typeof call !== "function") throw new Error("Endcord native bridge is unavailable");
        const response = call(0, { revenge: { method, args } });
        if (!response || typeof response !== "object") throw new Error("Endcord did not return a native bridge response");
        if (response.error) throw new Error(String(response.error).split("\n")[0]);
        return response.result;
    }

    function readBackend() {
        try {
            const status = nativeCall("skyapo.audioStatus");
            return status && status.available === true ? { available: true, ...status } : { available: false, reason: "Native audio capability is unavailable in this Endcord build." };
        } catch (error) {
            return { available: false, reason: error?.message || "Native audio capability is unavailable in this Endcord build." };
        }
    }

    function restoreSavedRuntime() {
        const saved = (() => { try { return vendetta?.plugin?.storage?.settings; } catch { return undefined; } })();
        const settings = normalizeSettings(saved?.settings);
        try {
            nativeCall("skyapo.configure", settings);
            nativeCall("skyapo.setEnabled", saved?.enabled === true);
            return true;
        } catch { return false; }
    }

    function createPlugin() {
        return {
            default: {
                onLoad() {
                    const backend = readBackend();
                    if (backend.available) restoreSavedRuntime();
                    vendetta?.logger?.info?.(backend.available
                        ? `SkyAPO ${VERSION}: native audio backend detected; processing remains opt-in.`
                        : `SkyAPO ${VERSION}: native audio backend unavailable; audio controls are disabled.`);
                },
                onUnload() {
                    try { nativeCall("skyapo.setEnabled", false); } catch { /* A JS-only host has no native processor. */ }
                },
                settings() {
                    let React;
                    let Native;
                    try {
                        React = vendetta?.metro?.common?.React;
                        Native = vendetta?.metro?.common?.ReactNative;
                    } catch (error) {
                        vendetta?.logger?.error?.("SkyAPO cannot resolve Endcord React exports.", error);
                        return null;
                    }
                    const createElement = React?.createElement;
                    const useState = React?.useState;
                    if (typeof createElement !== "function" || typeof useState !== "function") return null;
                    const getNative = name => { try { return Native?.[name]; } catch { return undefined; } };
                    const View = getNative("View");
                    const Text = getNative("Text");
                    const ScrollView = getNative("ScrollView");
                    const Switch = getNative("Switch");
                    const Slider = getNative("Slider");
                    const TextInput = getNative("TextInput");
                    const Pressable = getNative("Pressable");
                    const Touchable = getNative("TouchableOpacity");
                    const Button = getNative("Button");
                    const useColorScheme = getNative("useColorScheme");
                    const Container = isElementType(ScrollView) ? ScrollView : View;
                    if (![View, Text, Container].every(isElementType)) {
                        vendetta?.logger?.error?.("SkyAPO cannot render: Endcord View/Text components are unavailable.");
                        return null;
                    }

                    const storage = (() => { try { return vendetta?.plugin?.storage; } catch { return undefined; } })();
                    const initial = (() => {
                        try {
                            const saved = storage?.settings;
                            return { settings: normalizeSettings(saved?.settings), enabled: saved?.enabled === true,
                                customPresets: normalizeCustomPresets(saved?.customPresets) };
                        } catch { return { settings: normalizeSettings(), enabled: false, customPresets: {} }; }
                    })();
                    const [state, setState] = useState(initial);
                    const [backend, setBackend] = useState(() => readBackend());
                    const [page, setPage] = useState("Overview");
                    const [presetJson, setPresetJson] = useState("");
                    const [customName, setCustomName] = useState("");
                    const [notice, setNotice] = useState("");
                    let dark = true;
                    try { if (typeof useColorScheme === "function") dark = useColorScheme() !== "light"; } catch { }
                    const palette = dark
                        ? { bg: "#1e1f22", card: "#2b2d31", text: "#f2f3f5", muted: "#b5bac1", accent: "#5865f2", disabled: "#4e5058", border: "#3f4147" }
                        : { bg: "#ffffff", card: "#f2f3f5", text: "#313338", muted: "#5c6068", accent: "#4752c4", disabled: "#c7c9ce", border: "#d7d9df" };
                    const style = {
                        page: { flexGrow: 1, padding: 16, paddingBottom: 28, backgroundColor: palette.bg },
                        title: { color: palette.text, fontSize: 21, fontWeight: "700", marginBottom: 6 },
                        body: { color: palette.muted, fontSize: 13, lineHeight: 19, marginBottom: 8 },
                        card: { backgroundColor: palette.card, borderRadius: 12, padding: 14, marginTop: 10 },
                        row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 52, gap: 12, borderBottomWidth: 1, borderBottomColor: palette.border },
                        label: { color: palette.text, fontSize: 15, flexShrink: 1 },
                        small: { color: palette.muted, fontSize: 12, marginTop: 3 },
                        button: { minHeight: 40, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 9, backgroundColor: palette.accent, alignItems: "center", justifyContent: "center", margin: 3 },
                        buttonText: { color: "#ffffff", fontSize: 14, fontWeight: "600" },
                        input: { minWidth: 82, maxWidth: 120, minHeight: 42, borderWidth: 1, borderColor: palette.border, borderRadius: 8, color: palette.text, paddingHorizontal: 9, textAlign: "right" },
                        nav: { flexDirection: "row", flexWrap: "wrap", marginTop: 8, marginBottom: 8 },
                        meter: { height: 10, borderRadius: 6, backgroundColor: palette.disabled, marginTop: 5, overflow: "hidden" },
                    };
                    const h = createElement;
                    const buttonType = [Pressable, Touchable].find(isElementType);
                    const makeButton = (label, onPress, disabled = false, accessibilityLabel = label) => {
                        if (buttonType) return h(buttonType, { accessibilityRole: "button", accessibilityLabel, accessibilityState: { disabled }, disabled, onPress: disabled ? undefined : onPress, style: [style.button, disabled ? { backgroundColor: palette.disabled } : null] }, h(Text, { style: style.buttonText }, label));
                        if (isElementType(Button)) return h(Button, { accessibilityLabel, title: label, onPress: disabled ? undefined : onPress, disabled });
                        return h(Text, { accessibilityRole: "button", accessibilityLabel, onPress: disabled ? undefined : onPress, style: [style.button, style.buttonText, disabled ? { backgroundColor: palette.disabled } : null] }, label);
                    };
                    const save = (next, pushNative = true) => {
                        const normalized = { ...next, settings: normalizeSettings(next.settings) };
                        try { if (storage && typeof storage === "object") storage.settings = normalized; } catch (error) { setNotice(`Could not save settings: ${error.message || error}`); }
                        setState(normalized);
                        if (pushNative && backend.available) {
                            try { nativeCall("skyapo.configure", normalized.settings); setNotice("Settings applied to the native PCM processor."); }
                            catch (error) { setBackend({ available: false, reason: error?.message || "Native configuration failed." }); setNotice("Native backend rejected settings; audio controls are now unavailable."); }
                        }
                    };
                    const update = (key, value) => save({ ...state, settings: normalizeSettings({ ...state.settings, [key]: value }) });
                    const availability = backend.available;
                    const safeSwitch = (key, label, disabled = false) => isElementType(Switch)
                        ? h(Switch, { accessibilityLabel: label, value: state.settings[key] === true, disabled: disabled || !availability, onValueChange: value => update(key, value === true), trackColor: { true: palette.accent, false: palette.disabled } })
                        : makeButton(state.settings[key] ? "On" : "Off", () => update(key, !state.settings[key]), disabled || !availability, label);
                    const valueLabel = (value, unit) => `${Math.round(value * 100) / 100}${unit === "%" ? "%" : unit ? ` ${unit}` : ""}`;
                    const controlRow = ([key, label, kind, min, max, step, unit], disabled = false) => {
                        const unavailable = disabled || !availability;
                        if (kind === "switch") return h(View, { key, style: style.row }, h(View, { style: { flex: 1 } }, h(Text, { style: style.label }, label)), safeSwitch(key, label, unavailable));
                        const current = state.settings[key];
                        const setValue = value => {
                            const bounded = finiteClamp(value, min, max, current);
                            setValueSafe(min + Math.round((bounded - min) / step) * step);
                        };
                        const setValueSafe = value => update(key, finiteClamp(value, min, max, current));
                        const numericInput = isElementType(TextInput) ? h(TextInput, {
                            accessibilityLabel: `${label} value`, keyboardType: "decimal-pad", editable: !unavailable,
                            value: String(Math.round(current * 100) / 100), style: style.input,
                            onChangeText: value => { if (value !== "" && Number.isFinite(Number(value))) setValue(Number(value)); },
                            onEndEditing: event => { if (Number.isFinite(Number(event?.nativeEvent?.text))) setValue(Number(event.nativeEvent.text)); },
                        }) : null;
                        const slider = isElementType(Slider) ? h(Slider, {
                            accessibilityLabel: label, minimumValue: min, maximumValue: max, step, value: current,
                            disabled: unavailable, onValueChange: value => setValue(Number(value)), minimumTrackTintColor: palette.accent,
                            maximumTrackTintColor: palette.disabled, thumbTintColor: palette.accent,
                            style: { flex: 1, minWidth: 112 },
                        }) : null;
                        const input = slider && numericInput ? h(View, { style: { flexDirection: "row", alignItems: "center", gap: 8, minWidth: 160 } }, slider, numericInput)
                            : slider || numericInput || h(Text, { style: style.small }, "Numeric control unavailable");
                        return h(View, { key, style: style.row }, h(View, { style: { flex: 1 } }, h(Text, { style: style.label }, label), h(Text, { style: style.small }, `${valueLabel(current, unit)}  ·  ${min} to ${max}`)), input);
                    };
                    const section = (title, controls, disabled = false, note = "") => h(View, { style: style.card },
                        h(Text, { style: { ...style.label, fontWeight: "700", marginBottom: 6 } }, title),
                        note ? h(Text, { style: style.body }, note) : null,
                        ...controls.map(control => controlRow(control, disabled)));
                    const statusLine = backend.available
                        ? `Native PCM API available · ${backend.backend || "Endcord"} · ${backend.enabled ? "processing enabled" : "processing disabled"}`
                        : `Audio backend unavailable · ${backend.reason || "Host API 1.2.2 is required."}`;
                    const navItems = ["Overview", "Microphone", "Music", "Master", "Presets", "Diagnostics"];
                    const nav = h(View, { style: style.nav }, ...navItems.map(name => makeButton(name, () => setPage(name), false, `Open ${name} settings`)));
                    let content;
                    if (page === "Overview") {
                        content = h(View, null,
                            section("Audio backend", [["micEnabled", "Outgoing mic processing", "switch"]], false, statusLine),
                            section("Feature availability", [], true,
                                "Microphone DSP (gain, pitch, EQ, pan, reverb, compressor, gate) is implemented in the experimental native host. Music playback/file picking and local monitoring remain unavailable until Endcord exposes a document picker and managed audio playback lifecycle."),
                            h(View, { style: style.card }, h(Text, { style: style.body }, "Mute, push-to-talk, microphone permission and call transmission gates remain owned by Discord/Endcord. Audio processing is opt-in and local.")));
                    } else if (page === "Microphone") {
                        content = section("Microphone", EFFECTS, false, "Controls apply only when the native PCM API is available and processing is enabled. Output is bounded by the native limiter.");
                    } else if (page === "Music") {
                        content = h(View, null,
                            section("Local music", MUSIC_EFFECTS, true, "Unavailable: this Endcord API has no supported SAF file-picker/decoder lifecycle for URL plugins. No audio is played or mixed in this release."),
                            section("Playback", [], true, "File selection, HTTPS sources, play/pause/seek/loop and buffering controls are disabled until a host-managed decoder is available."));
                    } else if (page === "Master") {
                        const drive = ["off", "soft", "hard"].map(mode => makeButton(mode.toUpperCase(), () => update("driveMode", mode), !availability, `Set ${mode} saturation`));
                        const meter = (label, value) => {
                            const db = Number.isFinite(value) ? Math.max(-60, Math.min(0, value)) : -60;
                            return h(View, { key: label, style: { marginVertical: 5 } }, h(Text, { style: style.label }, `${label}: ${Number.isFinite(value) ? `${value.toFixed(1)} dBFS` : "—"}`), h(View, { style: style.meter }, h(View, { style: { width: `${Math.max(0, (db + 60) / 60) * 100}%`, height: 10, backgroundColor: backend.clipping && label === "Output peak" ? "#ed4245" : palette.accent } })));
                        };
                        content = h(View, null,
                            section("Master output", [["masterGainDb", "Master gain", "range", -60, 6, 0.5, "dB"]]),
                            h(View, { style: style.card }, h(Text, { style: style.label }, "Saturation"), h(View, { style: style.nav }, ...drive), h(Text, { style: style.body }, `Output limiter: fixed at −1.4 dBFS safe peak. ${backend.clipping ? "Clipping limit reached." : ""}`)),
                            h(View, { style: style.card }, h(Text, { style: style.label }, "Realtime meters"), meter("Microphone peak", backend.micPeakDb), meter("Microphone RMS", backend.micRmsDb), meter("Output peak", backend.outputPeakDb), meter("Output RMS", backend.outputRmsDb)),
                            section("Local monitoring", [], true, "Disabled: no host-supported monitoring route is available; this prevents feedback."));
                    } else if (page === "Presets") {
                        const applyPreset = name => {
                            const nextSettings = normalizeSettings({ ...state.settings, ...PRESETS[name] });
                            let nativeOk = false;
                            if (availability) try { nativeCall("skyapo.applyPreset", name); nativeOk = true; } catch { }
                            save({ ...state, settings: nextSettings }, false);
                            setNotice(nativeOk ? `${name} preset applied.` : `${name} preset saved; native backend unavailable.`);
                        };
                        const exported = () => setPresetJson(JSON.stringify({ version: 1, settings: state.settings, customPresets: state.customPresets }, null, 2));
                        const imported = () => {
                            try {
                                const data = JSON.parse(presetJson);
                                if (!data || typeof data !== "object") throw new Error("Expected a preset object");
                                const settings = normalizeSettings(data.settings || data);
                                const customPresets = data.customPresets && typeof data.customPresets === "object" ? normalizeCustomPresets(data.customPresets) : state.customPresets;
                                save({ ...state, settings, customPresets }, availability);
                                setNotice("Preset settings imported and validated.");
                            } catch (error) { setNotice(`Preset import failed: ${error.message || error}`); }
                        };
                        content = h(View, null,
                            h(View, { style: style.card }, h(Text, { style: style.label }, "Vocal presets"), h(View, { style: style.nav }, ...Object.keys(PRESETS).map(name => makeButton(name, () => applyPreset(name), !availability, `Apply ${name} preset`))), h(Text, { style: style.body }, "Preset gain and EQ values are clamped to safe bounds.")),
                            h(View, { style: style.card }, h(Text, { style: style.label }, "Custom presets"),
                                isElementType(TextInput) ? h(TextInput, { accessibilityLabel: "Custom preset name", value: customName, onChangeText: setCustomName, editable: true, maxLength: 32, placeholder: "Preset name", style: { ...style.input, maxWidth: undefined, width: "100%", textAlign: "left", marginTop: 8 } }) : null,
                                makeButton("Save current settings", () => {
                                    const name = customName.trim().slice(0, 32);
                                    if (!name) { setNotice("Enter a name for this preset."); return; }
                                    save({ ...state, customPresets: normalizeCustomPresets({ ...state.customPresets, [name]: state.settings }) }, false);
                                    setNotice(`Saved preset: ${name}`);
                                }, !isElementType(TextInput)),
                                ...Object.entries(state.customPresets).map(([name, preset]) => h(View, { key: name, style: style.row },
                                    h(Text, { style: style.label }, name),
                                    h(View, { style: style.nav },
                                        makeButton("Apply", () => { const settings = normalizeSettings(preset); save({ ...state, settings }, availability); setNotice(`Applied ${name}.`); }, !availability, `Apply custom preset ${name}`),
                                        makeButton("Delete", () => { const customPresets = { ...state.customPresets }; delete customPresets[name]; save({ ...state, customPresets }, false); }, false, `Delete custom preset ${name}`))))),
                            h(View, { style: style.card }, h(Text, { style: style.label }, "Import / export settings"),
                                isElementType(TextInput) ? h(TextInput, { accessibilityLabel: "Preset JSON", multiline: true, value: presetJson, onChangeText: setPresetJson, editable: true, style: { ...style.input, maxWidth: undefined, width: "100%", minHeight: 120, textAlign: "left", marginTop: 10 } }) : h(Text, { style: style.body }, "Text input is unavailable."),
                                h(View, { style: style.nav }, makeButton("Export JSON", exported, !isElementType(TextInput)), makeButton("Import JSON", imported, !isElementType(TextInput)))));
                    } else {
                        const refresh = () => setBackend(readBackend());
                        content = h(View, null,
                            h(View, { style: style.card }, h(Text, { style: style.label }, "Backend diagnostics"), h(Text, { style: style.body }, statusLine),
                                h(Text, { style: style.body }, `Capture: ${backend.hookAvailable ? "hook registered" : "not registered"} · ${backend.processedBuffers ?? 0} processed buffers · ${backend.sampleRateHz || "—"} Hz · ${backend.channels || "—"} channel(s)`),
                                h(Text, { style: style.body }, `Music queue: ${backend.musicQueuedFrames ?? 0} frames · dropped ${backend.musicDroppedFrames ?? 0} · underruns ${backend.musicUnderflowFrames ?? 0}`),
                                backend.lastError || backend.hostLastError ? h(Text, { style: { ...style.body, color: "#ed4245" } }, `Backend error: ${backend.lastError || backend.hostLastError}`) : null,
                                makeButton("Refresh diagnostics", refresh, false)),
                            section("Runtime limits", [], true, "DSP runs in the app process on PCM received from Discord's existing VOICE_COMMUNICATION recorder. This API does not provide a verified Discord call/PTT/mute state callback; the host remains responsible for downstream mute/PTT transmission gating. Real-call validation is still required."));
                    }

                    const enabledSwitch = isElementType(Switch)
                        ? h(Switch, { accessibilityLabel: "Enable SkyAPO audio processing", value: state.enabled, disabled: !availability,
                            onValueChange: value => {
                                const enabled = value === true;
                                try { nativeCall("skyapo.setEnabled", enabled); save({ ...state, enabled }, true); setNotice(enabled ? "Audio processing enabled." : "Audio processing disabled."); }
                                catch (error) { setNotice(error?.message || "Native audio backend unavailable."); setBackend(readBackend()); }
                            }, trackColor: { true: palette.accent, false: palette.disabled } })
                        : makeButton(state.enabled ? "On" : "Off", () => {
                            const enabled = !state.enabled;
                            try { nativeCall("skyapo.setEnabled", enabled); save({ ...state, enabled }, true); }
                            catch (error) { setNotice(error?.message || "Native audio backend unavailable."); setBackend(readBackend()); }
                        }, !availability, "Enable SkyAPO audio processing");

                    const pageTitle = h(View, null, h(Text, { style: style.title }, `SkyAPO-EC v${VERSION} · Experimental`),
                        h(Text, { style: style.body }, "Full Sky Mic Gain feature port. Unsupported host features stay disabled; this page never creates a microphone recorder."),
                        h(View, { style: style.row }, h(View, { style: { flex: 1 } }, h(Text, { style: style.label }, "Enable processing"), h(Text, { style: style.small }, statusLine)), enabledSwitch));
                    return h(Container, { style: style.page, contentContainerStyle: style.page }, pageTitle, nav,
                        content, notice ? h(Text, { accessibilityRole: "status", style: { ...style.body, marginTop: 12 } }, notice) : null,
                        h(View, { style: style.card }, makeButton("Reset settings", () => {
                            const next = { ...state, settings: normalizeSettings(), enabled: false };
                            try { nativeCall("skyapo.setEnabled", false); nativeCall("skyapo.configure", next.settings); } catch { }
                            save(next, false); setNotice("Settings reset.");
                        }, false, "Reset SkyAPO settings")));
                },
            },
        };
    }

    return createPlugin();
})()
