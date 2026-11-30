const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const source = readFileSync(path.join(root, "index.js"), "utf8");
const manifest = JSON.parse(readFileSync(path.join(root, "manifest.json"), "utf8"));

function createHarness({ storage = {}, native = {}, react = true, logs = [] } = {}) {
    const hookValues = [];
    let hookIndex = 0;
    const React = react ? {
        createElement(type, props, ...children) {
            return { type, props: props ?? {}, children };
        },
        useState(initialValue) {
            const index = hookIndex++;
            if (!(index in hookValues)) {
                hookValues[index] = typeof initialValue === "function" ? initialValue() : initialValue;
            }
            return [hookValues[index], next => {
                hookValues[index] = typeof next === "function" ? next(hookValues[index]) : next;
            }];
        },
    } : undefined;

    const api = {
        metro: { common: { React, ReactNative: native } },
        ui: { components: { Forms: { Form: "LegacyForm", FormSection: "LegacyFormSection" }, General: native } },
        // This host API exists in Endcord but is deliberately hostile to catch accidental dependence.
        storage: { useProxy() { throw new Error("useProxy must not be required by this plugin"); } },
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
        api,
        plugin,
        logs,
        renderSettings() {
            hookIndex = 0;
            return plugin.settings();
        },
    };
}

function nativeFixture(overrides = {}) {
    return {
        View: "View",
        Text: "Text",
        ScrollView: "ScrollView",
        Switch: "Switch",
        Pressable: "Pressable",
        TouchableOpacity: "TouchableOpacity",
        Button: "Button",
        useColorScheme: () => "dark",
        ...overrides,
    };
}

function flatten(tree, result = []) {
    if (tree == null || typeof tree === "boolean") return result;
    if (Array.isArray(tree)) {
        for (const child of tree) flatten(child, result);
    } else if (typeof tree === "object" && "type" in tree) {
        result.push(tree);
        flatten(tree.children, result);
        flatten(tree.props?.children, result);
    }
    return result;
}

function findByLabel(tree, label) {
    return flatten(tree).find(node => node.props?.accessibilityLabel === label);
}

function textContent(tree, result = []) {
    if (typeof tree === "string" || typeof tree === "number") result.push(String(tree));
    else if (Array.isArray(tree)) tree.forEach(child => textContent(child, result));
    else if (tree && typeof tree === "object") {
        textContent(tree.children, result);
        textContent(tree.props?.children, result);
    }
    return result.join(" ");
}

test("evaluates using Endcord's Vendetta wrapper and exports lifecycle/settings", () => {
    const h = createHarness({ native: nativeFixture() });
    assert.equal(typeof h.plugin.onLoad, "function");
    assert.equal(typeof h.plugin.onUnload, "function");
    assert.equal(typeof h.plugin.settings, "function");
    h.plugin.onLoad();
    h.plugin.onUnload();
    assert.equal(h.logs[0][0], "info");
});

test("renders without optional or undocumented Form exports", () => {
    const h = createHarness({ native: nativeFixture(), storage: {} });
    const tree = h.renderSettings();
    assert.equal(tree.type, "ScrollView");
    assert.ok(flatten(tree).every(node => node.type !== undefined && node.type !== null));
    assert.match(textContent(tree), /PCM backend: unavailable/);
    assert.match(textContent(tree), /do not change microphone audio/);
});

test("switch saves preference and rerender reflects the saved value", () => {
    const storage = {};
    const h = createHarness({ native: nativeFixture(), storage });
    const tree = h.renderSettings();
    findByLabel(tree, "Enable saved microphone gain preference").props.onValueChange(true);
    assert.deepEqual(storage.preferences, { enabled: true, gainDb: 0 });
    const next = h.renderSettings();
    assert.equal(findByLabel(next, "Enable saved microphone gain preference").props.value, true);
});

test("gain increments persist and stop at the +12 dB boundary", () => {
    const storage = { preferences: { enabled: true, gainDb: 11 } };
    const h = createHarness({ native: nativeFixture(), storage });
    let tree = h.renderSettings();
    findByLabel(tree, "Increase saved gain").props.onPress();
    assert.deepEqual(storage.preferences, { enabled: true, gainDb: 12 });
    tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Increase saved gain").props.disabled, true);
    assert.equal(findByLabel(tree, "Saved gain value").children[0], "12 dB");
});

test("gain decrements persist and stop at the -12 dB boundary", () => {
    const storage = { preferences: { enabled: false, gainDb: -11 } };
    const h = createHarness({ native: nativeFixture(), storage });
    let tree = h.renderSettings();
    findByLabel(tree, "Decrease saved gain").props.onPress();
    assert.deepEqual(storage.preferences, { enabled: false, gainDb: -12 });
    tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Decrease saved gain").props.disabled, true);
    assert.equal(findByLabel(tree, "Saved gain value").children[0], "-12 dB");
});

test("reset restores safe defaults and persists them", () => {
    const storage = { preferences: { enabled: true, gainDb: 9 } };
    const h = createHarness({ native: nativeFixture(), storage });
    findByLabel(h.renderSettings(), "Reset SkyAPO preferences").props.onPress();
    assert.deepEqual(storage.preferences, { enabled: false, gainDb: 0 });
    assert.match(textContent(h.renderSettings()), /0 dB/);
});

test("settings initialize from persisted plugin storage", () => {
    const h = createHarness({ native: nativeFixture(), storage: { preferences: { enabled: true, gainDb: 6 } } });
    const tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Enable saved microphone gain preference").props.value, true);
    assert.equal(findByLabel(tree, "Saved gain value").children[0], "6 dB");
});

test("light and dark color schemes use compatible React Native styles", () => {
    const dark = createHarness({ native: nativeFixture({ useColorScheme: () => "dark" }) }).renderSettings();
    const light = createHarness({ native: nativeFixture({ useColorScheme: () => "light" }) }).renderSettings();
    assert.equal(dark.props.style.backgroundColor, "#1e1f22");
    assert.equal(light.props.style.backgroundColor, "#ffffff");
});

test("missing optional ScrollView falls back to View", () => {
    const tree = createHarness({ native: nativeFixture({ ScrollView: undefined }) }).renderSettings();
    assert.equal(tree.type, "View");
});

test("invalid stored values normalize to safe defaults", () => {
    const h = createHarness({ native: nativeFixture(), storage: { preferences: { enabled: "yes", gainDb: Number.NaN } } });
    const tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Enable saved microphone gain preference").props.value, false);
    assert.equal(findByLabel(tree, "Saved gain value").children[0], "0 dB");
});

test("out-of-range stored gain is clamped before rendering", () => {
    const h = createHarness({ native: nativeFixture(), storage: { preferences: { enabled: true, gainDb: 100 } } });
    const tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Saved gain value").children[0], "12 dB");
});

test("missing optional Switch and Pressable APIs fall back to React Native Button", () => {
    const h = createHarness({ native: nativeFixture({ Switch: undefined, Pressable: undefined, TouchableOpacity: undefined }), storage: {} });
    const tree = h.renderSettings();
    const buttons = flatten(tree).filter(node => node.type === "Button");
    assert.ok(buttons.some(node => node.props.accessibilityLabel === "Toggle saved microphone gain preference"));
    assert.ok(buttons.some(node => node.props.accessibilityLabel === "Increase saved gain"));
    buttons.find(node => node.props.accessibilityLabel === "Toggle saved microphone gain preference").props.onPress();
    assert.equal(flatten(h.renderSettings()).some(node => node.props?.title === "On"), true);
});

test("missing persistent storage leaves usable session controls and reports the limitation", () => {
    const h = createHarness({ native: nativeFixture(), storage: null });
    let tree = h.renderSettings();
    assert.match(textContent(tree), /Settings storage: unavailable/);
    findByLabel(tree, "Increase saved gain").props.onPress();
    tree = h.renderSettings();
    assert.equal(findByLabel(tree, "Saved gain value").children[0], "1 dB");
});

test("missing View/Text primitives fails safely without an invalid element", () => {
    const logs = [];
    const h = createHarness({ native: nativeFixture({ View: undefined, Text: undefined }), logs });
    assert.equal(h.renderSettings(), null);
    assert.ok(logs.some(entry => entry[0] === "error"));
});

test("missing React API fails safely without throwing", () => {
    const logs = [];
    const h = createHarness({ native: nativeFixture(), react: false, logs });
    assert.equal(h.renderSettings(), null);
    assert.ok(logs.some(entry => entry[0] === "error"));
});

test("lazy proxies that throw while resolving React Native exports fail safely", () => {
    const logs = [];
    const native = new Proxy({}, { get() { throw new Error("unresolved lazy export"); } });
    const h = createHarness({ native, logs });
    assert.doesNotThrow(() => h.renderSettings());
    assert.equal(h.renderSettings(), null);
    assert.ok(logs.some(entry => entry[0] === "error"));
});

test("uses no unsupported nested Forms components or storage hook", () => {
    assert.doesNotMatch(source, /Forms\.(?:FormText|FormSection|FormSwitchRow|FormSliderRow)/);
    assert.doesNotMatch(source, /storage\.useProxy/);
});

test("manifest uses the settings entrypoint and matches exact hosted UTF-8 bytes", () => {
    assert.equal(manifest.main, "index.js");
    assert.match(manifest.name, /EXPERIMENTAL v0\.1\.1/);
    const normalized = source.trimEnd() + "\r\n";
    const hash = createHash("sha256").update(normalized, "utf8").digest("hex");
    assert.equal(manifest.hash, hash);
});

test("update URL remains the public directory URL in install docs", () => {
    const readme = readFileSync(path.join(root, "README.md"), "utf8");
    const install = readFileSync(path.join(root, "INSTALL.md"), "utf8");
    const url = "https://skyteadev.github.io/SkyAPO-Endcord/";
    assert.ok(readme.includes(url));
    assert.ok(install.includes(url));
    assert.ok(url.endsWith("/"));
});

test("plugin contains no microphone permission, recording, network or native-injection code", () => {
    assert.doesNotMatch(source, /AudioRecord|RECORD_AUDIO|fetch\s*\(|XMLHttpRequest|eval\s*\(|DexClassLoader|Xposed/);
    assert.match(source, /PCM backend: unavailable/);
});
