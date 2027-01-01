package id.formlab.app

import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import kotlinx.coroutines.*
import org.json.JSONObject
import kotlin.math.*

private fun MediaMetadataRetriever.grid(t:Double,marker:Boolean):ByteArray {
    val frame=checkNotNull(frameAt((t*1e6).roundToLong(),384,288))
    val scaled=Bitmap.createScaledBitmap(frame,192,144,true)
    val rgb=IntArray(192*144)
    try { scaled.getPixels(rgb,0,192,0,0,192,144) }
    finally { scaled.recycle(); if(scaled!==frame) frame.recycle() }
    return ByteArray(rgb.size) {
        val c=rgb[it]
        val r=(c shr 16) and 255
        val g=(c shr 8) and 255
        val b=c and 255
        (if(!marker) (r+2*g+b)/4 else if(min(r,b)>max(110,g+55)) 1 else 0).toByte()
    }
}

internal suspend fun trackVideo(a:android.content.Context,w:Workout,marks:List<JSONObject>,start:Double):List<JSONObject> {
    val video=MediaMetadataRetriever()
    val result=mutableListOf<JSONObject>()
    try {
        if(w.video!=null) video.setDataSource(a,w.video)
        else a.assets.openFd("sample.mp4").use { video.setDataSource(it.fileDescriptor,it.startOffset,it.length) }
        val marker=marks.size==2
        val seed=marks.last()
        val reference=if(marker) ByteArray(0) else video.grid(start,false)
        fun x(p:JSONObject)=(p.n("x")*192).toInt().toByte()
        fun y(p:JSONObject)=(p.n("y")*144).toInt().toByte()
        for(i in (if(marker) 0 else 1)..(34-marks.size-(if(marker) 1 else 0))) {
            currentCoroutineContext().ensureActive()
            val t=start+i*.1
            if(t>=w.duration) break
            val last=result.lastOrNull() ?: seed
            val mode=if(!marker) 2 else if(i==0) 0 else 1
            val packet=byteArrayOf(mode.toByte(),x(seed),y(seed),x(last),y(last))+reference+video.grid(t,marker)
            val hit=Scorer.track(packet)
            if(!hit.optBoolean("Found")) break
            result.add(json("x" to hit.n("X"),"y" to hit.n("Y"),"t" to t))
        }
    } finally { video.release() }
    return result
}

@Composable internal fun BarTracker(a:MainActivity,w:Workout) {
    val before=a.marks
    val scope=rememberCoroutineScope()
    var job by remember(w){mutableStateOf<Job?>(null)}
    if(before.size<2 || before.size>=34) return
    if(w.video==null && !w.sample) { Note("Buka video asli untuk melacak barbel.");return }
    val marker=before.size==2
    Note(if(marker) "Pasang satu penanda magenta pada ujung barbel atau ketuk titik bertekstur untuk mengikutinya." else "Lacak dari titik terakhir. Periksa hasil dan urungkan titik yang keliru.")
    TextButton(onClick={
        if(job!=null){job?.cancel();job=null}
        else {
            a.playing=false
            val start=if(marker) a.cursor else before.last().n("t")
            job=scope.launch {
                try {
                    val added=withContext(Dispatchers.Default){trackVideo(a,w,before,start)}
                    if(a.workout===w && a.measure && a.marks===before) {
                        a.marks=before+added
                        a.cursor=added.lastOrNull()?.n("t") ?: start
                        a.toast(if(a.marks.size==34) "Lintasan penuh. Periksa titik." else "Pelacakan berhenti. Periksa titik terakhir atau lanjutkan manual.")
                    }
                } catch(e:CancellationException){ throw e }
                catch(_:Exception){ a.toast("Video tidak dapat dibaca. Tandai secara manual.") }
                finally { if(job===coroutineContext[Job]) job=null }
            }
        }
    }){Text(if(job!=null) "Batalkan pelacakan" else if(marker) "Lacak penanda magenta" else "Lacak dari titik terakhir")}
}
