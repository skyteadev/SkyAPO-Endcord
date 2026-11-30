({
    default: {
        onLoad() {
            vendetta.logger.info("Loaded settings-only build; microphone PCM backend is unavailable.");
        },
        onUnload() {},
        settings() {
            const React = vendetta.metro.common.React;
            const Forms = vendetta.ui.components.Forms;
            const Native = vendetta.metro.common.ReactNative;
            const store = vendetta.storage.useProxy(vendetta.plugin.storage);
            const h = React.createElement;
            const clampGain = value => Math.max(-12, Math.min(12, Math.round(Number(value) || 0)));

            return h(Native.ScrollView, { contentContainerStyle: { padding: 16, paddingBottom: 32 } },
                h(Forms.FormSection, { title: "SkyAPO-EC Mic Gain" },
                    h(Forms.FormText, null, "Audio backend: unavailable. Endcord's supported JavaScript plugin API has no outgoing microphone PCM callback. These controls save preferences only and do not change transmitted audio."),
                    h(Forms.FormSwitchRow, {
                        label: "Enable microphone gain",
                        subLabel: "Stored preference only until an official audio callback exists.",
                        value: store.enabled ?? false,
                        onValueChange: value => { store.enabled = !!value; }
                    }),
                    h(Forms.FormSliderRow, {
                        label: `Gain: ${clampGain(store.gainDb ?? 0)} dB`,
                        value: clampGain(store.gainDb ?? 0),
                        minValue: -12,
                        maxValue: 12,
                        onValueChange: value => { store.gainDb = clampGain(value); },
                        disabled: !(store.enabled ?? false)
                    }),
                    h(Forms.FormText, null, "No microphone permission is requested. Mute, push-to-talk and call state remain controlled entirely by Endcord/Discord.")));
        }
    }
})

