const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const source = readFileSync(path.join(root, "index.js"), "utf8");
const manifest = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf8"));

function nativeBridge({ available = false, overrides = {} } = {}) {
    const calls = [];
    const status = {
        available,
        backend: "endcord-audio-capture-api-1.2.2",
        enabled: false,
        hookAvailable: false,
        processedBuffers: 0,
        sampleRateHz: 48_000,
        channels: 1,
        musicQueuedFrames: 0,
        musicDroppedFrames: 0,
        musicUnderflowFrames: 0,
        micPeakDb: -20,
        micRmsDb: -28,
        outputPeakDb: -18,
        outputRmsDb: -30,
        clipping: false,
        ...overrides,
    };
    return {
        calls,
        status,
        RNSVGRenderableManager: {
            getBBox(_id, payload) {
                const { method, args } = payload.revenge;
                calls.push({ method, args });
                if (method === "skyapo.audioStatus") return { result: status };
                if (method === "skyapo.configure") return { result: { enabled: status.enabled } };
                if (method === "skyapo.setEnabled") {
                    status.enabled = args[0] === true;
                    return { result: { enabled: status.enabled } };
                }
                if (method === "skyapo.applyPreset") return { result: { name: args[0] } };
                return { error: `Unknown native method: ${method}` };
            },
        },
    };
}

function nativeFixture({ available = false, slider = true, scroll = true, useColorScheme = () => "dark", bridgeOverrides = {} } = {}) {
    const bridge = nativeBridge({ available, overrides: bridgeOverrides });
    return {
        bridge,
        Native: {
            View: "View", Text: "Text", ScrollView: scroll ? "ScrollView" : undefined,
            Switch: "Switch", Slider: slider ? "Slider" : undefined, TextInput: "TextInput",
            Pressable: "Pressable", TouchableOpacity: "TouchableOpacity", Button: "Button",
            NativeModules: { RNSVGRenderableManager: bridge.RNSVGRenderableManager },
            useColorScheme,
        },
    };
}

function createHarness({ storage = {}, native: suppliedNative, react = true, logs = [] } = {}) {
    const native = suppliedNative || nativeFixture();
    const hookValues = [];
    let hookIndex = 0;
    const React = react ? {
        createElement(type, props, ...children) {
            return { type, props: props ?? {}, children };
        },
        useState(initialValue) {
            const index = hookIndex++;
            if (!(index in hookValues)) hookValues[index] = typeof initialValue === "function" ? initialValue() : initialValue;
            return [hookValues[index], next => { hookValues[index] = typeof next === "function" ? next(hookValues[index]) : next; }];
        },
    } : undefined;
    const api = {
        metro: { common: { React, ReactNative: native.Native } },
        ui: { components: { Forms: { Form: "LegacyForm", FormSection: "LegacyFormSection" }, General: native.Native } },
        plugin: { storage },
        logger: {
            info: (...args) => logs.push(["info", ...args]),
            warn: (...args) => logs.push(["warn", ...args]),
            error: (...args) => logs.push(["error", ...args]),
        },
    };
    const evaluated = new Function("vendetta", `return ${source};`)(api);
    const plugin = evaluated?.default;
    return {
        api, plugin, logs, bridge: native.bridge,
        renderSettings() { hookIndex = 0; return plugin.settings(); },
    };
}

function flatten(tree, result = []) {
    if (tree == null || typeof tree === "boolean") return result;
    if (Array.isArray(tree)) for (const child of tree) flatten(child, result);
    else if (typeof tree === "object" && "type" in tree) {
        result.push(tree);
        flatten(tree.children, result);
        flatten(tree.props?.children, result);
    }
    return result;
}

function findByLabel(tree, label) {
    return flatten(tree).find(node => node.props?.accessibilityLabel === label);
}

function findText(tree, label) {
    return flatten(tree).find(node => node.type === "Text" && node.children?.join("") === label);
}

function textContent(tree, result = []) {
    if (typeof tree === "string" || typeof tree === "number") result.push(String(tree));
    else if (Array.isArray(tree)) tree.forEach(child => textContent(child, result));
    else if (tree && typeof tree === "object") { textContent(tree.children, result); textContent(tree.props?.children, result); }
    return result.join(" ");
}

function clickLabel(tree, label) {
    const node = findByLabel(tree, label);
    assert.ok(node, `missing control: ${label}`);
    node.props.onPress();
}

test("exports Endcord-compatible lifecycle and settings component", () => {
    const h = createHarness();
    assert.equal(typeof h.plugin.onLoad, "function");
    assert.equal(typeof h.plugin.onUnload, "function");
    assert.equal(typeof h.plugin.settings, "function");
    h.plugin.onLoad();
    assert.match(h.logs[0][1], /backend unavailable/);
});

test("restores persisted settings and enabled state only when the native host API exists", () => {
    const storage = { settings: { enabled: true, settings: { micGainDb: 7, micGate: true } } };
    const native = nativeFixture({ available: true });
    const h = createHarness({ native, storage });
    h.plugin.onLoad();
    assert.ok(native.bridge.calls.some(call => call.method === "skyapo.configure" && call.args[0].micGainDb === 7));
    assert.ok(native.bridge.calls.some(call => call.method === "skyapo.setEnabled" && call.args[0] === true));
});

test("renders all six settings sections with native backend status", () => {
    const h = createHarness({ native: nativeFixture({ available: true }) });
    let tree = h.renderSettings();
    assert.equal(tree.type, "ScrollView");
    assert.ok(flatten(tree).every(node => node.type !== undefined && node.type !== null));
    assert.match(textContent(tree), /Native PCM API available/);
    for (const title of ["Microphone", "Music", "Master", "Presets", "Diagnostics"]) {
        clickLabel(tree, `Open ${title} settings`);
        tree = h.renderSettings();
        assert.ok(textContent(tree).includes(title));
    }
    clickLabel(tree, "Open Microphone settings");
    tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Microphone gain").type, "Slider");
});

test("audio settings remain disabled when the host has no audio API", () => {
    const h = createHarness();
    clickLabel(h.renderSettings(), "Open Microphone settings");
    const tree = h.renderSettings();
    assert.match(textContent(tree), /Audio backend unavailable/);
    assert.equal(findByLabel(tree, "Enable SkyAPO audio processing").props.disabled, true);
    assert.equal(findByLabel(tree, "Microphone gain").props.disabled, true);
    clickLabel(tree, "Open Music settings");
    const music = h.renderSettings();
    assert.match(textContent(music), /No audio is played or mixed/);
});

test("enable control calls the native API and persists only after success", () => {
    const storage = {};
    const native = nativeFixture({ available: true });
    const h = createHarness({ native, storage });
    findByLabel(h.renderSettings(), "Enable SkyAPO audio processing").props.onValueChange(true);
    assert.equal(native.bridge.calls.some(call => call.method === "skyapo.setEnabled" && call.args[0] === true), true);
    assert.equal(storage.settings.enabled, true);
});

test("mic gain slider clamps and forwards complete settings to the native processor", () => {
    const storage = {};
    const native = nativeFixture({ available: true });
    const h = createHarness({ native, storage });
    clickLabel(h.renderSettings(), "Open Microphone settings");
    findByLabel(h.renderSettings(), "Microphone gain").props.onValueChange(99);
    assert.equal(storage.settings.settings.micGainDb, 12);
    const config = native.bridge.calls.findLast(call => call.method === "skyapo.configure");
    assert.equal(config.args[0].micGainDb, 12);
    assert.equal(config.args[0].micPan, 0);
    assert.equal(findByLabel(h.renderSettings(), "Microphone gain value").type, "TextInput");
});

test("numeric field fallback works when React Native Slider is absent", () => {
    const h = createHarness({ native: nativeFixture({ available: true, slider: false }) });
    clickLabel(h.renderSettings(), "Open Microphone settings");
    const field = findByLabel(h.renderSettings(), "Microphone gain value");
    assert.equal(field.type, "TextInput");
    assert.equal(field.props.editable, true);
    field.props.onChangeText("4.5");
    assert.equal(h.api.plugin.storage.settings.settings.micGainDb, 4.5);
});

test("microphone enable and feature switches persist and reach backend", () => {
    const storage = {};
    const native = nativeFixture({ available: true });
    const h = createHarness({ native, storage });
    clickLabel(h.renderSettings(), "Open Microphone settings");
    const tree = h.renderSettings();
    findByLabel(tree, "Microphone processing").props.onValueChange(false);
    assert.equal(storage.settings.settings.micEnabled, false);
    assert.ok(native.bridge.calls.some(call => call.method === "skyapo.configure" && call.args[0].micEnabled === false));
});

test("built-in presets update saved values and invoke native preset handlers", () => {
    const native = nativeFixture({ available: true });
    const storage = {};
    const h = createHarness({ native, storage });
    clickLabel(h.renderSettings(), "Open Presets settings");
    clickLabel(h.renderSettings(), "Apply Deep preset");
    assert.equal(storage.settings.settings.micPitch, -3);
    assert.equal(storage.settings.settings.driveMode, "soft");
    assert.ok(native.bridge.calls.some(call => call.method === "skyapo.applyPreset" && call.args[0] === "Deep"));
});

test("custom presets can be saved, persisted, and removed", () => {
    const storage = {};
    const h = createHarness({ native: nativeFixture({ available: true }), storage });
    clickLabel(h.renderSettings(), "Open Presets settings");
    let tree = h.renderSettings();
    findByLabel(tree, "Custom preset name").props.onChangeText("My voice");
    tree = h.renderSettings();
    clickLabel(tree, "Save current settings");
    assert.ok(storage.settings.customPresets["My voice"]);
    tree = h.renderSettings();
    clickLabel(tree, "Delete custom preset My voice");
    assert.equal(storage.settings.customPresets["My voice"], undefined);
});

test("persisted custom preset applies only normalized settings", () => {
    const storage = { settings: { customPresets: { "Saved voice": { micGainDb: 99, micGate: true, unknown: "ignored" } } } };
    const h = createHarness({ native: nativeFixture({ available: true }), storage });
    clickLabel(h.renderSettings(), "Open Presets settings");
    clickLabel(h.renderSettings(), "Apply custom preset Saved voice");
    assert.equal(storage.settings.settings.micGainDb, 12);
    assert.equal(storage.settings.settings.micGate, true);
    assert.equal(storage.settings.settings.unknown, undefined);
});

test("music playback and control surfaces stay disabled without a supported picker", () => {
    const h = createHarness({ native: nativeFixture({ available: true }) });
    clickLabel(h.renderSettings(), "Open Music settings");
    const tree = h.renderSettings();
    assert.match(textContent(tree), /No audio is played or mixed in this release/);
    assert.equal(findByLabel(tree, "Mix music into outgoing audio").props.disabled, true);
});

test("master controls expose saturation and meters but monitoring remains safely disabled", () => {
    const h = createHarness({ native: nativeFixture({ available: true, bridgeOverrides: { clipping: true, outputPeakDb: -0.5 } }) });
    clickLabel(h.renderSettings(), "Open Master settings");
    const tree = h.renderSettings();
    assert.match(textContent(tree), /Output peak: -0.5 dBFS/);
    assert.match(textContent(tree), /Clipping limit reached/);
    assert.match(textContent(tree), /prevents feedback/);
});

test("diagnostics include host format, processed buffers and errors", () => {
    const h = createHarness({ native: nativeFixture({ available: true, bridgeOverrides: { hookAvailable: true, processedBuffers: 42, sampleRateHz: 44_100, lastError: "format fallback" } }) });
    clickLabel(h.renderSettings(), "Open Diagnostics settings");
    assert.match(textContent(h.renderSettings()), /42 processed buffers/);
    assert.match(textContent(h.renderSettings()), /44100 Hz/);
    assert.match(textContent(h.renderSettings()), /format fallback/);
});

test("preset import clamps settings and export serializes current values", () => {
    const storage = {};
    const h = createHarness({ native: nativeFixture({ available: true }), storage });
    clickLabel(h.renderSettings(), "Open Presets settings");
    let tree = h.renderSettings();
    const field = findByLabel(tree, "Preset JSON");
    assert.ok(field, textContent(tree));
    field.props.onChangeText(JSON.stringify({ settings: { micGainDb: 200, micPitch: -44 } }));
    clickLabel(h.renderSettings(), "Import JSON");
    assert.equal(storage.settings.settings.micGainDb, 12);
    assert.equal(storage.settings.settings.micPitch, -10);
    tree = h.renderSettings();
    clickLabel(tree, "Export JSON");
    assert.match(findByLabel(h.renderSettings(), "Preset JSON").props.value, /"micGainDb": 12/);
});

test("reset restores defaults, disables capture and persists settings", () => {
    const storage = { settings: { enabled: true, settings: { micGainDb: 8, micGate: true } } };
    const native = nativeFixture({ available: true });
    const h = createHarness({ native, storage });
    clickLabel(h.renderSettings(), "Reset SkyAPO settings");
    assert.equal(storage.settings.enabled, false);
    assert.equal(storage.settings.settings.micGainDb, 0);
    assert.equal(storage.settings.settings.micGate, false);
    assert.ok(native.bridge.calls.some(call => call.method === "skyapo.setEnabled" && call.args[0] === false));
});

test("settings survive plugin screen remount through Endcord plugin storage", () => {
    const storage = { settings: { enabled: true, settings: { micGainDb: 6, micGate: true } } };
    const h = createHarness({ native: nativeFixture({ available: true }), storage });
    let tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Enable SkyAPO audio processing").props.value, true);
    clickLabel(tree, "Open Microphone settings");
    tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Microphone gain").props.value, 6);
    assert.equal(findByLabel(tree, "Noise gate").props.value, true);
});

test("light and dark themes use valid React Native style objects", () => {
    const dark = createHarness({ native: nativeFixture({ useColorScheme: () => "dark" }) }).renderSettings();
    const light = createHarness({ native: nativeFixture({ useColorScheme: () => "light" }) }).renderSettings();
    assert.equal(dark.props.style.backgroundColor, "#1e1f22");
    assert.equal(light.props.style.backgroundColor, "#ffffff");
});

test("missing ScrollView falls back to View and missing optional controls are safe", () => {
    const native = nativeFixture({ scroll: false });
    native.Native.Switch = undefined;
    native.Native.Pressable = undefined;
    native.Native.TouchableOpacity = undefined;
    const tree = createHarness({ native }).renderSettings();
    assert.equal(tree.type, "View");
    assert.ok(flatten(tree).every(node => isValidElementType(node.type)));
});

function isValidElementType(type) { return type !== undefined && type !== null; }

test("missing TextInput provides an explicit preset import/export fallback", () => {
    const native = nativeFixture({ available: true });
    native.Native.TextInput = undefined;
    const h = createHarness({ native });
    clickLabel(h.renderSettings(), "Open Presets settings");
    assert.match(textContent(h.renderSettings()), /Text input is unavailable/);
});

test("missing React API returns safely without throwing", () => {
    const h = createHarness({ react: false });
    assert.doesNotThrow(() => h.renderSettings());
    assert.equal(h.renderSettings(), null);
});

test("missing required View/Text exports returns safely", () => {
    const native = nativeFixture();
    native.Native.View = undefined;
    const logs = [];
    const h = createHarness({ native, logs });
    assert.equal(h.renderSettings(), null);
    assert.ok(logs.some(entry => entry[0] === "error"));
});

test("throwing lazy exports are caught", () => {
    const native = new Proxy({}, { get() { throw new Error("lazy native export failed"); } });
    const h = createHarness({ native: { Native: native } });
    assert.doesNotThrow(() => h.renderSettings());
    assert.equal(h.renderSettings(), null);
});

test("unavailable native bridge never enables or captures audio", () => {
    const native = nativeFixture();
    native.Native.NativeModules = {};
    const h = createHarness({ native });
    h.plugin.onLoad();
    h.plugin.onUnload();
    assert.equal(h.bridge.calls.length, 0);
    assert.doesNotMatch(source, /AudioRecord|RECORD_AUDIO|fetch\s*\(|XMLHttpRequest|DexClassLoader|Xposed|startTabCapture|TabCapture/);
});

test("plugin contains no Tab Capture feature or telemetry/network requests", () => {
    assert.doesNotMatch(source, /tabCapture|Tab Capture|startTabCapture|capture tab/i);
    assert.doesNotMatch(source, /fetch\s*\(|XMLHttpRequest|sendBeacon|telemetry/i);
});

test("manifest version and hosted entrypoint hash are exact", () => {
    assert.equal(manifest.main, "index.js");
    assert.equal(manifest.version, "0.2.0");
    assert.match(manifest.name, /EXPERIMENTAL v0\.2\.0/);
    const bytes = source.trimEnd() + "\r\n";
    assert.equal(manifest.hash, createHash("sha256").update(bytes, "utf8").digest("hex"));
});

test("public HTTPS update URL stays stable", () => {
    const readme = readFileSync(path.join(root, "README.md"), "utf8");
    const install = readFileSync(path.join(root, "INSTALL.md"), "utf8");
    const url = "https://skyteadev.github.io/SkyAPO-Endcord/";
    assert.ok(readme.includes(url));
    assert.ok(install.includes(url));
});
