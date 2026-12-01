package io.github.skyapo.plugin

import io.github.revenge.xposed.api.AudioCaptureFrame
import sky.micgain.PcmRingBuffer
import sky.micgain.Settings
import sky.micgain.SkyMixer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicReference
import kotlin.math.roundToInt

/** Allocation-bounded adapter between Endcord's ephemeral PCM16 capture frame and the verified DSP engine. */
internal class SkyApoProcessor {
    companion object {
        private const val MAX_FRAMES = 4096 // host frame cap is 8192 bytes
    }

    private val config = AtomicReference(Settings(micEnabled = true, musicEnabled = false))
    internal val music = PcmRingBuffer(48_000 * 4)
    private val mic = FloatArray(MAX_FRAMES)
    private val musicBlock = FloatArray(MAX_FRAMES * 2)
    private val output = FloatArray(MAX_FRAMES * 2)
    @Volatile var enabled: Boolean = false
        private set
    @Volatile private var mixerRate = 0
    @Volatile private var mixer: SkyMixer? = null
    private var appliedSettings: Settings? = null
    @Volatile private var lastChannels = 0
    @Volatile private var lastRate = 0
    @Volatile private var processed = 0L
    @Volatile private var lastError: String? = null
    @Volatile private var micPeakDb = -120f
    @Volatile private var micRmsDb = -120f
    @Volatile private var musicPeakDb = -120f
    @Volatile private var outputPeakDb = -120f
    @Volatile private var outputRmsDb = -120f

    fun configure(values: Map<*, *>): Map<String, Any> {
        val old = config.get()
        fun number(key: String, fallback: Float) = (values[key] as? Number)?.toFloat() ?: fallback
        fun bool(key: String, fallback: Boolean) = values[key] as? Boolean ?: fallback
        fun text(key: String, fallback: String) = values[key] as? String ?: fallback
        val next = old.copy(
            micGainDb = number("micGainDb", old.micGainDb),
            musicGainDb = number("musicGainDb", old.musicGainDb),
            masterGainDb = number("masterGainDb", old.masterGainDb),
            micPan = number("micPan", old.micPan), musicPan = number("musicPan", old.musicPan),
            micPitch = number("micPitch", old.micPitch),
            micBass = number("micBass", old.micBass), micTreble = number("micTreble", old.micTreble),
            musicBass = number("musicBass", old.musicBass), musicTreble = number("musicTreble", old.musicTreble),
            micReverb = number("micReverb", old.micReverb), musicReverb = number("musicReverb", old.musicReverb),
            micCompressor = bool("micCompressor", old.micCompressor),
            musicCompressor = bool("musicCompressor", old.musicCompressor),
            micGate = bool("micGate", old.micGate),
            micGateThreshold = number("micGateThreshold", old.micGateThreshold),
            musicDucking = bool("musicDucking", old.musicDucking),
            musicDuckLevel = number("musicDuckLevel", old.musicDuckLevel),
            micEnabled = bool("micEnabled", old.micEnabled),
            musicEnabled = bool("musicEnabled", old.musicEnabled),
            driveMode = text("driveMode", old.driveMode),
        ).valid()
        config.set(next)
        enabled = bool("enabled", enabled)
        lastError = null
        return mapOf("enabled" to enabled, "config" to snapshot(next))
    }

    fun applyPreset(name: String): Map<String, Any> {
        val preset = sky.micgain.PresetCatalog.apply(name, config.get())
        config.set(preset)
        return mapOf("name" to name, "config" to snapshot(preset))
    }

    fun setEnabled(value: Boolean) { enabled = value; if (!value) music.clear() }

    /** Feed decoded local music from a non-audio thread; bounded queue never blocks the capture callback. */
    fun offerMusic(interleavedStereo: FloatArray, frames: Int): Int = music.offer(interleavedStereo, frames)

    fun process(frame: AudioCaptureFrame) {
        if (!enabled) return
        val channels = frame.channels
        val rate = frame.sampleRateHz
        if (channels !in 1..2 || rate !in 16_000..48_000) {
            lastError = "Unsupported capture format: ${rate}Hz/$channels channels"
            return
        }
        val frames = frame.validBytes / (2 * channels)
        if (frames !in 1..MAX_FRAMES || frame.validBytes % (2 * channels) != 0) {
            lastError = "Unsupported frame size: ${frame.validBytes} bytes"
            return
        }
        var audioMixer = mixer
        if (audioMixer == null || mixerRate != rate) {
            // First frame on a new stream owns setup; steady-state capture uses fixed reusable buffers.
            audioMixer = SkyMixer(rate)
            mixer = audioMixer
            mixerRate = rate
            appliedSettings = null
        }
        val currentConfig = config.get()
        if (appliedSettings !== currentConfig) {
            audioMixer.configure(currentConfig)
            appliedSettings = currentConfig
        }
        val pcm = frame.pcm.duplicate().order(ByteOrder.nativeOrder())
        for (i in 0 until frames) {
            val first = pcm.getShort(i * 2 * channels).toInt() / 32768f
            mic[i] = if (channels == 1) first else (first + pcm.getShort(i * 4 + 2).toInt() / 32768f) * .5f
        }
        val musicInput = if (currentConfig.musicEnabled) musicBlock.also { music.poll(it, frames) } else null
        val meters = audioMixer.process(
            mic = mic, music = musicInput, out = output, frames = frames,
            callActive = true,
            // This callback only exists after a successful VOICE_COMMUNICATION AudioRecord read.
            // Android and Discord remain responsible for the actual permission, mute, and PTT gates.
            permissionGranted = true,
            hostMuted = false,
        )
        for (i in 0 until frames) {
            val left = output[i * 2]
            val right = output[i * 2 + 1]
            if (channels == 1) {
                pcm.putShort(i * 2, ((left + right) * .5f * 32767f).roundToInt().coerceIn(-27852, 27852).toShort())
            } else {
                pcm.putShort(i * 4, (left * 32767f).roundToInt().coerceIn(-27852, 27852).toShort())
                pcm.putShort(i * 4 + 2, (right * 32767f).roundToInt().coerceIn(-27852, 27852).toShort())
            }
        }
        lastChannels = channels
        lastRate = rate
        micPeakDb = meters.mic.peakDb
        micRmsDb = meters.mic.rmsDb
        musicPeakDb = meters.music.peakDb
        outputPeakDb = meters.output.peakDb
        outputRmsDb = meters.output.rmsDb
        processed++
    }

    fun status(): Map<String, Any?> = mapOf(
        "backend" to "endcord-audio-capture-api-1.2.2",
        "available" to true,
        "enabled" to enabled,
        "processedBuffers" to processed,
        "sampleRateHz" to lastRate,
        "channels" to lastChannels,
        "musicQueuedFrames" to music.queuedFrames,
        "musicDroppedFrames" to music.droppedFrames,
        "musicUnderflowFrames" to music.underflowFrames,
        "micPeakDb" to micPeakDb, "micRmsDb" to micRmsDb,
        "musicPeakDb" to musicPeakDb, "outputPeakDb" to outputPeakDb, "outputRmsDb" to outputRmsDb,
        "clipping" to (outputPeakDb >= -1.5f),
        "lastError" to lastError,
    )

    private fun snapshot(s: Settings) = mapOf(
        "micGainDb" to s.micGainDb, "musicGainDb" to s.musicGainDb, "masterGainDb" to s.masterGainDb,
        "micPan" to s.micPan, "musicPan" to s.musicPan, "micPitch" to s.micPitch,
        "micBass" to s.micBass, "micTreble" to s.micTreble,
        "musicBass" to s.musicBass, "musicTreble" to s.musicTreble,
        "micReverb" to s.micReverb, "musicReverb" to s.musicReverb,
        "micCompressor" to s.micCompressor, "musicCompressor" to s.musicCompressor,
        "micGate" to s.micGate, "micGateThreshold" to s.micGateThreshold,
        "musicDucking" to s.musicDucking, "musicDuckLevel" to s.musicDuckLevel,
        "micEnabled" to s.micEnabled, "musicEnabled" to s.musicEnabled, "driveMode" to s.driveMode,
    )
}
