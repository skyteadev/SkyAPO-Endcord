package sky.micgain

import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.atomic.AtomicInteger
import kotlin.math.pow

/** Allocation-free PCM16 gain stage. Input is clamped below full scale to keep output bounded. */
class Pcm16Gain(initialDb: Float = 0f) {
    private val multiplierBits = AtomicInteger(java.lang.Float.floatToRawIntBits(multiplier(initialDb)))

    fun setGainDb(db: Float) {
        multiplierBits.set(java.lang.Float.floatToRawIntBits(multiplier(db)))
    }

    fun process(buffer: ByteBuffer, validBytes: Int) {
        require(buffer.isDirect) { "Audio capture buffer must be direct" }
        require(validBytes in 0..buffer.capacity() && validBytes % 2 == 0) { "Invalid PCM16 byte count" }
        val gain = java.lang.Float.intBitsToFloat(multiplierBits.get())
        val view = buffer.duplicate().order(ByteOrder.nativeOrder())
        val n = validBytes / 2
        for (i in 0 until n) {
            val scaled = (view.getShort(i * 2) * gain).toInt().coerceIn(-31129, 31129)
            view.putShort(i * 2, scaled.toShort())
        }
    }

    private companion object {
        fun multiplier(db: Float): Float {
            val bounded = if (db.isFinite()) db.coerceIn(-12f, 12f) else 0f
            return 10.0.pow(bounded / 20.0).toFloat()
        }
    }
}
