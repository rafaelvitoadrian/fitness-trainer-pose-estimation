package id.formlab.app

import android.content.ContextWrapper
import android.util.Base64
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.security.KeyStore
import java.security.cert.CertificateFactory
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManagerFactory
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class ServerTest {
    private val context=InstrumentationRegistry.getInstrumentation().targetContext

    // Simulate separate devices with separate private application directories.
    private fun device(name:String)=Journal(object:ContextWrapper(context) {
        override fun getFilesDir()=File(context.cacheDir,name)
    })

    @Test fun validateBeforeChangingLocalHistory() {
        val id=sessionId()
        val journal=device(id)
        try {
            journal.save(Workout.sample(context).copyWith("id" to id))
            val removed=json("id" to id,"deleted" to true,"updated" to 0)
            val malformed=json(id to removed, "1-2-3-4" to removed)
            var verified=false
            val result=runCatching {
                journal.reconcile({_,_,_->malformed}, verified={verified=true})
            }
            assertTrue(result.isFailure)
            assertFalse(verified)
            assertEquals(id,journal.get(id).s("id"))
            journal.reconcile({_,_,_->json(id to removed)},cancelled={true})
            assertEquals(id,journal.get(id).s("id"))
        } finally {journal.delete(id,false)}
    }

    @Test fun androidRoundTripThroughGoServer() {
        val args=InstrumentationRegistry.getArguments()
        val der=Base64.decode(requireNotNull(args.getString("fixtureCert")),Base64.DEFAULT)
        val cert=CertificateFactory.getInstance("X.509").generateCertificate(der.inputStream())
        val store=KeyStore.getInstance(KeyStore.getDefaultType()).apply {
            load(null,null)
            setCertificateEntry("fixture",cert)
        }
        val trust=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm())
        trust.init(store)
        val ssl=SSLContext.getInstance("TLS").apply { init(null,trust.trustManagers,null) }
        val original=HttpsURLConnection.getDefaultSSLSocketFactory()
        val origin="https://127.0.0.1:"+args.getString("fixturePort")
        val token="local-emulator-only-12345678901234567890"
        val conn=Connection(origin,token)
        val id=sessionId()
        val a=device("a-$id")
        val b=device("b-$id")
        try {
            HttpsURLConnection.setDefaultSSLSocketFactory(ssl.socketFactory)
            val bad=Connection(origin,token+"-wrong")
            val denied=runCatching { a.reconcile(bad::request) }.exceptionOrNull()
            assertEquals(401,(denied as? SyncHttpError)?.code)
            val originalPlan=conn.request("/plan","GET",null)
            val plan=defaultPlan()
            val changed=defaultPlan().put("focus",1)
            val payload=json("revision" to originalPlan.getLong("revision"),"plan" to plan)
            conn.request("/plan","PUT",payload)
            val incoming=conn.request("/plan","GET",null)
            assertEquals("pull",planAction(null,json(),incoming))
            assertEquals("same",planAction(plan.toString(),json(),incoming))
            assertEquals("conflict",planAction(changed.toString(),json(),incoming))
            assertEquals("push",planAction(changed.toString(),json("revision" to incoming.getLong("revision")),incoming))
            val stale=runCatching{conn.request("/plan","PUT",payload)}.exceptionOrNull()
            assertEquals(409,(stale as? SyncHttpError)?.code)
            val w=Workout.sample(context).copyWith("id" to id,"model" to "heavy","kg" to 7.5,
                "name" to "private","playback" to "file:///private.mp4")
            a.save(w)
            a.reconcile(conn::request)
            b.reconcile(conn::request)
            val remote=b.get(id)
            assertEquals("heavy",remote.s("model"))
            assertFalse(remote.has("name") || remote.has("playback"))
            val loaded=Workout(remote)
            assertEquals(19,loaded.reps.size)
            assertEquals("B+",loaded.report.s("Grade"))
            b.save(loaded.copyWith("kg" to 8.5))
            b.reconcile(conn::request)
            a.reconcile(conn::request)
            assertEquals(8.5,a.get(id).n("kg"),0.0)
            a.delete(id,true)
            a.reconcile(conn::request)
            b.reconcile(conn::request)
            assertTrue(b.index().single().optBoolean("deleted"))
            val conflict=runCatching { conn.request("/$id","PUT",remote) }.exceptionOrNull()
            assertEquals(409,(conflict as? SyncHttpError)?.code)
        } finally {
            HttpsURLConnection.setDefaultSSLSocketFactory(original)
            a.delete(id,false)
            b.delete(id,false)
        }
    }
}
