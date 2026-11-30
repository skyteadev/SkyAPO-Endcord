(() => {
    const DEFAULTS = Object.freeze({ enabled: false, gainDb: 0 });
    const MIN_GAIN_DB = -12;
    const MAX_GAIN_DB = 12;
    const clampGain = value => Number.isFinite(value)
        ? Math.max(MIN_GAIN_DB, Math.min(MAX_GAIN_DB, Math.round(value)))
        : DEFAULTS.gainDb;
    const normalizePreferences = value => ({
        enabled: typeof value?.enabled === "boolean" ? value.enabled : DEFAULTS.enabled,
        gainDb: clampGain(value?.gainDb),
    });
    const isElementType = value => {
        if (typeof value === "string" || typeof value === "function") return true;
        try {
            return value !== null && typeof value === "object" && "$$typeof" in value;
        } catch {
            return false;
        }
    };

    function makePlugin() {
        return {
            default: {
                onLoad() {
                    vendetta?.logger?.info?.("Experimental settings loaded; outgoing PCM processing is unavailable.");
                },
                onUnload() {},
                settings() {
                    let React;
                    let Native;
                    let createElement;
                    let useState;
                    try {
                        React = vendetta?.metro?.common?.React;
                        Native = vendetta?.metro?.common?.ReactNative;
                        createElement = React?.createElement;
                        useState = React?.useState;
                    } catch (error) {
                        vendetta?.logger?.error?.("SkyAPO settings cannot resolve Endcord's React APIs.", error);
                        return null;
                    }
                    if (typeof createElement !== "function" || typeof useState !== "function") {
                        vendetta?.logger?.error?.("SkyAPO settings cannot render: Endcord did not expose the expected React API.");
                        return null;
                    }

                    const getNative = name => {
                        try { return Native?.[name]; } catch { return undefined; }
                    };
                    const View = getNative("View");
                    const Text = getNative("Text");
                    const ScrollView = getNative("ScrollView");
                    const Switch = getNative("Switch");
                    const Pressable = getNative("Pressable");
                    const TouchableOpacity = getNative("TouchableOpacity");
                    const NativeButton = getNative("Button");
                    const useColorScheme = getNative("useColorScheme");
                    const Container = isElementType(ScrollView) ? ScrollView : View;
                    if (!isElementType(View) || !isElementType(Text) || !isElementType(Container)) {
                        vendetta?.logger?.error?.("SkyAPO settings cannot render: required React Native View/Text components are missing.");
                        return null;
                    }

                    const h = createElement;
                    let storage;
                    try { storage = vendetta?.plugin?.storage; } catch { storage = undefined; }
                    let initial = DEFAULTS;
                    try {
                        initial = normalizePreferences(storage?.preferences);
                    } catch (error) {
                        vendetta?.logger?.warn?.("SkyAPO could not read saved preferences; using safe defaults.", error);
                    }
                    const [preferences, setPreferences] = useState(initial);
                    let isDark = true;
                    try { if (typeof useColorScheme === "function") isDark = useColorScheme() !== "light"; } catch { }
                    const colors = isDark
                        ? { text: "#f2f3f5", muted: "#b5bac1", surface: "#2b2d31", accent: "#5865f2", disabled: "#4e5058" }
                        : { text: "#313338", muted: "#5c6068", surface: "#f2f3f5", accent: "#4752c4", disabled: "#c7c9ce" };
                    const style = {
                        page: { flexGrow: 1, padding: 18, paddingBottom: 30, backgroundColor: isDark ? "#1e1f22" : "#ffffff" },
                        title: { color: colors.text, fontSize: 20, fontWeight: "700", marginBottom: 8 },
                        body: { color: colors.muted, fontSize: 14, lineHeight: 20, marginBottom: 12 },
                        group: { backgroundColor: colors.surface, borderRadius: 12, padding: 14, marginTop: 8 },
                        row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48, gap: 10 },
                        label: { color: colors.text, fontSize: 16, flexShrink: 1 },
                        small: { color: colors.muted, fontSize: 13, marginTop: 3 },
                        controls: { flexDirection: "row", alignItems: "center", gap: 12 },
                        value: { color: colors.text, fontSize: 17, minWidth: 54, textAlign: "center" },
                        action: { backgroundColor: colors.accent, borderRadius: 8, minWidth: 42, minHeight: 42, alignItems: "center", justifyContent: "center", paddingHorizontal: 10 },
                        actionText: { color: "#ffffff", fontSize: 19, fontWeight: "700" },
                        reset: { marginTop: 14, padding: 12, borderRadius: 8, alignItems: "center", backgroundColor: colors.surface },
                        resetText: { color: colors.text, fontSize: 15, fontWeight: "600" },
                        diagnostics: { marginTop: 16, padding: 12, borderRadius: 8, backgroundColor: colors.surface },
                    };

                    const current = normalizePreferences(preferences);
                    const commit = value => {
                        const next = normalizePreferences(value);
                        try {
                            if (storage && typeof storage === "object") storage.preferences = next;
                        } catch (error) {
                            vendetta?.logger?.error?.("SkyAPO could not persist preferences.", error);
                        }
                        setPreferences(next);
                    };
                    const actionButton = (label, accessibilityLabel, onPress, disabled = false) => {
                        const onPressSafe = disabled ? undefined : onPress;
                        const Button = Pressable ?? TouchableOpacity;
                        if (isElementType(Button)) {
                            return h(Button, {
                                accessibilityRole: "button",
                                accessibilityLabel,
                                accessibilityState: { disabled },
                                disabled,
                                onPress: onPressSafe,
                                style: [style.action, disabled ? { backgroundColor: colors.disabled } : null],
                            }, h(Text, { style: style.actionText }, label));
                        }
                        if (isElementType(NativeButton)) {
                            return h(NativeButton, { accessibilityLabel, title: label, onPress: onPressSafe, disabled });
                        }
                        // React Native Text supports onPress and keeps basic controls usable on older hosts.
                        return h(Text, {
                            accessibilityRole: "button",
                            accessibilityLabel,
                            accessibilityState: { disabled },
                            onPress: onPressSafe,
                            style: [style.action, style.actionText, disabled ? { backgroundColor: colors.disabled } : null],
                        }, label);
                    };

                    const switchControl = isElementType(Switch)
                        ? h(Switch, {
                            accessibilityLabel: "Enable saved microphone gain preference",
                            value: current.enabled,
                            onValueChange: enabled => commit({ ...current, enabled: !!enabled }),
                            trackColor: { false: colors.disabled, true: colors.accent },
                        })
                        : actionButton(current.enabled ? "On" : "Off", "Toggle saved microphone gain preference", () => commit({ ...current, enabled: !current.enabled }));

                    const statusText = "PCM backend: unavailable. These saved values do not change microphone audio.";
                    const storageText = storage && typeof storage === "object"
                        ? "Settings storage: Endcord plugin storage."
                        : "Settings storage: unavailable; changes last for this screen only.";

                    return h(Container, { style: style.page, contentContainerStyle: style.page },
                        h(Text, { style: style.title }, "SkyAPO-EC Mic Gain · Experimental"),
                        h(Text, { style: style.body }, "This release does not process outgoing microphone audio. The controls below save preferences only."),
                        h(View, { style: style.group },
                            h(View, { style: style.row },
                                h(View, { style: { flex: 1 } },
                                    h(Text, { style: style.label }, "Enable saved gain preference"),
                                    h(Text, { style: style.small }, "Preference only; no audio processing is connected.")),
                                switchControl),
                            h(View, { style: style.row },
                                h(View, { style: { flex: 1 } },
                                    h(Text, { style: style.label }, "Saved gain"),
                                    h(Text, { style: style.small }, "Range: −12 to +12 dB · step: 1 dB")),
                                h(View, { style: style.controls },
                                    actionButton("−", "Decrease saved gain", () => commit({ ...current, gainDb: clampGain(current.gainDb - 1) }), current.gainDb <= MIN_GAIN_DB),
                                    h(Text, { accessibilityLabel: "Saved gain value", style: style.value }, `${current.gainDb} dB`),
                                    actionButton("+", "Increase saved gain", () => commit({ ...current, gainDb: clampGain(current.gainDb + 1) }), current.gainDb >= MAX_GAIN_DB))),
                            actionButton("Reset preferences", "Reset SkyAPO preferences", () => commit(DEFAULTS))),
                        h(View, { style: style.diagnostics },
                            h(Text, { style: style.body }, statusText),
                            h(Text, { style: style.body }, storageText),
                            h(Text, { style: style.body }, "Microphone permission: not requested. Mute/PTT/call lifecycle remain owned by Endcord.")));
                },
            },
        };
    }

    return makePlugin();
})()
