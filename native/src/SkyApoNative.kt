@file:JvmName("SkyApoNative")

package io.github.skyapo.plugin

import io.github.revenge.plugins.PluginBuilder
import io.github.revenge.plugins.plugin
import io.github.revenge.xposed.api.AudioCaptureRegistration
import io.github.revenge.xposed.api.AudioCaptureController
import io.github.revenge.xposed.api.registerNativeMethod
import sky.micgain.PresetCatalog

private val capture = Capture()

private class Capture {
    private val processor = SkyApoProcessor()
    private var registration: AudioCaptureRegistration? = null
    private var controller: AudioCaptureController? = null
    @Volatile private var musicDecoder: AndroidMusicDecoder? = null

    @Synchronized fun start(scope: io.github.revenge.plugins.PluginScope) {
        controller = scope.audioCapture
        try {
            scope.registerNativeMethod("skyapo.configure") { args ->
                val values = args.firstOrNull() as? Map<*, *>
                    ?: throw IllegalArgumentException("settings must be an object")
                processor.configure(values)
            }
            scope.registerNativeMethod("skyapo.audioStatus") {
                processor.status() + mapOf(
                    "hookAvailable" to (controller?.status()?.available == true),
                    "registeredProcessors" to (controller?.status()?.activeProcessors ?: 0),
                    "hostLastError" to controller?.status()?.lastError,
                    "music" to musicDecoder?.status(),
                )
            }
            scope.registerNativeMethod("skyapo.applyPreset") { args ->
                val name = args.firstOrNull() as? String ?: throw IllegalArgumentException("preset name required")
                if (name !in PresetCatalog.names) throw IllegalArgumentException("unknown preset")
                processor.applyPreset(name)
            }
            scope.registerNativeMethod("skyapo.setEnabled") { args ->
                val enabled = args.firstOrNull() as? Boolean ?: throw IllegalArgumentException("enabled must be boolean")
                setEnabled(enabled)
                mapOf("enabled" to enabled)
            }
            scope.registerNativeMethod("skyapo.music.loadUri") { args ->
                val uri = args.firstOrNull() as? String ?: throw IllegalArgumentException("content URI required")
                val decoder = musicDecoder ?: throw IllegalStateException("Host app context is not ready")
                decoder.load(uri)
                decoder.status()
            }
            scope.registerNativeMethod("skyapo.music.play") {
                val decoder = musicDecoder ?: throw IllegalStateException("Music decoder is unavailable")
                processor.configure(mapOf("musicEnabled" to true))
                decoder.play()
                decoder.status()
            }
            scope.registerNativeMethod("skyapo.music.pause") {
                musicDecoder?.pause()
                processor.configure(mapOf("musicEnabled" to false))
                musicDecoder?.status()
            }
            scope.registerNativeMethod("skyapo.music.stop") {
                musicDecoder?.stop()
                processor.configure(mapOf("musicEnabled" to false))
                musicDecoder?.status()
            }
            scope.registerNativeMethod("skyapo.music.seek") { args ->
                val position = (args.firstOrNull() as? Number)?.toLong()
                    ?: throw IllegalArgumentException("positionMs must be numeric")
                val decoder = musicDecoder ?: throw IllegalStateException("Music decoder is unavailable")
                decoder.seekTo(position)
                decoder.status()
            }
            scope.registerNativeMethod("skyapo.music.loop") { args ->
                val loop = args.firstOrNull() as? Boolean ?: throw IllegalArgumentException("loop must be boolean")
                val decoder = musicDecoder ?: throw IllegalStateException("Music decoder is unavailable")
                decoder.setLoop(loop)
                decoder.status()
            }
        } catch (t: Throwable) {
            stop()
            throw t
        }
        scope.withAppContext { context ->
            if (musicDecoder == null) musicDecoder = AndroidMusicDecoder(context.applicationContext, processor.music)
        }
    }

    @Synchronized private fun setEnabled(value: Boolean) {
        if (value && registration == null) {
            val api = controller ?: throw IllegalStateException("capture API is unavailable")
            registration = api.registerVoiceProcessor { frame -> processor.process(frame) }
        } else if (!value && registration != null) {
            registration?.close()
            registration = null
        }
        processor.setEnabled(value)
        if (!value) musicDecoder?.pause()
    }

    @Synchronized fun stop() {
        processor.setEnabled(false)
        musicDecoder?.close()
        musicDecoder = null
        registration?.close()
        registration = null
        controller = null
    }
}

/** External plugin entry point, for the matching Endcord host build with AudioCaptureController. */
val skyApoPlugin: PluginBuilder = plugin {
    start { capture.start(this) }
    stop { capture.stop() }
}
