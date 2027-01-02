package id.formlab.app

import android.content.Context
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.*
import java.util.Locale
import java.security.SecureRandom

internal fun JSONArray.rows() = List(length()) { getJSONObject(it) }
internal fun JSONObject.s(key: String) = optString(key,"")
internal fun JSONObject.n(key: String) = optDouble(key,0.0)
internal fun JSONObject.i(key: String) = optInt(key,0)
internal fun JSONObject.putAll(vararg fields: Pair<String, Any>) = apply {
    fields.forEach { (k,v) -> put(k,v) }
}
internal fun json(vararg fields: Pair<String,Any>) = JSONObject().putAll(*fields)
internal fun Double.fmt() = String.format(Locale.forLanguageTag("id"),"%.1f",this)
internal fun Double.time() = "%d:%02d".format(toInt()/60,toInt()%60)
internal fun Double.degree() = if(this < 0) "—" else "${roundToInt()}°"
internal fun JSONObject.scoreText() = if(isNull("Score")) "—" else s("Score")
internal val random = SecureRandom()
internal fun sessionId() = List(4){ random.nextInt().toUInt() }.joinToString("-")

internal object Scorer {
    init { System.loadLibrary("score") }
    private external fun dispatch(op: Int, handle: Long, data: ByteArray): ByteArray
    private fun call(op:Int, obj:JSONObject?=null, handle:Long=0L):String {
        val text=dispatch(op,handle,obj?.toString()?.toByteArray() ?: ByteArray(0)).decodeToString()
        require(text!="null") { "Data gerak tidak valid." }
        return text
    }
    val rules by lazy { JSONArray(call(0)).rows() }
    fun rule(id:String)=rules.first { it.s("ID")==id }
    fun track(input:ByteArray)=JSONObject(dispatch(8,0L,input).decodeToString())
    fun benchmark(input:JSONObject)=org.json.JSONTokener(call(10,input)).nextValue().toString()
    fun reference(input:JSONObject)=JSONObject(call(9,input))
    fun path(input:JSONObject)=JSONObject(call(7,input))
    fun training(input:JSONObject)=JSONObject(call(6,input))
    fun model(times:JSONArray)=call(5,json("times" to times)).trim('"')
    fun analyze(session:JSONObject)=JSONObject(call(1,JSONObject(session,session.keys().asSequence().toList().toTypedArray()).put("coach",true)))
    fun start(session:JSONObject)=call(2,session).toLong()
    fun push(handle:Long, frame:JSONObject)=JSONObject(call(3,frame,handle))
    fun close(handle:Long) { call(4,handle=handle) }
}

internal class LiveWorkout(private val config:JSONObject): AutoCloseable {
    var ready=!config.optBoolean("calibrate")
        private set
    private var handle=0L
    private var reps=0
    private var completed=0
    private var waiting=false
    @Volatile private var skip=false
    private var end=0.0
    private var released=false
    fun skipRest(){skip=true}
    fun resting(t:Double)=end>0 && (!released || !skip && t<end)
    private val frames=JSONArray()
    val session=json("id" to config.s("id"),"exercise" to config.s("exercise"),
        "goal" to config.i("goal"),"sets" to config.i("sets"),"kg" to config.n("kg"),
        "model" to config.s("model"),"frames" to frames)
    fun push(event:JSONObject): LiveStats {
        if (handle==0L) {
            session.put("width",event.i("width")).put("ratio",event.n("width")/event.n("height"))
            handle=Scorer.start(config.put("ratio",session.n("ratio")).put("coach",true))
        }
        val now=event.n("t")
        val pause=resting(now)
        val resumed=end>0 && !pause
        if(resumed)end=0.0
        if(pause)released=true
        val prior=completed
        val frame=json("t" to now,"p" to if(pause)JSONArray() else event.getJSONArray("p"))
        val result=Scorer.push(handle,frame)
        val fb=result.getJSONObject("Coach")
        ready=fb.optBoolean("Ready")
        frames.put(if(ready) frame else json("t" to event.n("t"),"p" to JSONArray()))
        session.put("duration",frame.n("t"))
        reps+=result.getJSONArray("Reps").length()
        val hold=result.s("Unit")=="dtk"
        val current=result.i("Current")
        if (hold) {
            if(current==0) waiting=false
            if(!waiting && current>=config.i("goal")) { completed++; waiting=true }
        } else completed=reps/config.i("goal")
        if(completed>prior && !done && config.i("rest")>0){
            end=now+config.i("rest");skip=false;released=false
        }
        val reading=result.getJSONArray("Readings").getJSONObject(0)
        return LiveStats(frame.i("t"),if(hold) current else reps,min(completed+1,config.i("sets")),
            if(result.isNull("Score")) "—" else result.scoreText()+" · "+result.s("Grade"),
            if(reading.optBoolean("Valid")) reading.n("Angle").degree() else "—",
            fb.s("Text"), frame.getJSONArray("p"),fb.s("Level"),fb.s("Voice"),
            fb.s("Detected").takeIf{it.isNotEmpty()}?.let { Scorer.rule(it).s("Name") } ?: "",
            trendSet=fb.i("TrendSet"),visibility=if(ready) reading.i("Confidence") else fb.i("Visibility"),remaining=if(pause)ceil(end-now).toInt().coerceAtLeast(1) else 0,resumed=resumed)
    }
    val done get() = completed>=config.i("sets")
    override fun close() { if(handle!=0L) { Scorer.close(handle); handle=0 } }
}

internal class Workout(val data:JSONObject, val video:Uri?=null) {
    val report=Scorer.analyze(data)
    val rule=Scorer.rule(data.s("exercise"))
    val frames=data.getJSONArray("frames").rows()
    val reps=report.getJSONArray("Reps").rows()
    val readings=report.getJSONArray("Readings").rows()
    val duration=data.n("duration")
    val ratio=data.n("ratio")
    val sample=data.s("id")=="sample"
    val hold=report.s("Unit")=="dtk"
    val summary=json("scoring" to 4,"id" to data.s("id"),"updated" to data.optLong("updated"),
        "date" to data.optLong("date"),"exercise" to data.s("exercise"),
        "kg" to data.n("kg"),"sets" to data.i("sets"),"goal" to data.i("goal"),
        "model" to data.s("model"),"unit" to report.s("Unit"),"count" to reps.size,
        "grade" to report.s("Grade"),"score" to report.scoreText(),
        "parts" to (report.optJSONObject("Parts") ?: JSONObject()),
        "qualified" to (data.i("sets")>0 && report.i("Completed")>=data.i("sets")))
    init { require(frames.isNotEmpty() && duration in 0.0..601.0 && data.i("width") in 1..32768) }
    fun index(t:Double):Int {
        val i=frames.binarySearchBy(t+.001){it.n("t")}
        return if(i>=0) i else max(0,-i-2)
    }
    fun points(t:Double)=frames[index(t)].getJSONArray("p")
    fun peak(r:JSONObject)=readings[index(r.n("Peak"))]
    fun copyWith(vararg changes:Pair<String,Any>)=Workout(JSONObject(data,data.keys().asSequence().toList().toTypedArray()).putAll(*changes),video)
    companion object {
        fun sample(context:Context)=Workout(json("id" to "sample","exercise" to "bicep_curl",
            "duration" to 39.52,"ratio" to 920.0/556,"width" to 920,
            "frames" to JSONArray(context.assets.open("sample.json").bufferedReader().use { it.readText() })))
    }
}

internal fun barPath(w:Workout,marks:List<JSONObject>,cm:Double)=Scorer.path(
    json("marks" to JSONArray(marks),"cm" to cm,"ratio" to w.ratio,"width" to w.data.n("width")))
internal fun velocity(w:Workout,marks:List<JSONObject>,cm:Double):Double? =
    barPath(w,marks,cm).takeIf { it.optBoolean("Valid") }?.n("Speed")
internal fun JSONObject.pathText():String {
    if(!optBoolean("Valid")) return s("Error")
    return "Rata-rata %.2f m/s · Segmen tercepat %.2f m/s\nJarak %.2f m · Vertikal %.1f cm · Horizontal %.1f cm".format(
        n("Speed"),n("Peak"),n("Distance"),n("Vertical")*100,n("Horizontal")*100)
}

fun JSONObject.qualityLabel()=when(s("Kind")) {
    "perfect" -> "Sangat baik"
    "good" -> "Baik"
    "assisted" -> "Indikasi ayunan"
    "review" -> "Perlu ditinjau"
    "partial" -> "Sebagian"
    "uncertain" -> "Pelacakan terputus"
    else -> "Tidak valid"
}
