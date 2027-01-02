package id.formlab.app

import android.content.Context
import android.media.MediaPlayer
import android.os.BatteryManager
import android.os.Build
import android.os.PowerManager
import android.os.SystemClock
import org.json.JSONArray

// The same WAV files are included in the APK and the browser's offline pack.
internal class Voice(private val context:Context):AutoCloseable {
    private var player:MediaPlayer?=null
    private var last=""
    private var next=0L
    fun cue(key:String){
        val now=SystemClock.elapsedRealtime()
        if(key.isEmpty() || now<next || (last==key && now<next+6500))return
        last=key
        next=now+3000
        close()
        try {
            val audio=MediaPlayer()
            player=audio
            context.assets.openFd("coach/$key.wav").use {
                audio.setDataSource(it.fileDescriptor,it.startOffset,it.length)
            }
            audio.setOnPreparedListener { if(it===player) it.start() }
            audio.setOnErrorListener { _,_,_->close();true }
            audio.prepareAsync()
        } catch(_:Exception){ close() }
    }
    override fun close(){player?.release(); player=null}
}

internal class Performance(private val context:Context) {
    private var last=0L
    private var intervals=0
    private var active=0L
    private val samples=JSONArray()
    private fun battery()=context.getSystemService(BatteryManager::class.java)?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)?.takeIf{it in 0..100}?.let{"$it%"} ?: "—"
    private fun temperature():String{
        val data=context.registerReceiver(null,android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED))
        val raw=data?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE,Int.MIN_VALUE) ?: Int.MIN_VALUE
        return if(raw==Int.MIN_VALUE)"—" else (raw/10.0).fmt()+" °C"
    }
    private val initial=battery()
    private val heatStart=temperature()
    fun pause(){last=0;start=0;n=0;latency=0.0}
    fun report(requested:String,actual:String,width:Int,height:Long):String{
        val mode=if(requested==actual)actual else "auto → $actual"
        val summary=Scorer.benchmark(json("Latency" to samples,"Intervals" to intervals,"ActiveMS" to active))
        val rt=Runtime.getRuntime()
        return "$mode · Android ${Build.VERSION.RELEASE} · CPU · ${width}×$height · $summary · Heap JVM akhir ${(rt.totalMemory()-rt.freeMemory())/1048576} MiB · Baterai $initial → ${battery()} · Suhu baterai $heatStart → ${temperature()}"
    }
    private var start=0L
    private var n=0
    private var latency=0.0
    private var label=""
    fun update(ms:Double):String {
        val now=SystemClock.elapsedRealtime()
        samples.put(ms)
        if(last>0){intervals++;active+=now-last}
        last=now
        if(start==0L)start=now
        n++; latency+=ms
        if(now-start>=1200){
            val fps=(n-1)*1000.0/(now-start)
            val runtime=Runtime.getRuntime()
            val heap=(runtime.totalMemory()-runtime.freeMemory())/1048576
            label="${fps.fmt()} FPS · ${(latency/n).toInt()} ms · JVM $heap MB"
            val battery=context.getSystemService(BatteryManager::class.java)
                ?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
            if(battery!=null && battery in 0..100) label+=" · $battery%"
            if(Build.VERSION.SDK_INT>=29){
                val heat=context.getSystemService(PowerManager::class.java)?.currentThermalStatus
                if(heat!=null)label+=when(heat){0->" · Normal";1,2->" · Hangat";else->" · Panas"}
            }
            start=0; n=0; latency=0.0
        }
        return label
    }
}

internal class ModelProbe {
    private val timings=JSONArray()
    private var warm=false
    fun record(ms:Double):String? {
        if(!warm){warm=true; return null}
        timings.put(ms)
        return if(timings.length()==6) Scorer.model(timings) else null
    }
}
