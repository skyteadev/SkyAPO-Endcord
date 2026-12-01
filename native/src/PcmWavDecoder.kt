package sky.micgain

/** Strict, bounded decoder for local RIFF/WAVE PCM16/24/32, PCM8 and IEEE float32 test/host inputs. */
object PcmWavDecoder {
    private const val MAX_BYTES = 64 * 1024 * 1024
    private data class Format(val offset: Int, val bytes: Int, val channels: Int, val sampleRate: Int, val bits: Int, val encoding: Int, val frames: Int)

    fun decode(wav: ByteArray, stereoOut: FloatArray, outputRateHz: Int = 48_000): Int {
        require(wav.size in 44..MAX_BYTES) { "WAVE file length is outside supported bounds" }
        require(outputRateHz in 8_000..192_000) { "Output sample rate is outside supported bounds" }
        val format = parse(wav)
        val outputFrames = ((format.frames.toLong() * outputRateHz + format.sampleRate - 1) / format.sampleRate).toInt()
        require(outputFrames <= stereoOut.size / 2) { "Output buffer is too small" }
        for (frame in 0 until outputFrames) {
            val sourcePosition = frame.toDouble() * format.sampleRate / outputRateHz
            val first = sourcePosition.toInt().coerceAtMost(format.frames - 1)
            val second = (first + 1).coerceAtMost(format.frames - 1)
            val fraction = (sourcePosition - first).toFloat().coerceIn(0f, 1f)
            val left0 = sample(wav, format, first, 0)
            val right0 = if (format.channels == 1) left0 else sample(wav, format, first, 1)
            val left1 = sample(wav, format, second, 0)
            val right1 = if (format.channels == 1) left1 else sample(wav, format, second, 1)
            stereoOut[frame * 2] = (left0 + (left1 - left0) * fraction).coerceIn(-1f, 1f)
            stereoOut[frame * 2 + 1] = (right0 + (right1 - right0) * fraction).coerceIn(-1f, 1f)
        }
        return outputFrames
    }

    private fun parse(data: ByteArray): Format {
        require(ascii(data, 0, 4) == "RIFF" && ascii(data, 8, 4) == "WAVE") { "Not a RIFF/WAVE file" }
        val declared = u32(data, 4)
        require(declared + 8 <= data.size && declared >= 4) { "Invalid RIFF length" }
        var cursor = 12
        var channels = 0
        var sampleRate = 0
        var bits = 0
        var encoding = 0
        var blockAlign = 0
        var dataOffset = -1
        var dataSize = 0
        while (cursor + 8 <= data.size) {
            val chunk = ascii(data, cursor, 4)
            val size = u32(data, cursor + 4)
            val payload = cursor + 8
            require(size <= data.size - payload) { "WAVE chunk exceeds file bounds" }
            if (chunk == "fmt ") {
                require(size >= 16) { "WAVE format chunk is too short" }
                encoding = u16(data, payload)
                channels = u16(data, payload + 2)
                sampleRate = u32(data, payload + 4).toInt()
                blockAlign = u16(data, payload + 12)
                bits = u16(data, payload + 14)
            } else if (chunk == "data") {
                dataOffset = payload
                dataSize = size.toInt()
            }
            val next = payload.toLong() + size + (size and 1L)
            require(next <= data.size) { "Invalid WAVE chunk padding" }
            cursor = next.toInt()
        }
        require(encoding == 1 || encoding == 3) { "Only PCM and IEEE float WAVE are supported" }
        require(channels in 1..2 && sampleRate in 8_000..192_000) { "Unsupported WAVE channel count or sample rate" }
        require(if (encoding == 3) bits == 32 else bits in setOf(8, 16, 24, 32)) { "Unsupported WAVE sample depth" }
        val bytes = bits / 8
        require(blockAlign == channels * bytes && dataOffset >= 0 && dataSize % blockAlign == 0) { "Invalid WAVE block alignment" }
        val frames = dataSize / blockAlign
        require(frames > 0) { "WAVE has no sample frames" }
        return Format(dataOffset, bytes, channels, sampleRate, bits, encoding, frames)
    }

    private fun sample(data: ByteArray, f: Format, frame: Int, channel: Int): Float {
        val at = f.offset + frame * f.channels * f.bytes + channel * f.bytes
        if (f.encoding == 3) return Float.fromBits(i32(data, at)).takeIf { it.isFinite() }?.coerceIn(-1f, 1f) ?: 0f
        return when (f.bits) {
            8 -> ((data[at].toInt() and 0xff) - 128) / 128f
            16 -> s16(data, at) / 32768f
            24 -> {
                var value = (data[at].toInt() and 0xff) or ((data[at + 1].toInt() and 0xff) shl 8) or ((data[at + 2].toInt() and 0xff) shl 16)
                if (value and 0x800000 != 0) value = value or -0x1000000
                value / 8_388_608f
            }
            else -> (i32(data, at).toDouble() / 2_147_483_648.0).toFloat()
        }.coerceIn(-1f, 1f)
    }

    private fun ascii(data: ByteArray, at: Int, count: Int) = String(data, at, count, Charsets.US_ASCII)
    private fun u16(data: ByteArray, at: Int) = (data[at].toInt() and 0xff) or ((data[at + 1].toInt() and 0xff) shl 8)
    private fun s16(data: ByteArray, at: Int) = u16(data, at).toShort().toInt()
    private fun u32(data: ByteArray, at: Int) = (data[at].toLong() and 0xff) or ((data[at + 1].toLong() and 0xff) shl 8) or ((data[at + 2].toLong() and 0xff) shl 16) or ((data[at + 3].toLong() and 0xff) shl 24)
    private fun i32(data: ByteArray, at: Int) = u32(data, at).toInt()
}
