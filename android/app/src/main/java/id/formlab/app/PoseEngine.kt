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

internal fun readGallery(context: Context, uri: Uri, variant: String, samples: Int,
                         cancelled: () -> Boolean, deliver: (JSONArray) -> Unit) {
    val video = MediaMetadataRetriever()
    try {
        video.setDataSource(context, uri)
        PoseEngine(context, variant).use { engine ->
            var chunk = JSONArray()
            for (i in 0 until samples) {
                if (cancelled()) return
                val bitmap = video.getScaledFrameAtTime(i * 100000L, MediaMetadataRetriever.OPTION_CLOSEST, 960, 960)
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
