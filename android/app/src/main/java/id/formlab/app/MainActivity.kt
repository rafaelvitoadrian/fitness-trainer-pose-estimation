package id.formlab.app

import android.Manifest
import android.annotation.SuppressLint
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.print.PrintManager
import android.util.Base64
import android.view.ViewGroup.LayoutParams
import android.view.WindowManager
import android.webkit.*
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.ui.graphics.Color
import androidx.core.view.WindowCompat
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONObject
import java.io.*
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

private const val ORIGIN = "https://appassets.androidplatform.net"
private val syncPath = Regex("/api/sessions(/[0-9-]+)?")
private val recordingPath = Regex("/recording/[0-9-]+[.]mp4")

class MainActivity : ComponentActivity() {
    private lateinit var studio: WebView
    private val worker = Executors.newSingleThreadExecutor()
    private val generation = AtomicInteger()
    private var active by mutableStateOf<CameraSession?>(null)
    internal val currentWorkout get() = active
    private var pending: JSONObject? = null
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var source: Uri? = null
    private var download: ByteArray? = null
    private val recordings by lazy { File(cacheDir, "sessions").apply { mkdirs() } }

    private val pick = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        source = uri
        chooser?.onReceiveValue(uri?.let { arrayOf(it) })
        chooser = null
    }
    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { allowed ->
        val request = pending ?: return@registerForActivityResult
        pending = null
        if (allowed) startCamera(request)
        else notifyCamera(request, "Izinkan akses kamera di Setelan aplikasi, lalu coba lagi.")
    }
    private val save = registerForActivityResult(ActivityResultContracts.CreateDocument("*/*")) { uri ->
        val bytes = download
        download = null
        if (uri != null && bytes != null) worker.execute {
            try {
                requireNotNull(contentResolver.openOutputStream(uri)).use { it.write(bytes) }
            } catch (_: Exception) { runOnUiThread { toast("Gagal menyimpan berkas.") } }
        }
    }

    private fun toast(message: String) = Toast.makeText(this, message, Toast.LENGTH_LONG).show()
    private fun emit(channel: String, event: JSONObject, reply: ((String) -> Unit)? = null) {
        runOnUiThread {
            if (!isDestroyed) studio.evaluateJavascript("window.$channel?.($event)") { reply?.invoke(it ?: "null") }
        }
    }
    private fun notifyCamera(config: JSONObject, error: String) {
        emit("formlabCapture", JSONObject().put("id", config.getString("id"))
            .put("type", "error").put("message", error))
    }
    private fun startCamera(cfg: JSONObject) {
        if (active != null || pending != null) return
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            pending = cfg
            permission.launch(Manifest.permission.CAMERA)
            return
        }
        val id = cfg.getString("id")
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LOCKED
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        val file = File(recordings, "$id.mp4")
        active = CameraSession(this, cfg, worker, file,
            send = { event, reply -> emit("formlabCapture",event,reply) },
            end = { video, error ->
                active = null
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                if (error != null) {
                    file.delete()
                    notifyCamera(cfg, error)
                } else {
                    recordings.listFiles()?.filter { it != file || !video }?.forEach { it.delete() }
                    emit("formlabCapture", JSONObject().put("id", id).put("type","end").put("video",video))
                    if(!video) toast("Pose tersimpan tanpa rekaman. Perangkat tidak mendukung perekaman bersamaan.")
                }
            })
    }

    inner class Bridge {
        @JavascriptInterface fun camera(json: String) {
            val cfg = runCatching { JSONObject(json) }.getOrNull() ?: return
            if (!cfg.optString("id").matches(Regex("[0-9-]{7,43}")) || cfg.optString("model") !in models) return
            runOnUiThread { startCamera(cfg) }
        }
        @JavascriptInterface fun gallery(id: String, variant: String, samples: Int) {
            val job = generation.incrementAndGet()
            runOnUiThread {
                val uri = source
                worker.execute {
                    fun post(result: JSONObject) = emit("formlabGallery", result.put("id",id))
                    try {
                        require(samples in 1..1800 && variant in models)
                        readGallery(this@MainActivity, requireNotNull(uri), variant, samples,
                            cancelled = { job != generation.get() },
                            deliver = { post(JSONObject().put("type","frames").put("frames",it)) })
                        post(JSONObject().put("type","end"))
                    } catch (_: Exception) {
                        post(JSONObject().put("type","error").put("message",
                            "Video tidak dapat dibaca. Coba MP4 H.264 atau model Lite."))
                    }
                }
            }
        }
        @JavascriptInterface fun cancelGallery() { generation.incrementAndGet() }
        @JavascriptInterface fun printReport() = runOnUiThread {
            getSystemService(PrintManager::class.java).print("Formlab", studio.createPrintDocumentAdapter("Formlab"), null)
        }
        @JavascriptInterface fun save(name: String, value: String) {
            if (!name.matches(Regex("formlab[.](csv|webm|gif)"))) return
            val bytes = Base64.decode(value,Base64.DEFAULT)
            runOnUiThread { download = bytes; save.launch(name) }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        recordings.listFiles()?.forEach { it.delete() }
        studio = WebView(this).apply {
            // A wrap-content WebView can report a zero CSS viewport height inside AndroidView.
            layoutParams = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT)
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.allowFileAccess = false
            settings.mediaPlaybackRequiresUserGesture = false
            addJavascriptInterface(Bridge(), "Formlab")
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true
                override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                    val url = request.url
                    val path = url.path.orEmpty()
                    if (url.toString().startsWith("$ORIGIN/") && !path.contains(".."))
                        return local(path,request.requestHeaders["Range"])
                    if(!request.isForMainFrame && url.scheme=="https" && syncPath.matches(path)) return null
                    return missing()
                }
            }
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(view: WebView, callback: ValueCallback<Array<Uri>>,
                                               params: FileChooserParams): Boolean {
                    chooser?.onReceiveValue(null)
                    chooser = callback
                    pick.launch(arrayOf("video/*"))
                    return true
                }
            }
            post { if (!isDestroyed) loadUrl("$ORIGIN/") }
        }
        setContent {
            val inCamera = active != null
            SideEffect {
                val bars = WindowCompat.getInsetsController(window,window.decorView)
                bars.isAppearanceLightStatusBars = !inCamera
                bars.isAppearanceLightNavigationBars = !inCamera
                studio.importantForAccessibility = if(inCamera)
                    android.view.View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
                    else android.view.View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
            }
            Box(Modifier.fillMaxSize().background(if(inCamera) Color(0xFF101815) else Color.White).safeDrawingPadding()) {
                AndroidView(factory = { studio }, modifier = Modifier.fillMaxSize())
                active?.let { session ->
                    BackHandler { session.stop() }
                    CameraScreen(session)
                }
            }
        }
    }

    private fun missing() = WebResourceResponse("text/plain","UTF-8",404,"Missing",emptyMap(),ByteArrayInputStream(byteArrayOf()))

    // Local assets and private recordings only. Keep range reads bounded even on a long set.
    private fun local(path: String, range: String?): WebResourceResponse = try {
        val name = if(path=="/") "index.html" else path.drop(1)
        val stream = if(recordingPath.matches(path)) FileInputStream(File(recordings,path.substringAfterLast('/')))
                     else assets.open(name)
        val size = stream.available().toLong()
        val ext = name.substringAfterLast('.')
        val type = when(ext) {
            "js" -> "text/javascript"
            "wasm" -> "application/wasm"
            "woff2" -> "font/woff2"
            "svg" -> "image/svg+xml"
            "html" -> "text/html"
            else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
        }
        val headers = mutableMapOf("Accept-Ranges" to "bytes", "Cache-Control" to "no-store")
        val match = range?.let { Regex("bytes=([0-9]+)-([0-9]*)").matchEntire(it) }
        if(match==null) {
            headers["Content-Length"] = size.toString()
            WebResourceResponse(type,null,200,"OK",headers,stream)
        } else stream.use {
            val start=match.groupValues[1].toLong()
            val end=minOf(size-1,match.groupValues[2].toLongOrNull()?:size-1,start+1024*1024-1)
            require(start in 0..end)
            val data=DataInputStream(it)
            require(data.skipBytes(start.toInt())==start.toInt())
            val bytes=ByteArray((end-start+1).toInt())
            data.readFully(bytes)
            headers["Content-Range"]="bytes $start-$end/$size"
            headers["Content-Length"]=bytes.size.toString()
            WebResourceResponse(type,null,206,"Partial Content",headers,ByteArrayInputStream(bytes))
        }
    } catch (_: Exception) { missing() }

    override fun onPause() { active?.stop(); studio.onPause(); super.onPause() }
    override fun onResume() { super.onResume(); studio.onResume() }
    override fun onDestroy() {
        generation.incrementAndGet()
        active?.stop()
        worker.shutdown()
        studio.destroy()
        recordings.listFiles()?.forEach { it.delete() }
        super.onDestroy()
    }
}
