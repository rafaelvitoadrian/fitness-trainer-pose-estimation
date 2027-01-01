package id.formlab.app

import android.media.*
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import kotlinx.coroutines.*
import org.json.JSONObject
import kotlin.math.*

// Read monotonically increasing presentation timestamps. Random seeks with
// MediaMetadataRetriever can skip frames near the end of short H.264 clips.
private fun Image.grid(rotation:Int,marker:Boolean):ByteArray {
    val channels=planes
    val crop=cropRect
    val buffers=channels.map {it.buffer}
    fun value(c:Int,x:Int,y:Int):Int {
        val p=channels[c]
        val b=buffers[c]
        return b.get(b.position()+y*p.rowStride+x*p.pixelStride).toInt() and 255
    }
    return ByteArray(192*144) {
        val u=(it%192+.5)/192
        val v=(it/192+.5)/144
        val x=crop.left+((when(rotation){90->v;180->1-u;270->1-v;else->u})*crop.width()).toInt()
        val y=crop.top+((when(rotation){90->1-u;180->1-v;270->u;else->v})*crop.height()).toInt()
        val l=value(0,x,y)
        if(!marker) l.toByte() else {
            val cb=value(1,x/2,y/2)-128
            val cr=value(2,x/2,y/2)-128
            val base=1.164*(l-16)
            val red=base+1.596*cr
            val green=base-.392*cb-.813*cr
            val blue=base+2.017*cb
            (if(min(red,blue)>max(110.0,green+55)) 1 else 0).toByte()
        }
    }
}

// Oreo decoders can drop consecutive IDR frames. For an intra-only
// interval we can request each sync frame by its exact extractor timestamp.
// Do not use this shortcut on inter-coded video: it would repeat keyframes.
private suspend fun trackIntra(
    a:android.content.Context,w:Workout,marks:List<JSONObject>,start:Double,extractor:MediaExtractor
):List<JSONObject>? {
    val first=(start*1e6).roundToLong()
    val times=mutableListOf<Long>()
    var next=first
    while(extractor.sampleTime>=0 && times.size<32) {
        currentCoroutineContext().ensureActive()
        val t=extractor.sampleTime
        if(extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC==0) return null
        if(t>=next-1000) {
            if(t>next+100000 || t>=w.duration*1e6) break
            times.add(t)
            next=max(next+100000,t+30000)
        }
        if(!extractor.advance()) break
    }
    if(times.isEmpty()) return null
    val reader=MediaMetadataRetriever()
    val output=mutableListOf<JSONObject>()
    val marker=marks.size==2
    var ref=ByteArray(0)
    try {
        if(w.video!=null) reader.setDataSource(a,w.video)
        else a.assets.openFd("sample.mp4").use { reader.setDataSource(it.fileDescriptor,it.startOffset,it.length) }
        for(time in times) {
            currentCoroutineContext().ensureActive()
            if(output.size+marks.size>=34) break
            val bitmap=reader.getFrameAtTime(time,MediaMetadataRetriever.OPTION_CLOSEST_SYNC) ?: return null
            val small=android.graphics.Bitmap.createScaledBitmap(bitmap,192,144,true)
            val colors=IntArray(192*144)
            small.getPixels(colors,0,192,0,0,192,144)
            if(small!==bitmap) small.recycle()
            bitmap.recycle()
            val grid=ByteArray(colors.size){
                val c=colors[it]
                val r=(c shr 16) and 255
                val g=(c shr 8) and 255
                val b=c and 255
                (if(!marker) (r+2*g+b)/4 else if(min(r,b)>max(110,g+55)) 1 else 0).toByte()
            }
            if(!marker && ref.isEmpty()) ref=grid
            else if(!appendHit(marks,output,grid,ref,time)) break
        }
    } finally { reader.release() }
    return output
}

private fun appendHit(marks:List<JSONObject>,result:MutableList<JSONObject>,grid:ByteArray,ref:ByteArray,time:Long):Boolean {
    val seed=marks.last()
    fun x(p:JSONObject)=(p.n("x")*192).toInt().toByte()
    fun y(p:JSONObject)=(p.n("y")*144).toInt().toByte()
    val last=result.lastOrNull() ?: seed
    val mode=if(marks.size>2) 2 else if(result.isEmpty()) 0 else 1
    val hit=Scorer.track(byteArrayOf(mode.toByte(),x(seed),y(seed),x(last),y(last))+ref+grid)
    if(!hit.optBoolean("Found")) return false
    result.add(json("x" to hit.n("X"),"y" to hit.n("Y"),"t" to time/1e6))
    return true
}

internal suspend fun trackVideo(a:android.content.Context,w:Workout,marks:List<JSONObject>,start:Double):List<JSONObject> {
    val video=MediaExtractor()
    val result=mutableListOf<JSONObject>()
    val marker=marks.size==2
    try {
        if(w.video!=null) video.setDataSource(a,w.video,null)
        else a.assets.openFd("sample.mp4").use { video.setDataSource(it.fileDescriptor,it.startOffset,it.length) }
        val track=(0 until video.trackCount).first {video.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/")==true}
        val format=video.getTrackFormat(track)
        val rotation=if(format.containsKey(MediaFormat.KEY_ROTATION)) format.getInteger(MediaFormat.KEY_ROTATION) else 0
        format.setInteger(MediaFormat.KEY_ROTATION,0)
        format.setInteger(MediaFormat.KEY_COLOR_FORMAT,MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
        video.selectTrack(track)
        val first=(start*1e6).roundToLong()
        video.seekTo(first,MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        if(android.os.Build.VERSION.SDK_INT<=27) {
            trackIntra(a,w,marks,start,video)?.let { return it }
            video.seekTo(first,MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
        }
        val codec=MediaCodec.createDecoderByType(checkNotNull(format.getString(MediaFormat.KEY_MIME)))
        try {
            codec.configure(format,null,null,0)
            codec.start()
            val info=MediaCodec.BufferInfo()
            var ended=false
            var next=first
            var ref=ByteArray(0)
            var stalls=0
            while(result.size+marks.size<34 && stalls<100) {
                currentCoroutineContext().ensureActive()
                if(!ended) {
                    val index=codec.dequeueInputBuffer(10000)
                    if(index>=0) {
                        val size=video.readSampleData(checkNotNull(codec.getInputBuffer(index)),0)
                        if(size<0){
                            codec.queueInputBuffer(index,0,0,0,MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                            ended=true
                        }else{
                            codec.queueInputBuffer(index,0,size,video.sampleTime,0)
                            video.advance()
                        }
                    }
                }
                val output=codec.dequeueOutputBuffer(info,10000)
                if(output<0){stalls++;continue}
                stalls=0
                try {
                    val time=info.presentationTimeUs
                    if(info.size>0 && time>=next-1000) {
                        if(time>next+100000 || time>=w.duration*1e6) break
                        val grid=checkNotNull(codec.getOutputImage(output)).use {it.grid(rotation,marker)}
                        if(!marker && ref.isEmpty()) ref=grid
                        else if(!appendHit(marks,result,grid,ref,time)) break
                        next=max(next+100000,time+30000)
                    }
                    if(info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM!=0) break
                } finally { codec.releaseOutputBuffer(output,false) }
            }
        } finally { codec.release() }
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
