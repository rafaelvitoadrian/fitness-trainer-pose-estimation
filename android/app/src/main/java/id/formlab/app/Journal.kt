package id.formlab.app

import android.content.Context
import android.util.AtomicFile
import org.json.JSONObject
import java.io.File
import java.net.URI
import javax.net.ssl.HttpsURLConnection

private val sessionIdPattern=Regex("[0-9]{1,10}(-[0-9]{1,10}){3}")
private val fields=arrayOf("id","updated","date","exercise","model","frames","width","ratio",
    "duration","sets","goal","kg","marks","cm")

internal class Journal(context:Context) {
    private val folder=File(context.filesDir,"workouts").apply { mkdirs() }
    private fun file(id:String):AtomicFile {
        require(id=="sample" || sessionIdPattern.matches(id))
        return AtomicFile(File(folder,"$id.log"))
    }
    private fun head(id:String):JSONObject? {
        val f=file(id)
        if(!f.baseFile.exists() && !File(f.baseFile.path+".bak").exists()) return null
        return f.openRead().bufferedReader().use { JSONObject(it.readLine()) }
    }
    // One atomic record. Listing history only reads the first line.
    @Synchronized fun index():List<JSONObject> = folder.listFiles().orEmpty()
        .map { it.name.removeSuffix(".bak") }.distinct().filter { it.endsWith(".log") }
        .mapNotNull { head(it.removeSuffix(".log")) }
        .sortedByDescending { it.optLong("date") }
    @Synchronized fun get(id:String):JSONObject = file(id).openRead().bufferedReader().use {
        it.readLine()
        JSONObject(it.readLine() ?: error("Sesi sudah dihapus."))
    }
    @Synchronized private fun write(head:JSONObject, body:JSONObject?=null) {
        val f=file(head.s("id"))
        val stream=f.startWrite()
        try {
            stream.write((head.toString()+"\n").toByteArray())
            body?.let { stream.write(it.toString().toByteArray()) }
            f.finishWrite(stream)
        } catch(e:Exception) { f.failWrite(stream); throw e }
    }
    @Synchronized fun save(w:Workout,remote:Boolean=false) {
        val id=w.data.s("id")
        val old=head(id)
        if(old?.optBoolean("deleted")==true) error("Sesi sudah dihapus.")
        val previous=old?.optLong("updated") ?: 0L
        val updated=if(remote) w.data.getLong("updated") else maxOf(previous+1,System.currentTimeMillis())
        if (remote && updated<=previous) return
        val date=if(remote) w.data.getLong("date") else old?.optLong("date") ?: updated
        require(date in 1..updated && updated<=8640000000000000L)
        write(JSONObject(w.summary.toString()).put("updated",updated).put("date",date),
            JSONObject(w.data,fields).put("updated",updated).put("date",date))
    }
    @Synchronized fun delete(id:String,connected:Boolean) {
        if (connected && id!="sample") write(json("id" to id,"deleted" to true))
        else file(id).delete()
    }
    fun reconcile(request:(String,String,JSONObject?)->JSONObject,
                  cancelled:()->Boolean={false}, verified:()->Unit={}) {
        val remote=request("","GET",null)
        // Check the entire index before uploading or applying any deletion.
        for(id in remote.keys()) {
            val row=remote.getJSONObject(id)
            require(sessionIdPattern.matches(id) && row.s("id")==id)
            require(!row.has("deleted") || row.get("deleted") is Boolean)
            val revision=row.get("updated")
            require(revision is Number && revision.toLong() in 0..8640000000000000L &&
                revision.toDouble()==revision.toLong().toDouble() && (row.optBoolean("deleted") || revision.toLong()>0))
        }
        if(cancelled()) return
        verified()
        val local=index().filter { it.s("id")!="sample" }.associateBy { it.s("id") }
        for(id in local.keys + remote.keys().asSequence().toList()) {
            if(cancelled()) return
            require(sessionIdPattern.matches(id))
            val a=local[id]
            val b=remote.optJSONObject(id)
            when {
                b?.optBoolean("deleted")==true -> if(a!=null && !a.optBoolean("deleted")) delete(id,true)
                a?.optBoolean("deleted")==true -> request("/$id","DELETE",null)
                b==null || (a!=null && a.getLong("updated")>b.getLong("updated")) ->
                    request("/$id","PUT",JSONObject(get(id),fields))
                a==null || a.getLong("updated")<b.getLong("updated") -> {
                    val data=JSONObject(request("/$id","GET",null),fields)
                    if(cancelled()) return
                    require(data.s("id")==id && data.getLong("updated")==b.getLong("updated"))
                    require(!data.has("model") || data.s("model") in models)
                    if(data.has("marks")) {
                        val marks=data.getJSONArray("marks")
                        require(marks.length()<=4)
                        for(mark in marks.rows()) {
                            require(mark.getDouble("x").isFinite() && mark.getDouble("y").isFinite() &&
                                mark.getDouble("t").isFinite())
                        }
                    }
                    save(Workout(data),true)
                }
            }
        }
    }
}

internal class SyncHttpError(val code:Int):java.io.IOException("HTTP $code")

internal class Connection(server:String,private val token:String) {
    private val origin=URI(server.trim().trimEnd('/'))
    init {
        require(origin.scheme=="https" && !origin.host.isNullOrBlank() && origin.path.isNullOrEmpty() &&
            origin.userInfo==null && origin.fragment==null && origin.query==null && token.length>=32 &&
            token.none { it.isISOControl() })
    }
    @Volatile var cancelled=false
    @Volatile private var active:HttpsURLConnection?=null
    fun disconnect() { cancelled=true; active?.disconnect() }
    fun request(suffix:String, method:String, body:JSONObject?):JSONObject {
        check(!cancelled)
        val c=origin.resolve("/api/sessions$suffix").toURL().openConnection() as HttpsURLConnection
        active=c
        try {
            c.requestMethod=method
            c.instanceFollowRedirects=false
            c.useCaches=false
            c.connectTimeout=15000
            c.readTimeout=30000
            c.setRequestProperty("Authorization","Bearer $token")
            if(body!=null) {
                c.doOutput=true
                c.setRequestProperty("Content-Type","application/json")
                val bytes=body.toString().toByteArray()
                c.setFixedLengthStreamingMode(bytes.size)
                c.outputStream.use { it.write(bytes) }
            }
            check(!cancelled)
            val status=c.responseCode
            if(status !in 200..299) throw SyncHttpError(status)
            if(method!="GET") return JSONObject()
            val buf=java.io.ByteArrayOutputStream()
            c.inputStream.use { input ->
                val block=ByteArray(16384)
                while(true) {
                    val n=input.read(block)
                    if(n<0) break
                    check(buf.size()+n<=8*1024*1024 && !cancelled)
                    buf.write(block,0,n)
                }
            }
            return JSONObject(buf.toString("UTF-8"))
        } finally { c.disconnect(); active=null }
    }
}
