package sky.micgain
import kotlin.math.*
fun main(){
 val n=480;val mic=FloatArray(n){.1f};val music=FloatArray(n*2){.05f};val out=FloatArray(n*2);val mixer=SkyMixer()
 fun run(active:Boolean=true,permission:Boolean=true,muted:Boolean=false, m:FloatArray=mic,u:FloatArray?=music)=mixer.process(m,u,out,n,active,permission,muted)
 fun near(x:Float,y:Float)=check(abs(x-y)<.0001f){"$x != $y"}
 var testCount=0
 fun test(name:String,block:()->Unit){block();testCount++;println("PASS $name")}
 test("default mic passthrough; music off"){run();near(out[0],.1f)}
 test("gain +6 dB"){mixer.configure(Settings(micGainDb=6f));run();near(out[0],.1f*10f.pow(.3f))}
 test("two bus sum"){mixer.configure(Settings(musicEnabled=true));run();near(out[0],.15f)}
 test("panning preserves unity at center and edges"){mixer.configure(Settings(micPan=1f,musicEnabled=false));run();near(out[0],0f);near(out[1],.1f);mixer.configure(Settings(micPan=0f));run();near(out[0],.1f);near(out[1],.1f)}
 test("host mute blocks both sources"){mixer.configure(Settings(musicEnabled=true));run(muted=true);check(out.all{it==0f})}
 test("inactive call silent"){run(active=false);check(out.all{it==0f})}
 test("permission denied silent"){run(permission=false);check(out.all{it==0f})}
 test("bounded output and NaN sanitization"){mixer.configure(Settings(micGainDb=1000f,masterGainDb=99f,musicGainDb=99f,musicEnabled=true));run(m=FloatArray(n){if(it==0)Float.NaN else 1f},u=FloatArray(n*2){1f});check(out.all{it.isFinite()&&abs(it)<=.85f})}
 test("music only"){mixer.configure(Settings(micEnabled=false,musicEnabled=true));run();near(out[0],.05f)}
 test("ducking settles"){mixer.configure(Settings(musicEnabled=true,musicDucking=true));repeat(150){run()};near(out.last(),.1f+.05f*.35f)}
 test("noise gate settles"){mixer.configure(Settings(micGate=true,micGateThreshold=-20f));repeat(100){run(m=FloatArray(n){.001f})};check(abs(out.last())<1e-6f)}
 test("EQ finite and bounded"){mixer.configure(Settings(micBass=12f,micTreble=-8f));repeat(10){run(m=FloatArray(n){(.15*sin(2*PI*100*it/48000)).toFloat()})};check(out.all{it.isFinite()&&abs(it)<=.85f})}
 test("reverb tail and reset"){mixer.configure(Settings(micReverb=1f));run(m=FloatArray(n){if(it==0).4f else 0f});var tail=false;repeat(10){run(m=FloatArray(n));if(out.any{abs(it)>.001f})tail=true};check(tail);run(muted=true);run(m=FloatArray(n));check(out.all{it==0f})}
 test("compressor reduces steady tone"){mixer.configure(Settings(micCompressor=true));repeat(100){run(m=FloatArray(n){.5f})};check(abs(out.last())<.3f)}
 test("pitch nonzero and bounded after warmup"){mixer.configure(Settings(micPitch=5f));var phase=0;repeat(120){run(m=FloatArray(n){(.2*sin(2*PI*440*phase++/48000)).toFloat()})};check(out.any{abs(it)>.02f});check(out.all{it.isFinite()&&abs(it)<=.85f})}
 test("meter units"){mixer.configure(Settings());run(active=false);val levels=run();near(levels.output.rmsDb,-20f)}
 test("safe setting bounds and invalid saturation fallback"){val s=Settings(micGainDb=Float.NaN,masterGainDb=100f,micPan=-3f,driveMode="invalid").valid();near(s.micGainDb,0f);near(s.masterGainDb,6f);near(s.micPan,-1f);check(s.driveMode=="off")}
 test("soft and hard saturation are bounded and distinct"){val input=FloatArray(n){.2f};mixer.configure(Settings(masterGainDb=6f,driveMode="soft"));run(m=input);val soft=out[100];mixer.configure(Settings(masterGainDb=6f,driveMode="hard"));run(m=input);val hard=out[100];check(soft.isFinite()&&hard.isFinite()&&abs(soft)<=.85f&&abs(hard)<=.85f);check(abs(soft-hard)>.01f)}
 test("music pan preserves unity and attenuates opposite side"){mixer.configure(Settings(micEnabled=false,musicEnabled=true,musicPan=1f));run();near(out[0],0f);near(out[1],.05f)}
 test("music bass and treble EQ remains finite"){mixer.configure(Settings(micEnabled=false,musicEnabled=true,musicBass=12f,musicTreble=12f));repeat(10){run()};check(out.all{it.isFinite()&&abs(it)<=.85f})}
 test("music reverb tail"){mixer.configure(Settings(micEnabled=false,musicEnabled=true,musicReverb=1f));run(u=FloatArray(n*2){if(it==0).4f else 0f});var tail=false;repeat(8){run(u=FloatArray(n*2));if(out.any{abs(it)>.001f})tail=true};check(tail)}
 test("music compressor reduces a steady tone"){mixer.configure(Settings(micEnabled=false,musicEnabled=true,musicCompressor=true));repeat(100){run(u=FloatArray(n*2){.5f})};check(abs(out.last())<.3f)}
 test("Clean preset applies bounded clean settings"){val s=PresetCatalog.apply("Clean",Settings(micGainDb=-10f,micBass=8f));near(s.micGainDb,6f);near(s.micBass,0f);check(s.driveMode=="off"&&!s.micCompressor)}
 test("Loud, Radio, Deep presets stay within safe ranges"){for(name in listOf("Loud","Radio","Deep")){val s=PresetCatalog.apply(name);check(s.micGainDb<=12f&&s.micBass in -12f..12f&&s.micTreble in -12f..12f&&s.driveMode in listOf("soft","hard","off"))}}
 test("unknown preset is rejected"){check(runCatching{PresetCatalog.apply("Tab Capture")}.isFailure)}
 test("bounded music queue wrap, underflow and clipping sanitization"){val q=PcmRingBuffer(256);val src=FloatArray(600){if(it==0)Float.NaN else 1.2f};check(q.offer(src,300)==256);check(q.droppedFrames==44L);val dst=FloatArray(520);check(q.poll(dst,260)==256);near(dst[0],0f);near(dst[2],1f);check(dst.takeLast(8).all{it==0f});check(q.underflowFrames==4L);val wrapped=FloatArray(8){-.25f};check(q.offer(wrapped,4)==4);val read=FloatArray(8);check(q.poll(read,4)==4);check(read.all{it==-.25f})}
 test("music queue clear drops stale queued audio"){val q=PcmRingBuffer(256);q.offer(FloatArray(20){.2f},10);q.clear();val dst=FloatArray(12);check(q.poll(dst,6)==0);check(dst.all{it==0f})}
 test("all bus settings remain persistent immutable values"){val before=Settings();val stored=PresetCatalog.apply("Radio",before).copy(musicEnabled=true,musicDucking=true,musicDuckLevel=.2f).valid();check(!before.musicEnabled&&!before.musicDucking);check(stored.musicEnabled&&stored.musicDucking);near(stored.musicDuckLevel,.2f)}
 test("WAVE PCM16 mono decodes to bounded stereo at source rate"){val wav=makeWav(floatArrayOf(.25f,-.5f),1,16,48000);val decoded=FloatArray(4);check(PcmWavDecoder.decode(wav,decoded,48000)==2);near(decoded[0],.25f);near(decoded[1],.25f);near(decoded[2],-.5f);near(decoded[3],-.5f)}
 test("WAVE PCM16 stereo preserves independent channels"){val wav=makeWav(floatArrayOf(.25f,-.25f,-.5f,.5f),2,16,48000);val decoded=FloatArray(4);check(PcmWavDecoder.decode(wav,decoded)==2);near(decoded[0],.25f);near(decoded[1],-.25f);near(decoded[2],-.5f);near(decoded[3],.5f)}
 test("WAVE PCM8 and PCM24 samples decode"){val pcm8=makeWav(floatArrayOf(-1f,0f,.5f),1,8,48000);val a=FloatArray(6);check(PcmWavDecoder.decode(pcm8,a)==3);check(a[0]<-.99f&&abs(a[2])<.02f&&a[4]>.45f);val pcm24=makeWav(floatArrayOf(-.5f,.5f),1,24,48000);val b=FloatArray(4);check(PcmWavDecoder.decode(pcm24,b)==2);check(abs(b[0]+.5f)<.001f&&abs(b[2]-.5f)<.001f)}
 test("WAVE IEEE float NaN is sanitized and output is bounded"){val wav=makeWav(floatArrayOf(Float.NaN,1.5f),1,32,48000,encoding=3);val decoded=FloatArray(4);PcmWavDecoder.decode(wav,decoded);check(decoded.all{it.isFinite()&&abs(it)<=1f});near(decoded[0],0f);near(decoded[2],1f)}
 test("WAVE decoder resamples with linear interpolation"){val wav=makeWav(floatArrayOf(0f,1f),1,16,24000);val decoded=FloatArray(8);check(PcmWavDecoder.decode(wav,decoded,48000)==4);check(decoded[0]==0f&&decoded[2]>0f&&decoded[4]>.9f&&decoded[6]>.9f)}
 test("WAVE decoder rejects malformed, unsupported, and oversized output") {val wav=makeWav(floatArrayOf(.1f),1,16,48000);check(runCatching{PcmWavDecoder.decode(byteArrayOf(1,2,3),FloatArray(8))}.isFailure);check(runCatching{PcmWavDecoder.decode(wav,FloatArray(0))}.isFailure);val bad=wav.copyOf().also{it[20]=3};check(runCatching{PcmWavDecoder.decode(bad,FloatArray(8))}.isFailure)}
 test("decoded local music feeds bounded mixer output"){val decoded=FloatArray(4);PcmWavDecoder.decode(makeWav(floatArrayOf(.2f,.1f,.2f,.1f),2,16,48000),decoded);val q=PcmRingBuffer(256);check(q.offer(decoded,2)==2);val musicBlock=FloatArray(4);check(q.poll(musicBlock,2)==2);mixer.configure(Settings(micEnabled=false,musicEnabled=true));mixer.process(FloatArray(n),musicBlock,out,2,true,true,false);near(out[0],.2f);near(out[1],.1f)}
 test("full 48 kHz DSP block meets 10 ms budget on the current JVM"){val bench=SkyMixer(48000);bench.configure(Settings(micGainDb=6f,musicGainDb=-8f,masterGainDb=2f,micPan=.25f,musicPan=-.2f,micPitch=2f,micBass=3f,micTreble=-2f,musicBass=2f,musicTreble=3f,micReverb=.2f,musicReverb=.1f,micCompressor=true,musicCompressor=true,micGate=true,musicDucking=true,musicEnabled=true,driveMode="soft"));val micBlock=FloatArray(480){(.15*sin(2*PI*440*it/48000)).toFloat()};val musicBlock=FloatArray(960){(.08*sin(2*PI*220*(it/2)/48000)).toFloat()};val output=FloatArray(960);repeat(100){bench.process(micBlock,musicBlock,output,480,true,true,false)};val start=System.nanoTime();repeat(800){bench.process(micBlock,musicBlock,output,480,true,true,false)};val ms=(System.nanoTime()-start)/800_000_000.0;println("DSP benchmark: %.3f ms per 10 ms PCM block on current JVM".format(ms));check(ms<10.0){"DSP block exceeded realtime budget: $ms ms"}}
 test("capture PCM16 gain and bounded peak") {
  val pcm=java.nio.ByteBuffer.allocateDirect(10).order(java.nio.ByteOrder.nativeOrder())
  val input=shortArrayOf(0,4096,-4096,32767,-32768)
  input.forEachIndexed { i,s -> pcm.putShort(i*2,s) }
  val gain=Pcm16Gain(6f);gain.process(pcm,10)
  check(pcm.getShort(0).toInt()==0 && pcm.getShort(2)>input[1])
  check(pcm.getShort(6).toInt()<=31129 && pcm.getShort(8).toInt()>=-31129)
 }
 test("capture PCM16 rejects invalid buffer lengths") {
  val gain=Pcm16Gain();val pcm=java.nio.ByteBuffer.allocateDirect(4)
  check(runCatching { gain.process(pcm,3) }.isFailure)
  check(runCatching { gain.process(java.nio.ByteBuffer.allocate(4),4) }.isFailure)
 }
 println("$testCount tests passed; synthetic PCM only")
}

private fun makeWav(samples:FloatArray,channels:Int,bits:Int,sampleRate:Int,encoding:Int=1):ByteArray{
 val bytes=bits/8;val dataSize=samples.size*bytes;val pad=dataSize and 1;val result=ByteArray(44+dataSize+pad);val b=java.nio.ByteBuffer.wrap(result).order(java.nio.ByteOrder.LITTLE_ENDIAN)
 fun id(text:String){b.put(text.toByteArray(Charsets.US_ASCII))}
 id("RIFF");b.putInt(36+dataSize+pad);id("WAVE");id("fmt ");b.putInt(16);b.putShort(encoding.toShort());b.putShort(channels.toShort());b.putInt(sampleRate);b.putInt(sampleRate*channels*bytes);b.putShort((channels*bytes).toShort());b.putShort(bits.toShort());id("data");b.putInt(dataSize)
 for(sample in samples) when{encoding==3->{b.putInt(java.lang.Float.floatToRawIntBits(sample))};bits==8->{b.put((128+(sample.coerceIn(-1f,1f)*127).roundToInt()).toByte())};bits==16->{b.putShort((sample.coerceIn(-1f,1f)*32767).roundToInt().toShort())};bits==24->{val value=(sample.coerceIn(-1f,1f)*8388607).roundToInt();b.put(value.toByte());b.put((value shr 8).toByte());b.put((value shr 16).toByte())};bits==32->{b.putInt((sample.coerceIn(-1f,1f)*2147483647.0).roundToInt())};else->error("Unsupported test depth")}
 return result
}
