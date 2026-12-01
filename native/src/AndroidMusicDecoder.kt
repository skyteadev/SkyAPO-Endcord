package io.github.skyapo.plugin

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import sky.micgain.PcmRingBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicLong

/** Local SAF/content URI decoder. MediaCodec chooses the platform decoder (MP3/AAC/FLAC/OGG where supported). */
internal class AndroidMusicDecoder(
    private val context: Context,
    private val queue: PcmRingBuffer,
) : AutoCloseable {
    @Volatile private var worker: Thread? = null
    @Volatile private var stopped = true
    @Volatile private var playing = false
    @Volatile private var looping = false
    @Volatile private var buffering = false
    @Volatile private var durationMs = 0L
    @Volatile private var basePositionMs = 0L
    @Volatile private var consumedAtBase = 0L
    @Volatile private var error: String? = null
    private val pendingSeekMs = AtomicLong(-1L)
    private val generation = AtomicLong(0L)

    @Synchronized fun load(uriText: String) {
        val uri = Uri.parse(uriText)
        require(uri.scheme == "content") { "Choose a local audio document; only granted content:// URIs are accepted" }
        stop()
        error = null
        durationMs = 0
        basePositionMs = 0
        consumedAtBase = queue.consumedFrames
        queue.clear()
        stopped = false
        val token = generation.incrementAndGet()
        val thread = Thread({ decode(uri, token) }, "SkyAPO-MediaCodec").apply { isDaemon = true }
        worker = thread
        thread.start()
    }

    fun play() { if (!stopped && error == null) { buffering = queue.queuedFrames < 480; playing = true } }
    fun pause() {
        if (!playing) return
        basePositionMs = positionMs()
        playing = false
        queue.clear()
        consumedAtBase = queue.consumedFrames
    }
    fun seekTo(position: Long) {
        val target = position.coerceIn(0L, durationMs.takeIf { it > 0 } ?: Long.MAX_VALUE)
        basePositionMs = target
        consumedAtBase = queue.consumedFrames
        queue.clear()
        pendingSeekMs.set(target)
    }
    fun setLoop(value: Boolean) { looping = value }

    fun stop() {
        generation.incrementAndGet()
        playing = false
        stopped = true
        pendingSeekMs.set(-1L)
        queue.clear()
        worker?.interrupt()
        worker = null
        basePositionMs = 0
        consumedAtBase = queue.consumedFrames
    }

    fun status(): Map<String, Any?> = mapOf(
        "loaded" to (!stopped && error == null), "playing" to playing, "loop" to looping,
        "positionMs" to positionMs(), "durationMs" to durationMs, "buffering" to buffering,
        "queuedFrames" to queue.queuedFrames, "error" to error,
    )

    private fun positionMs(): Long {
        val consumedNow = (queue.consumedFrames - consumedAtBase).coerceAtLeast(0)
        val current = basePositionMs + consumedNow * 1000L / 48_000L
        return current.coerceAtMost(durationMs.takeIf { it > 0 } ?: current)
    }

    override fun close() = stop()

    private fun decode(uri: Uri, token: Long) {
        var extractor: MediaExtractor? = null
        var codec: MediaCodec? = null
        try {
            extractor = MediaExtractor()
            extractor.setDataSource(context, uri, null)
            var track = -1
            var format: MediaFormat? = null
            for (i in 0 until extractor.trackCount) {
                val candidate = extractor.getTrackFormat(i)
                if (candidate.getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true) {
                    track = i
                    format = candidate
                    break
                }
            }
            require(track >= 0 && format != null) { "Selected content has no decodable audio track" }
            val mime = format.getString(MediaFormat.KEY_MIME) ?: throw IllegalStateException("Audio MIME type is missing")
            val sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            val channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            require(sampleRate in 8_000..192_000 && channels in 1..8) { "Unsupported source audio format" }
            durationMs = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) / 1000L else 0L
            extractor.selectTrack(track)
            codec = MediaCodec.createDecoderByType(mime)
            codec.configure(format, null, null, 0)
            codec.start()
            buffering = true
            val info = MediaCodec.BufferInfo()
            val block = FloatArray(8192 * 2)
            var blockFrames = 0
            var phase = 0.0
            var inputEnded = false
            var outputEnded = false
            var outputRate = sampleRate
            var outputChannels = channels
            var pcmEncoding = AudioFormat.ENCODING_PCM_16BIT
            val maxOutputUs = 10_000L

            fun flushBlock() {
                if (blockFrames == 0) return
                // The decoder may run ahead, but only the worker waits; the realtime capture thread never blocks.
                while (isCurrent(token) && queue.queuedFrames > 24_000) Thread.sleep(8)
                if (isCurrent(token)) queue.offer(block, blockFrames)
                blockFrames = 0
            }

            while (isCurrent(token) && !outputEnded) {
                val seek = pendingSeekMs.getAndSet(-1L)
                if (seek >= 0) {
                    flushBlock()
                    extractor.seekTo(seek * 1000L, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                    codec.flush()
                    inputEnded = false
                    outputEnded = false
                    phase = 0.0
                }
                if (!playing) {
                    buffering = false
                    Thread.sleep(8)
                    continue
                }

                if (!inputEnded) {
                    val inputIndex = codec.dequeueInputBuffer(maxOutputUs)
                    if (inputIndex >= 0) {
                        val input = codec.getInputBuffer(inputIndex) ?: throw IllegalStateException("Decoder input buffer unavailable")
                        val size = extractor.readSampleData(input, 0)
                        if (size < 0) {
                            codec.queueInputBuffer(inputIndex, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            inputEnded = true
                        } else {
                            val time = extractor.sampleTime.coerceAtLeast(0)
                            codec.queueInputBuffer(inputIndex, 0, size, time, 0)
                            extractor.advance()
                        }
                    }
                }

                val outputIndex = codec.dequeueOutputBuffer(info, maxOutputUs)
                when {
                    outputIndex >= 0 -> {
                        val output = codec.getOutputBuffer(outputIndex)
                        if (output != null && info.size > 0) {
                            output.position(info.offset)
                            output.limit(info.offset + info.size)
                            val data = output.slice().order(ByteOrder.LITTLE_ENDIAN)
                            val bytesPerSample = when (pcmEncoding) {
                                AudioFormat.ENCODING_PCM_FLOAT -> 4
                                AudioFormat.ENCODING_PCM_16BIT -> 2
                                else -> 0
                            }
                            require(bytesPerSample > 0) { "Decoder PCM encoding is unsupported" }
                            val frameBytes = bytesPerSample * outputChannels
                            val sourceFrames = info.size / frameBytes
                            for (i in 0 until sourceFrames) {
                                var l = 0f
                                var r = 0f
                                var sum = 0f
                                for (c in 0 until outputChannels) {
                                    val sample = if (bytesPerSample == 4) data.getFloat() else data.getShort() / 32768f
                                    if (outputChannels == 1) { l = sample; r = sample }
                                    else if (outputChannels == 2) { if (c == 0) l = sample else r = sample }
                                    else sum += sample
                                }
                                if (outputChannels > 2) { l = sum / outputChannels; r = l }
                                phase += 48_000.0 / outputRate
                                while (phase >= 1.0) {
                                    block[blockFrames * 2] = l.coerceIn(-1f, 1f)
                                    block[blockFrames * 2 + 1] = r.coerceIn(-1f, 1f)
                                    blockFrames++
                                    phase -= 1.0
                                    if (blockFrames == 8192) flushBlock()
                                }
                            }
                            buffering = queue.queuedFrames < 480
                        }
                        val eos = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
                        codec.releaseOutputBuffer(outputIndex, false)
                        if (eos) {
                            flushBlock()
                            if (looping && isCurrent(token)) {
                                extractor.seekTo(0, MediaExtractor.SEEK_TO_CLOSEST_SYNC)
                                codec.flush()
                                inputEnded = false
                                outputEnded = false
                                phase = 0.0
                                basePositionMs = 0
                                consumedAtBase = queue.consumedFrames
                            } else {
                                playing = false
                                outputEnded = true
                            }
                        }
                    }
                    outputIndex == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED -> {
                        val changed = codec.outputFormat
                        outputRate = changed.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                        outputChannels = changed.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                        pcmEncoding = if (changed.containsKey(MediaFormat.KEY_PCM_ENCODING)) changed.getInteger(MediaFormat.KEY_PCM_ENCODING) else AudioFormat.ENCODING_PCM_16BIT
                        require(outputRate in 8_000..192_000 && outputChannels in 1..8) { "Decoded format is outside supported bounds" }
                    }
                }
            }
            flushBlock()
        } catch (t: InterruptedException) {
            Thread.currentThread().interrupt()
        } catch (t: Throwable) {
            error = "${t.javaClass.simpleName}: ${t.message ?: "decoder failed"}"
            playing = false
            buffering = false
            queue.clear()
        } finally {
            try { codec?.stop() } catch (_: Throwable) { }
            try { codec?.release() } catch (_: Throwable) { }
            try { extractor?.release() } catch (_: Throwable) { }
            if (worker === Thread.currentThread()) stopped = true
        }
    }

    private fun isCurrent(token: Long) = token == generation.get() && !stopped
}
