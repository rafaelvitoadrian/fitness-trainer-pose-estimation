package id.formlab.app

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.camera.core.ImageProxy
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.poselandmarker.PoseLandmarker
import java.io.Closeable
import kotlin.math.round
import org.json.JSONArray
import org.json.JSONObject

internal val models = mapOf("lite" to "pose.task", "full" to "pose-full.task", "heavy" to "pose-heavy.task")

internal class PoseEngine(context: Context, variant: String) : Closeable {
    private val engine = PoseLandmarker.createFromOptions(context,
        PoseLandmarker.PoseLandmarkerOptions.builder()
            .setBaseOptions(BaseOptions.builder().setModelAssetPath(models.getValue(variant)).build())
            .setRunningMode(RunningMode.VIDEO)
            .setNumPoses(1)
            .setMinPoseDetectionConfidence(0.45f)
            .setMinPosePresenceConfidence(0.5f)
            .build())

    // Each inference owns its bitmap. VIDEO mode keeps tracking state confined to one worker.
    fun detect(bitmap: Bitmap, ms: Long): JSONArray {
        val image = if (bitmap.config == Bitmap.Config.ARGB_8888) bitmap else
            bitmap.copy(Bitmap.Config.ARGB_8888, false).also { bitmap.recycle() }
        fun rounded(n: Float) = round(n * 10000.0) / 10000.0
        return BitmapImageBuilder(image).build().use { input ->
            val points = JSONArray()
            engine.detectForVideo(input, ms).landmarks().firstOrNull()?.forEach {
                points.put(JSONArray().put(rounded(it.x())).put(rounded(it.y()))
                    .put(rounded(it.visibility().orElse(0f))).put(rounded(it.z())))
            }
            points
        }
    }
    override fun close() = engine.close()
}

internal fun ImageProxy.upright(): Bitmap {
    val image = toBitmap()
    val crop = cropRect
    val rotation = Matrix().apply { postRotate(imageInfo.rotationDegrees.toFloat()) }
    val upright = Bitmap.createBitmap(image, crop.left, crop.top, crop.width(), crop.height(), rotation, true)
    if (image !== upright) image.recycle()
    return upright
}

// getScaledFrameAtTime is API 27+. Android 8.0 still supports closest-frame
// extraction. Scale its decoded image to the same bounds before inference.
internal fun MediaMetadataRetriever.frameAt(us:Long,maxWidth:Int,maxHeight:Int):Bitmap? {
    if(android.os.Build.VERSION.SDK_INT>=27)
        return getScaledFrameAtTime(us,MediaMetadataRetriever.OPTION_CLOSEST,maxWidth,maxHeight)
    val original=getFrameAtTime(us,MediaMetadataRetriever.OPTION_CLOSEST) ?: return null
    val scale=minOf(maxWidth.toDouble()/original.width,maxHeight.toDouble()/original.height,1.0)
    if(scale==1.0) return original
    val scaled=Bitmap.createScaledBitmap(original,round(original.width*scale).toInt().coerceAtLeast(1),
        round(original.height*scale).toInt().coerceAtLeast(1),true)
    if(scaled!==original) original.recycle()
    return scaled
}

internal fun readGallery(context: Context, uri: Uri, variant: String, samples: Int,
                         cancelled: () -> Boolean, selected:(String)->Unit={}, deliver: (JSONArray) -> Unit) {
    val video = MediaMetadataRetriever()
    try {
        video.setDataSource(context, uri)
        var chosen=variant
        if(variant=="auto"){
            chosen="lite"
            val probe=ModelProbe()
            PoseEngine(context,"lite").use { engine->
                for(i in 0..6){
                    if(cancelled())return
                    val bitmap=video.frameAt(i.coerceAtMost(samples-1)*100000L,960,960) ?: break
                    val start=System.nanoTime()
                    engine.detect(bitmap,i*100L)
                    probe.record((System.nanoTime()-start)/1000000.0)?.let {chosen=it}
                }
            }
        }
        val detector=try{PoseEngine(context,chosen)}catch(e:Exception){
            if(variant!="auto")throw e
            chosen="lite"
            PoseEngine(context,chosen)
        }
        detector.use { engine ->
            selected(chosen)
            var chunk = JSONArray()
            for (i in 0 until samples) {
                if (cancelled()) return
                val bitmap = video.frameAt(i * 100000L, 960, 960)
                val p = bitmap?.let { engine.detect(it, i * 100L) } ?: JSONArray()
                chunk.put(JSONObject().put("t", i / 10.0).put("p", p))
                if (chunk.length() == 6 || i == samples - 1) {
                    deliver(chunk)
                    chunk = JSONArray()
                }
            }
        }
    } finally {
        video.release()
    }
}
