package sky.micgain

import kotlin.math.*

/** PCM-only DSP. No audio capture, network, Android permissions or playback. */
data class Settings(
    val micGainDb: Float = 0f, val musicGainDb: Float = 0f, val masterGainDb: Float = 0f,
    val micPan: Float = 0f, val musicPan: Float = 0f, val micPitch: Float = 0f,
    val micBass: Float = 0f, val micTreble: Float = 0f,
    val musicBass: Float = 0f, val musicTreble: Float = 0f,
    val micReverb: Float = 0f, val musicReverb: Float = 0f,
    val micCompressor: Boolean = false, val musicCompressor: Boolean = false,
    val micGate: Boolean = false, val micGateThreshold: Float = -55f,
    val musicDucking: Boolean = false, val musicDuckLevel: Float = .35f,
    val micEnabled: Boolean = true, val musicEnabled: Boolean = false,
    val driveMode: String = "off"
) {
    fun valid(): Settings {
        fun v(x: Float, lo: Float, hi: Float, fallback: Float = 0f) = if (x.isFinite()) x.coerceIn(lo, hi) else fallback
        return copy(micGainDb=v(micGainDb,-60f,12f), musicGainDb=v(musicGainDb,-60f,12f), masterGainDb=v(masterGainDb,-60f,6f),
            micPan=v(micPan,-1f,1f), musicPan=v(musicPan,-1f,1f), micPitch=v(micPitch,-10f,10f),
            micBass=v(micBass,-12f,12f), micTreble=v(micTreble,-12f,12f), musicBass=v(musicBass,-12f,12f), musicTreble=v(musicTreble,-12f,12f),
            micReverb=v(micReverb,0f,1f), musicReverb=v(musicReverb,0f,1f), micGateThreshold=v(micGateThreshold,-80f,-20f,-55f), musicDuckLevel=v(musicDuckLevel,.05f,1f,.35f),
            driveMode=when(driveMode){"off","soft","hard"->driveMode;else->"off"})
    }
}
private fun amp(db: Float) = 10.0.pow(db / 20.0).toFloat()
private fun db(x: Float) = (20 * log10(max(x, 1e-6f))).coerceAtLeast(-120f)
private fun finite(x: Float) = if (x.isFinite()) x.coerceIn(-1f,1f) else 0f
private fun smoothing(seconds: Double, rate: Int) = (1 - exp(-1 / (seconds * rate))).toFloat()
private class Meter { var peak = 0f; var square = 0.0; var n = 0
    fun add(x: Float) { peak=max(peak,abs(x)); square+=x.toDouble()*x; n++ }
    fun read() = Level(db(peak),db(if(n==0) 0f else sqrt(square/n).toFloat()))
}
data class Level(val peakDb: Float, val rmsDb: Float)
data class Meters(val mic: Level, val music: Level, val output: Level)

// Adaptation of XPI ring-buffer pitch algorithm: interpolated read and crossfade.
// Unlike the WebAudio implementation, write and read advance sample-by-sample.
private class Pitch(private val rate: Int) {
    private val size = 65536; private val buf = FloatArray(size)
    private val delay = (rate * .17).toInt(); private val fade = (rate * .043).toInt()
    private var w=0; private var r=0.0; private var old=0.0; private var xf=-1; private var last=0f
    fun reset(){buf.fill(0f);w=0;r=0.0;old=0.0;xf=-1;last=0f}
    private fun wrap(x: Double) = (x % size + size) % size
    private fun read(x: Double): Float { val i=x.toInt();val f=(x-i).toFloat();return buf[i]+f*(buf[(i+1)%size]-buf[i]) }
    fun step(x: Float, semitones: Float, speed: Double): Float {
        if(semitones==0f) { last=0f; return x }
        if(last!=semitones){reset();last=semitones;r=wrap(w-delay.toDouble())}
        buf[w]=x;w=(w+1)%size
        val dist=wrap(w-r)
        if(xf<0 && (dist<delay/2.0 || dist>delay*2.0)){old=r;r=wrap(w-delay.toDouble());xf=0}
        var y=read(r)
        if(xf>=0){val t=xf.toFloat()/fade;y=read(old)*(1-t)+y*t;old=wrap(old+speed);if(++xf>=fade)xf=-1}
        r=wrap(r+speed);return y
    }
}
// RBJ shelving biquad, normalized coefficients. 180/4200 Hz match XPI.
private class Shelf(private val rate: Int,private val hz: Double,private val high:Boolean){
    private var b0=1.0;private var b1=0.0;private var b2=0.0;private var a1=0.0;private var a2=0.0
    private var z1=0.0;private var z2=0.0;private var gain=Float.NaN
    fun reset(){z1=0.0;z2=0.0;gain=Float.NaN}
    fun configure(g:Float){if(g==gain)return;gain=g;val a=10.0.pow(g/40.0);val w=2*PI*hz/rate;val c=cos(w);val k=2*sqrt(a)*sin(w)/sqrt(2.0);val p=a+1;val m=a-1
        val den=if(high)p-m*c+k else p+m*c+k
        if(high){b0=a*(p+m*c+k)/den;b1=-2*a*(m+p*c)/den;b2=a*(p+m*c-k)/den;a1=2*(m-p*c)/den;a2=(p-m*c-k)/den}
        else{b0=a*(p-m*c+k)/den;b1=2*a*(m-p*c)/den;b2=a*(p-m*c-k)/den;a1=-2*(m+p*c)/den;a2=(p+m*c-k)/den}
    }
    fun step(x:Float):Float{val y=b0*x+z1;z1=b1*x-a1*y+z2;z2=b2*x-a2*y;return y.toFloat()}
}
// Lightweight feedback-delay reverb approximation, not WebAudio convolution parity.
private class Reverb(rate:Int, channel:Int){private val d=FloatArray((rate*(.037+channel*.013)).toInt());private var i=0
    fun reset(){d.fill(0f);i=0}
    fun step(x:Float, wet:Float):Float{val prev=d[i];d[i]=x+prev*.45f;i=(i+1)%d.size;return x*(1-.5f*wet)+prev*.5f*wet}
}
private class Comp(rate:Int){private var env=0f;private val attack=smoothing(.004,rate);private val release=smoothing(.18,rate);private val threshold=amp(-18f)
    fun reset(){env=0f}
    fun step(x:Float,on:Boolean):Float{if(!on)return x;val mag=abs(x);env+=(mag-env)*(if(mag>env)attack else release);return if(env>threshold)x*(threshold/env).pow(5f/6f) else x}
}
private class Bus(rate:Int){val low=Array(2){Shelf(rate,180.0,false)};val high=Array(2){Shelf(rate,4200.0,true)};val rev=Array(2){Reverb(rate,it)};val comp=Array(2){Comp(rate)}
    fun reset(){for(c in 0..1){low[c].reset();high[c].reset();rev[c].reset();comp[c].reset()}}
    fun configure(bass:Float,treble:Float){for(c in 0..1){low[c].configure(bass);high[c].configure(treble)}}
}
/** Single audio-thread ownership. Control thread publishes immutable Settings via volatile reference. */
class SkyMixer(val sampleRate:Int=48000){
    init{require(sampleRate in 16000..48000)}
    @Volatile private var config=Settings();fun configure(settings:Settings){config=settings.valid()}
    private val pitch=Pitch(sampleRate);private val micBus=Bus(sampleRate);private val musicBus=Bus(sampleRate)
    private var speechSq=0f;private var gate=1f;private var duck=1f;private var active=false;private var priorMic=true;private var priorMusic=false
    private val meterAlpha=smoothing(.03,sampleRate);private val gateAlpha=smoothing(.015,sampleRate);private val duckAlpha=smoothing(.04,sampleRate)
    private fun reset(){pitch.reset();micBus.reset();musicBus.reset();speechSq=0f;gate=1f;duck=1f;active=false}
    /** Input mic mono, music interleaved stereo, output interleaved stereo. Arrays caller-owned.
     * All output silent unless callActive AND permissionGranted AND !hostMuted.
     * In production those flags must originate from verified host lifecycle, not user toggles. */
    fun process(mic:FloatArray,music:FloatArray?,out:FloatArray,frames:Int,callActive:Boolean,permissionGranted:Boolean,hostMuted:Boolean):Meters{
        require(frames>=0 && frames<=mic.size && frames<=out.size/2 && (music==null||frames<=music.size/2));require(out!==mic && out!==music)
        val mm=Meter();val mu=Meter();val mo=Meter()
        if(!callActive||!permissionGranted||hostMuted){if(active)reset();out.fill(0f,0,frames*2);return Meters(mm.read(),mu.read(),mo.read())}
        active=true;val s=config
        if(priorMic!=s.micEnabled){pitch.reset();micBus.reset();speechSq=0f;gate=1f;priorMic=s.micEnabled}
        if(priorMusic!=s.musicEnabled){musicBus.reset();duck=1f;priorMusic=s.musicEnabled}
        micBus.configure(s.micBass,s.micTreble);musicBus.configure(s.musicBass,s.musicTreble)
        val mg=amp(s.micGainDb);val ug=amp(s.musicGainDb);val master=amp(s.masterGainDb);val speed=2.0.pow(s.micPitch/12.0);val threshold=amp(s.micGateThreshold);val thresholdSq=threshold*threshold
        for(i in 0 until frames){
            val m=if(s.micEnabled)pitch.step(finite(mic[i]),s.micPitch,speed)*mg else 0f;mm.add(m)
            speechSq+=(m*m-speechSq)*meterAlpha;val speaking=speechSq>=thresholdSq
            gate+=((if(s.micGate&&!speaking)0f else 1f)-gate)*gateAlpha
            duck+=((if(s.musicDucking&&speaking)s.musicDuckLevel else 1f)-duck)*duckAlpha
            for(c in 0..1){
                // Linear pan with unity gain at center and no gain boost at either edge.
                val mp=if(c==0) (1f-s.micPan.coerceAtLeast(0f)) else (1f+s.micPan.coerceAtMost(0f))
                val up=if(c==0) (1f-s.musicPan.coerceAtLeast(0f)) else (1f+s.musicPan.coerceAtMost(0f))
                var a=0f;var b=0f
                if(s.micEnabled){a=micBus.rev[c].step(m,s.micReverb)*mp;a=micBus.comp[c].step(micBus.high[c].step(micBus.low[c].step(a)),s.micCompressor)*gate}
                if(s.musicEnabled){b=finite(music?.get(i*2+c)?:0f)*ug;mu.add(b);b=musicBus.comp[c].step(musicBus.high[c].step(musicBus.low[c].step(b*up)),s.musicCompressor);b=musicBus.rev[c].step(b,s.musicReverb)*duck}
                val mixed=(a+b)*master
                val driven=when(s.driveMode){
                    "soft" -> (tanh(mixed*2.0)/tanh(2.0)).toFloat()
                    "hard" -> mixed.coerceIn(-.85f,.85f)
                    else -> mixed
                }
                val limited=if(driven.isFinite())driven.coerceIn(-.85f,.85f) else 0f;out[i*2+c]=limited;mo.add(limited)
            }
        }
        return Meters(mm.read(),mu.read(),mo.read())
    }
}
