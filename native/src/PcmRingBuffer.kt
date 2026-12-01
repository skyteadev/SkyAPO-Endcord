package sky.micgain

import java.util.concurrent.atomic.AtomicLong

/** Bounded, allocation-free stereo SPSC queue for a decoder thread feeding the capture thread. */
class PcmRingBuffer(capacityFrames: Int = 48_000) {
    private val capacity = capacityFrames.also { require(it in 256..480_000) }
    private val left = FloatArray(capacity)
    private val right = FloatArray(capacity)
    private val read = AtomicLong(0)
    private val write = AtomicLong(0)
    private val dropped = AtomicLong(0)
    private val underflows = AtomicLong(0)
    private val consumed = AtomicLong(0)

    val capacityFrames: Int get() = capacity
    val queuedFrames: Int get() = (write.get() - read.get()).coerceIn(0, capacity.toLong()).toInt()
    val droppedFrames: Long get() = dropped.get()
    val underflowFrames: Long get() = underflows.get()
    val consumedFrames: Long get() = consumed.get()

    /** One producer only. Frames that would exceed capacity are dropped, never block the decoder. */
    fun offer(interleaved: FloatArray, frames: Int): Int {
        require(frames >= 0 && frames <= interleaved.size / 2)
        var w = write.get()
        val r = read.get()
        val accepted = minOf(frames, (capacity - (w - r).coerceIn(0, capacity.toLong())).toInt())
        for (i in 0 until accepted) {
            val slot = ((w + i) % capacity).toInt()
            left[slot] = finite(interleaved[i * 2])
            right[slot] = finite(interleaved[i * 2 + 1])
        }
        // Publish only after both channels are written.
        w += accepted
        write.set(w)
        dropped.addAndGet((frames - accepted).toLong())
        return accepted
    }

    /** One consumer only. Missing frames are zero-filled and counted; playback never waits on decode. */
    fun poll(interleaved: FloatArray, frames: Int): Int {
        require(frames >= 0 && frames <= interleaved.size / 2)
        var r = read.get()
        val w = write.get()
        val available = minOf(frames.toLong(), (w - r).coerceAtLeast(0)).toInt()
        for (i in 0 until available) {
            val slot = ((r + i) % capacity).toInt()
            interleaved[i * 2] = left[slot]
            interleaved[i * 2 + 1] = right[slot]
        }
        interleaved.fill(0f, available * 2, frames * 2)
        r += available
        read.set(r)
        consumed.addAndGet(available.toLong())
        underflows.addAndGet((frames - available).toLong())
        return available
    }

    fun clear() {
        read.set(write.get())
    }

    private fun finite(value: Float) = if (value.isFinite()) value.coerceIn(-1f, 1f) else 0f
}
