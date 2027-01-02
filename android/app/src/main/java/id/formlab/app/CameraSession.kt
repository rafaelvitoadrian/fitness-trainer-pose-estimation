package id.formlab.app

import android.annotation.SuppressLint
import android.os.Handler
import android.os.Looper
import android.util.Rational
import android.util.Size
import androidx.activity.ComponentActivity
import androidx.camera.core.*
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.video.*
import androidx.camera.view.PreviewView
import androidx.compose.runtime.*
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ExecutorService


internal data class LiveStats(
    val seconds: Int = 0,
    val count: Int = 0,
    val set: Int = 1,
    val score: String = "—",
    val angle: String = "—",
    val hint: String = "Menyiapkan kamera…",
    val points: JSONArray = JSONArray(),
    val level:String="",
    val voice:String="",
    val detected:String="",
    val remaining:Int=0,
    val resumed:Boolean=false,
    val trendSet:Int=0,val metrics:String="",val visibility:Int=0
)

internal fun cameraLimit(sets:Int,goal:Int,hold:Boolean,rest:Int):Int {
    val budget=sets*(goal*(if(hold)1 else 4)+15)+(sets-1)*rest
    return ((budget+59)/60).coerceIn(3,10)*60
}

internal class CameraSession(
    private val host: ComponentActivity,
    private val config: JSONObject,
    private val worker: ExecutorService,
    private val file: File,
    private val workout: LiveWorkout,
    private val end: (Boolean, String?) -> Unit
) {
    val label = config.getString("label")
    var variant by mutableStateOf(config.getString("model"))
        private set
    private var probe=if(variant=="auto")ModelProbe() else null
    private val coachAudio=config.optBoolean("voice")
    private val timerAudio=config.optBoolean("restAudio")
    fun skipRest(){workout.skipRest()}
    private val voice=if(coachAudio||timerAudio) Voice(host) else null
    private val meter=if(config.optBoolean("stats")) Performance(host) else null
    val front = config.getBoolean("front")
    val hold = config.getBoolean("hold")
    val goal = config.getInt("goal")
    val sets = config.getInt("sets")
    private val limitMs=cameraLimit(sets,goal,hold,config.i("rest"))*1000L
    private val power=host.getSystemService(android.os.PowerManager::class.java)
    private var nextCheck=0L
    private var hot=false
    private var paused=false
    val preview = PreviewView(host).apply {
        implementationMode = PreviewView.ImplementationMode.COMPATIBLE
        scaleType = PreviewView.ScaleType.FIT_CENTER
    }
    val portrait = host.resources.configuration.orientation == android.content.res.Configuration.ORIENTATION_PORTRAIT
    var stats by mutableStateOf(LiveStats())
        private set
    var stopping by mutableStateOf(false)
        private set
    private val handler = Handler(Looper.getMainLooper())
    private val main = ContextCompat.getMainExecutor(host)
    private var provider: ProcessCameraProvider? = null
    private var analysis: ImageAnalysis? = null
    private var recording: Recording? = null
    private var engine: PoseEngine? = null
    private var started = false
    private var closed = false
    private var failure: String? = null
    private var origin = -1L
    private var previous = -100L
    @Volatile private var accepting = true

    fun start() {
        if (started || stopping) return
        started = true
        worker.execute {
            try {
                val model = PoseEngine(host.applicationContext, if(probe!=null)"lite" else variant)
                engine = model
                main.execute { if (!stopping) prepare() }
            } catch (_: Exception) { failModel() }
            catch (_: LinkageError) { failModel() }
        }
    }
    private fun failModel() = main.execute { stop("Model gagal dimuat. Coba Lite atau perbarui aplikasi.") }

    private fun prepare() {
        val future = ProcessCameraProvider.getInstance(host)
        future.addListener({
            if (stopping) return@addListener
            try {
                val camera = future.get()
                provider = camera
                val lens = if (front) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
                val rotation = preview.display?.rotation ?: android.view.Surface.ROTATION_0
                val view = Preview.Builder().setTargetRotation(rotation).build()
                view.setSurfaceProvider(preview.surfaceProvider)
                val stream = ImageAnalysis.Builder().setTargetRotation(rotation)
                    .setResolutionSelector(ResolutionSelector.Builder()
                        .setResolutionStrategy(ResolutionStrategy(Size(640,480),
                            ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER)).build())
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
                analysis = stream
                val port = ViewPort.Builder(if(portrait) Rational(9,16) else Rational(16,9),rotation)
                    .setScaleType(ViewPort.FILL_CENTER).build()
                fun group() = UseCaseGroup.Builder().setViewPort(port).addUseCase(view).addUseCase(stream)
                try {
                    val recorder = Recorder.Builder().setQualitySelector(QualitySelector.fromOrderedList(
                        listOf(Quality.HD,Quality.SD), FallbackStrategy.higherQualityOrLowerThan(Quality.SD))).build()
                    val video = VideoCapture.withOutput(recorder)
                    video.targetRotation = rotation
                    camera.bindToLifecycle(host,lens,group().addUseCase(video).build())
                    record(recorder)
                } catch (_: Exception) {
                    // Some older HALs only support two simultaneous streams.
                    camera.unbindAll()
                    camera.bindToLifecycle(host,lens,group().build())
                    beginAnalysis()
                }
            } catch (_: Exception) { stop("Kamera tidak tersedia. Coba kamera lain.") }
        }, main)
        handler.postDelayed({ if (!stopping && !analyzing) stop("Kamera tidak merespons. Coba lagi.") }, 15000)
    }

    private var analyzing = false
    private fun beginAnalysis() {
        if (stopping || analyzing) return
        analyzing = true
        stats = stats.copy(hint="Pastikan seluruh tubuh terlihat.")
        analysis?.setAnalyzer(worker) { image ->
            try { analyze(image) }
            catch (_: Exception) { main.execute { stop("Pelacakan gagal. Coba model Lite.") } }
            finally { image.close() }
        }
        handler.postDelayed({ stop() },limitMs)
    }

    @SuppressLint("MissingPermission")
    private fun record(recorder: Recorder) {
        recording = recorder.prepareRecording(host, FileOutputOptions.Builder(file).build())
            .start(main) { event ->
                if (closed) return@start
                when(event) {
                    is VideoRecordEvent.Start -> beginAnalysis()
                    is VideoRecordEvent.Finalize -> {
                        recording = null
                        if (stopping) complete(!event.hasError() && file.length() > 0)
                        else beginAnalysis()
                    }
                }
            }
    }

    private fun analyze(image: ImageProxy) {
        if (!accepting) return
        val stamp = image.imageInfo.timestamp / 1000000L
        if (origin < 0) origin = stamp
        val ms = stamp-origin
        if (ms >= limitMs) return
        if(ms>=nextCheck && android.os.Build.VERSION.SDK_INT>=29){
            nextCheck=ms+5000
            hot=(power?.currentThermalStatus ?: 0)>=android.os.PowerManager.THERMAL_STATUS_MODERATE
        }
        val resting=workout.resting(ms/1000.0)
        val interval=when { resting && paused->450; hot->160; else->95 }
        if (ms - previous < interval) return
        previous = ms
        paused=resting
        val startNs=System.nanoTime()
        // LiveWorkout already has the stream dimensions during a break.
        val bitmap=if(resting)null else image.upright()
        val width=bitmap?.width ?: image.width
        val height=bitmap?.height ?: image.height
        val points=if(bitmap==null)JSONArray() else requireNotNull(engine).detect(bitmap,ms)
        val latency=(System.nanoTime()-startNs)/1000000.0
        probe?.let { test->
            val choice=test.record(latency)
            if(choice==null){
                main.execute { if(!stopping)stats=stats.copy(hint="Mengukur kecepatan model…",points=points) }
                return
            }
            probe=null
            engine?.close()
            val actual=try { engine=PoseEngine(host.applicationContext,choice);choice }
                catch(_:Exception){engine=PoseEngine(host.applicationContext,"lite");"lite"}
            workout.session.put("model",actual)
            main.execute { variant=actual }
            return
        }
        val frame = JSONObject().put("type","frame").put("id",config.getString("id"))
            .put("width",width).put("height",height).put("t",ms/1000.0).put("p",points)
        if(resting) meter?.pause()
        val update=workout.push(frame).copy(metrics=if(resting) "" else meter?.update(latency) ?: "")
        main.execute {
            if (!stopping) {
                stats=update
                if(update.resumed && timerAudio)voice?.cue("start")
                else if(coachAudio && update.remaining==0)voice?.cue(update.voice)
                if(workout.done) stop()
            }
        }
    }

    fun stop(message: String? = null) {
        if (stopping) return
        stopping = true
        accepting = false
        voice?.close()
        failure = message
        handler.removeCallbacksAndMessages(null)
        analysis?.clearAnalyzer()
        if (!worker.isShutdown) worker.execute { engine?.close(); engine=null; workout.close() }
        if (recording != null) {
            recording?.stop()
            handler.postDelayed({ complete(false) },5000)
        } else complete(false)
    }

    private fun complete(video: Boolean) {
        if (closed) return
        closed = true
        handler.removeCallbacksAndMessages(null)
        provider?.unbindAll()
        if(!worker.isShutdown) worker.execute {
            meter?.let {
                val data=workout.session
                if(data.n("ratio")>0 && failure==null) data.put("benchmark",it.report(config.s("model"),data.s("model"),data.i("width"),Math.round(data.i("width")/data.n("ratio"))))
            }
            main.execute { if(!host.isDestroyed) end(video,failure) }
        }
    }
}
