package sky.micgain

/** Safe XPI-inspired vocal presets, clamped by Settings.valid() before use. */
object PresetCatalog {
    val names = listOf("Clean", "Loud", "Radio", "Deep")

    fun apply(name: String, current: Settings = Settings()): Settings = when (name) {
        "Clean" -> current.copy(
            micEnabled = true, micGainDb = 6f, micPitch = 0f, micPan = 0f,
            micBass = 0f, micTreble = 0f, micReverb = 0f,
            micCompressor = false, micGate = false, driveMode = "off",
        )
        "Loud" -> current.copy(
            micEnabled = true, micGainDb = 10f, micPitch = 0f, micPan = 0f,
            micBass = 1.5f, micTreble = 1f, micReverb = 0f,
            micCompressor = true, driveMode = "soft",
        )
        "Radio" -> current.copy(
            micEnabled = true, micGainDb = 8f, micPitch = 0f, micPan = 0f,
            micBass = -6f, micTreble = 8f, micReverb = .04f,
            micCompressor = true, driveMode = "hard",
        )
        "Deep" -> current.copy(
            micEnabled = true, micGainDb = 8f, micPitch = -3f, micPan = 0f,
            micBass = 6f, micTreble = -2f, micReverb = .1f,
            micCompressor = true, driveMode = "soft",
        )
        else -> throw IllegalArgumentException("Unknown preset: $name")
    }.valid()
}
