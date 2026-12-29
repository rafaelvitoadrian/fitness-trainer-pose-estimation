package id.formlab.app

import android.Manifest
import android.net.Uri
import android.webkit.WebView
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.util.concurrent.CompletableFuture
import java.util.concurrent.TimeUnit
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class OfflineTest {
    private val device = InstrumentationRegistry.getInstrumentation()
    private val context = device.targetContext

    @Test fun allModelsReadRealFrames() {
        val clip = File(context.cacheDir, "test.mp4")
        context.assets.open("sample.mp4").use { input -> clip.outputStream().use { input.copyTo(it) } }
        try {
            for (name in listOf("lite","full","heavy")) {
                var seen = 0
                readGallery(context, Uri.fromFile(clip), name, 4, {false}) { frames ->
                    for(i in 0 until frames.length()) {
                        if(frames.getJSONObject(i).getJSONArray("p").length()==33) seen++
                    }
                }
                assertTrue("Missing landmarks from $name", seen>0)
            }
        } finally { clip.delete() }
    }

    @Test fun cameraAndStudioShareSession() {
        device.uiAutomation.grantRuntimePermission(context.packageName, Manifest.permission.CAMERA)
        ActivityScenario.launch(MainActivity::class.java).use { activity ->
            fun js(script:String):String {
                val reply=CompletableFuture<String>()
                activity.onActivity { a ->
                    val web = MainActivity::class.java.getDeclaredField("studio").apply { isAccessible=true }.get(a) as WebView
                    web.evaluateJavascript(script){reply.complete(it)}
                }
                return reply.get(10,TimeUnit.SECONDS)
            }
            fun waitUntil(desc:String, test:()->Boolean) {
                repeat(120) { if(test()) return; Thread.sleep(350) }
                fail("$desc — "+js("document.body.innerText"))
            }
            fun click(label:String) {
                waitUntil(label) { js("!!Array.from(document.querySelectorAll('button')).find(b=>b.innerText.trim()==='$label')")=="true" }
                js("Array.from(document.querySelectorAll('button')).find(b=>b.innerText.trim()==='$label').click()")
            }
            waitUntil("Visible video preview") {
                js("document.querySelector('.screen')?.offsetHeight > 100")=="true"
            }
            click("Mulai kamera")
            fun screenshot(name:String) {
                Thread.sleep(550)
                val image = device.uiAutomation.takeScreenshot() ?: return
                File(context.getExternalFilesDir(null),name+".png").outputStream().use {
                    image.compress(android.graphics.Bitmap.CompressFormat.PNG,100,it)
                }
                image.recycle()
            }
            waitUntil("Visible camera setup") {
                js("""(() => {
                  const panel = document.querySelector('dialog[open] .inner');
                  if(!panel || getComputedStyle(panel).opacity !== '1') return false;
                  const r=panel.closest('dialog').getBoundingClientRect();
                  if (r.height < 120 || r.bottom > innerHeight) return false;
                  if (!panel.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))) return false;
                  return r.width > 200 && r.top >= 0 && r.top < innerHeight &&
                    document.querySelectorAll('dialog input[name=model]').length === 3;
                })()""")=="true"
            }
            Thread.sleep(1000)
            screenshot("setup")
            click("Mulai latihan")
            waitUntil("CameraX feedback") {
                var read=false
                activity.onActivity { a ->
                    read=(a.currentWorkout?.stats?.seconds ?: 0)>0
                }
                read
            }
            screenshot("camera")
            activity.onActivity { it.currentWorkout?.stop() }
            waitUntil("Pose review") { js("document.body.innerText.includes('Kamera · Lite')")=="true" }
            click("Riwayat")
            waitUntil("Saved") { js("document.querySelectorAll('.item').length")=="1" }
            screenshot("history")
        }
    }
}
