package id.formlab.app

import android.Manifest
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.*
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.ceil

class MainActivity : ComponentActivity() {
    private val worker=Executors.newSingleThreadExecutor()
    internal val journal by lazy { Journal(this) }
    internal var rangeRevision by mutableStateOf(0)
    internal val prefs by lazy { PrivateSettings(getSharedPreferences("studio",MODE_PRIVATE)) }
    internal var dark by mutableStateOf(false)
    internal var active by mutableStateOf<CameraSession?>(null)
    internal var workout by mutableStateOf<Workout?>(null)
    internal var history by mutableStateOf(emptyList<JSONObject>())
    internal var panel by mutableStateOf("")
    internal var programVersion by mutableIntStateOf(0)
    internal var tab by mutableIntStateOf(0)
    internal var progress by mutableStateOf<String?>(null)
    internal var syncStatus by mutableStateOf("")
    internal var connected by mutableStateOf(false)
    internal var syncing by mutableStateOf(false)
    internal var profile by mutableStateOf("")
    internal var exercise by mutableStateOf("bicep_curl")
    internal var model by mutableStateOf("lite")
    internal var calibrate by mutableStateOf(true)
    internal var restSeconds by mutableIntStateOf(15)
    internal var restAudio by mutableStateOf(true)
    internal var voice by mutableStateOf(false)
    internal var planned by mutableStateOf(false)
    internal var trends by mutableStateOf(true)
    internal var stats by mutableStateOf(false)
    internal var front by mutableStateOf(true)
    internal var goal by mutableStateOf("10")
    internal var sets by mutableStateOf("1")
    internal var kg by mutableStateOf("0")
    internal var marks by mutableStateOf(emptyList<JSONObject>())
    internal var cm by mutableStateOf("45")
    internal var cursor by mutableDoubleStateOf(0.0)
    internal var playing by mutableStateOf(false)
    internal var rate by mutableFloatStateOf(1f)
    internal var until by mutableDoubleStateOf(Double.MAX_VALUE)
    internal var fullscreen by mutableStateOf(false)
    internal var visible by mutableStateOf(true)
    internal var ghost by mutableIntStateOf(0)
    internal var measure by mutableStateOf(false)
    internal var segmentReplay by mutableStateOf<JSONObject?>(null)
    internal var reportReplay by mutableIntStateOf(-1)
    internal var chosen by mutableIntStateOf(-1)
    internal var source:Uri?=null
    private var saveTask:((Uri)->Unit)?=null
    private var task:Job?=null
    private var syncJob:Job?=null
    private var connection:Connection?=null
    private var timer:Job?=null
    private var rerun=false
    private val recordings by lazy { File(cacheDir,"sessions").apply { mkdirs() } }
    private val select=registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if(uri!=null) { source=uri; configure("Unggah video") }
    }
    private val permission=registerForActivityResult(ActivityResultContracts.RequestPermission()) {
        if(it) startCamera() else toast("Izinkan kamera di Setelan untuk mulai berlatih.")
    }
    private val create=registerForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if(it.resultCode==RESULT_OK) it.data?.data?.let { uri -> saveTask?.invoke(uri) }
        saveTask=null
    }
    internal fun toast(s:String)=Toast.makeText(this,s,Toast.LENGTH_LONG).show()
    internal fun open(name:String) { playing=false; panel=name }
    internal fun configure(name:String,id:String?=null) {
        exercise=id ?: workout?.rule?.s("ID") ?: "bicep_curl"
        kg="0"
        if(name=="Mulai kamera") {sets="1";defaultTarget(exercise)}
        open(name)
    }
    internal fun defaultTarget(id:String) {
        goal=if(Scorer.rule(id).s("Mode")=="hold") "30" else "10"
    }
    internal fun pick() { playing=false; select.launch(arrayOf("video/*")) }
    internal fun play(start:Double=cursor, end:Double=Double.MAX_VALUE) {
        cursor=if(start>=(workout?.duration ?: 0.0)-.05) 0.0 else start
        until=end
        chosen=-1
        playing=true
    }
    internal fun jump(i:Int) {
        open("")
        chosen=i
        cursor=workout!!.reps[i].n("Peak")
        tab=0
    }
    internal fun load(w:Workout) {
        open("")
        workout=w
        marks=w.data.optJSONArray("marks")?.rows().orEmpty()
        cm=w.data.n("cm").takeIf { it>0 }?.toInt()?.toString() ?: "45"
        cursor=if(w.sample) 1.6 else 0.0
        ghost=0; chosen=-1; rate=1f; measure=false; visible=true
        fullscreen=false; tab=0
    }
    internal fun cancel() { task?.cancel(); progress=null }
    private fun runTask(label:String,action:suspend ()->Unit) {
        if(progress!=null) return
        progress=label
        task=lifecycleScope.launch {
            try { action() }
            catch(e:CancellationException) { throw e }
            catch(e:Exception) {
                android.util.Log.e("Formlab","Operasi lokal gagal.")
                toast("Tidak berhasil. Periksa berkas, format media, dan ruang penyimpanan.")
            } finally { if(task==coroutineContext[Job]) progress=null }
        }
    }
    internal fun refresh() {
        lifecycleScope.launch {
            try { history=withContext(Dispatchers.IO){journal.index().filterNot { it.optBoolean("deleted") }} }
            catch(_:Exception) { toast("Riwayat tidak terbaca.") }
        }
    }
    internal fun replay(id:String) {
        runTask("Membuka sesi…") { load(withContext(Dispatchers.IO){ Workout(journal.get(id)) }) }
    }
    internal fun sample() {
        runTask("Membuka contoh…") { load(withContext(Dispatchers.IO){Workout.sample(this@MainActivity)}) }
    }
    internal fun changeExercise(id:String) {
        open("")
        runTask("Menghitung ulang…") {
            val w=workout!!
            if(id==w.rule.s("ID")) return@runTask
            // Re-scoring a saved workout must leave the original session intact.
            val next=withContext(Dispatchers.Default) {
                w.copyWith("exercise" to id, "id" to if(w.sample) "sample" else sessionId())
            }
            workout=next; chosen=-1; cursor=0.0; ghost=0
        }
    }
    internal fun save() {
        val w=workout ?: return
        val points=JSONArray(marks)
        val scale=cm.toIntOrNull() ?: 45
        runTask("Menyimpan…") {
            withContext(Dispatchers.IO) { journal.save(w.copyWith("marks" to points,"cm" to scale)) }
            refresh(); sync(); toast("Tersimpan di riwayat perangkat.")
        }
    }
    internal fun delete(id:String) {
        runTask("Menghapus…") {
            withContext(Dispatchers.IO) { journal.delete(id,prefs.contains("server")) }
            refresh(); sync()
        }
    }
    internal fun disconnect() {
        connection?.disconnect(); syncJob?.cancel(); connection=null
        prefs.edit().remove("server").remove("key").remove(linkKey).apply()
        programVersion++
        connected=false; syncing=false; syncStatus=""; rerun=false
    }
    internal fun sync(address:String?=null, key:String?=null) {
        if(syncJob?.isActive==true) { rerun=true; return }
        val server=address ?: prefs.getString("server",null) ?: return
        val token=key ?: prefs.getString("key",null) ?: return
        val conn=runCatching { Connection(server,token) }.getOrElse {
            syncStatus="Gunakan alamat HTTPS tanpa jalur dan kunci minimal 32 karakter."
            return
        }
        connection=conn
        syncing=true
        syncJob=lifecycleScope.launch {
            try {
                do {
                    rerun=false
                    syncStatus="Menyinkronkan…"
                    try {
                        withContext(Dispatchers.IO) {
                            journal.reconcile(conn::request, cancelled={conn.cancelled}, verified={
                                runOnUiThread {
                                    if(connection===conn && !conn.cancelled && !connected) {
                                        prefs.edit().putString("server",server).putString("key",token).apply()
                                        connected=true
                                    }
                                }
                            })
                        }
                        syncProgram(conn)
                        syncStatus="Tersinkron · "+java.time.LocalTime.now().toString().take(5)
                    } catch(e:CancellationException) { throw e }
                    catch(e:Exception) {
                        if(!conn.cancelled) syncStatus=when((e as? SyncHttpError)?.code) {
                            401 -> "Kunci ditolak. Periksa kunci pribadi."
                            503 -> "Sinkronisasi belum aktif di server."
                            400 -> "Data ditolak. Simpan cadangan lokal, periksa versi server dan sinkronkan ulang."
                            409 -> "Data berubah di server. Buat cadangan lokal sebelum menyinkronkan ulang."
                            else -> "Belum tersinkron. Periksa koneksi dan alamat server."
                        }
                    }
                    refresh()
                } while(rerun && isActive && connected)
            } finally { if(connection===conn) syncing=false }
        }
    }
    private fun config()=json("id" to sessionId(),"exercise" to exercise,
        "model" to model,"kg" to (kg.replace(',','.').toDoubleOrNull() ?: 0.0))
    internal fun startCamera() {
        if(checkSelfPermission(Manifest.permission.CAMERA)!=PackageManager.PERMISSION_GRANTED) {
            permission.launch(Manifest.permission.CAMERA); return
        }
        if(active!=null) return
        open("")
        val rule=Scorer.rule(exercise)
        val cfg=config().putAll("label" to rule.s("Name"),"hold" to (rule.s("Mode")=="hold"),
            "rest" to restSeconds,"restAudio" to restAudio,"front" to front,"calibrate" to calibrate,"voice" to voice,"stats" to stats,"planned" to planned,"muteTrend" to !trends,"sets" to sets.toInt(),"goal" to goal.toInt())
        val live=LiveWorkout(cfg)
        val file=File(recordings,cfg.s("id")+".mp4")
        requestedOrientation=ActivityInfo.SCREEN_ORIENTATION_LOCKED
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        active=CameraSession(this,cfg,worker,file,live) { video,error ->
            active=null
            live.session.optString("benchmark","").takeIf{it.isNotEmpty()}?.let {
                val records=JSONObject(prefs.getString("bench","{}")!!)
                records.put(cfg.s("model"),it)
                prefs.edit().putString("bench",records.toString()).apply()
                live.session.remove("benchmark")
            }
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            requestedOrientation=ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            if(error!=null || !live.ready || live.session.getJSONArray("frames").length()==0) {
                file.delete(); toast(error ?: if(!live.ready)"Kalibrasi belum selesai. Sesi tidak disimpan." else "Belum ada sampel. Coba lagi.")
            } else {
                if(!video) toast("Pose tersimpan tanpa rekaman.")
                finishSession(live.session,if(video) Uri.fromFile(file) else null)
            }
        }
    }
    private suspend fun persist(data:JSONObject,uri:Uri?) {
        val w=withContext(Dispatchers.IO) { Workout(data,uri) }
        load(w)
        withContext(Dispatchers.IO) {
            journal.save(w)
            recordings.listFiles()?.filter { Uri.fromFile(it)!=uri }?.forEach { it.delete() }
        }
        refresh(); sync()
    }
    private fun finishSession(data:JSONObject,uri:Uri?) {
        runTask("Menyimpan latihan…") { persist(data,uri) }
    }
    internal fun gallery() {
        val uri=source ?: return
        val data=config()
        open("")
        runTask("Membaca video…") {
            withContext(Dispatchers.IO) {
                val meta=MediaMetadataRetriever()
                try {
                    meta.setDataSource(this@MainActivity,uri)
                    fun value(k:Int)=meta.extractMetadata(k)?.toInt() ?: 0
                    val duration=value(9)/1000.0
                    if(duration !in .2..180.0) {
                        withContext(Dispatchers.Main){toast("Pilih video antara 0,2 detik dan 3 menit.")}
                        return@withContext
                    }
                    val rotate=value(24)%180!=0
                    val width=value(if(rotate) 19 else 18)
                    val height=value(if(rotate) 18 else 19)
                    data.putAll("width" to width,"ratio" to width.toDouble()/height,"duration" to duration)
                } finally { meta.release() }
                val frames=JSONArray()
                val samples=ceil(data.n("duration")*10).toInt()
                val job=coroutineContext[Job]!!
                readGallery(this@MainActivity,uri,data.s("model"),samples,{!job.isActive},{selected->data.put("model",selected)}) { batch ->
                    batch.rows().forEach {frames.put(it)}
                    runOnUiThread { if(job.isActive) progress="Menganalisis video · ${frames.length()*100/samples}%" }
                }
                data.put("frames",frames)
            }
            if(data.has("frames")) persist(data,uri)
        }
    }
    internal fun export(type:String, index:Int=-1) {
        val w=workout ?: return
        playing=false
        val options=Options(visible,ghost,marks,cm.toIntOrNull() ?: 45,profile)
        saveTask={ uri ->
            runTask("Menyiapkan ${type.uppercase()}…") {
                withContext(Dispatchers.IO) {
                    val job=coroutineContext[Job]!!
                    val tmp=File.createTempFile("export-",".$type",cacheDir)
                    try {
                        generate(this@MainActivity,tmp,type,w,options,index) { percent ->
                            job.ensureActive()
                            runOnUiThread { if(job.isActive) progress="Ekspor · $percent%" }
                        }
                        job.ensureActive()
                        contentResolver.openOutputStream(uri,"wt")!!.use { output ->
                            tmp.inputStream().use { it.copyTo(output) }
                        }
                    } finally { tmp.delete() }
                }
                toast("Berkas tersimpan.")
            }
        }
        create.launch(android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(android.content.Intent.CATEGORY_OPENABLE)
            .setType(when(type) { "gif"->"image/gif"; "csv"->"text/csv"; "pdf"->"application/pdf"; else->"video/$type" })
            .putExtra(android.content.Intent.EXTRA_TITLE,"Formlab.$type"))
    }
    private var restorePass:String?=null
    private val restoreFile=registerForActivityResult(ActivityResultContracts.OpenDocument()){uri->
        val pass=restorePass
        restorePass=null
        if(pass!=null && uri!=null && !connected)runTask("Memulihkan cadangan…"){
            try {
                val count=withContext(Dispatchers.IO){
                    requireNotNull(contentResolver.openInputStream(uri)).use {Backup.restore(it,pass,journal,prefs)}
                }
                toast("Dipulihkan · $count sesi baru.")
            }catch(e:CancellationException){throw e}
            catch(_:Exception){toast("Periksa kata sandi, berkas dan ruang penyimpanan.")}
            finally {programVersion++;refresh()}
        }
    }
    internal fun backup(pass:String,restore:Boolean){
        if(restore){
            restorePass=pass
            restoreFile.launch(arrayOf("*/*"))
        } else document("Formlab.flb","application/octet-stream"){Backup.create(pass,journal,prefs)}
    }
    internal fun exportDiagnostics()=document("Formlab-diagnostik.json","application/json"){
        require(prefs.getBoolean("diagnostics",false))
        json("platform" to "android","failures" to prefs.getInt("crashes",0)).toString().toByteArray()
    }
    private fun document(filename:String,type:String,bytes:()->ByteArray){
        saveTask={uri-> runTask("Menyimpan berkas…"){
            withContext(Dispatchers.IO){
                val data=bytes()
                requireNotNull(contentResolver.openOutputStream(uri,"wt")).use{ it.write(data) }
            }
            toast("Berkas tersimpan.")
        }}
        create.launch(android.content.Intent(android.content.Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(android.content.Intent.CATEGORY_OPENABLE).setType(type)
            .putExtra(android.content.Intent.EXTRA_TITLE,filename))
    }
    override fun onCreate(savedInstanceState:Bundle?) {
        super.onCreate(savedInstanceState)
        recordings.listFiles()?.forEach {it.delete()}
        Diagnostics.install(prefs)
        dark=prefs.getBoolean("dark",false)
        connected=prefs.contains("server")
        profile=prefs.getString("name","Atlet")!!
        calibrate=prefs.getBoolean("calibrate",true)
        restSeconds=prefs.getInt("restSeconds",15)
        restAudio=prefs.getBoolean("restAudio",true)
        voice=prefs.getBoolean("voice",false)
        planned=prefs.getBoolean("planned",false)
        trends=prefs.getBoolean("trends",true)
        stats=prefs.getBoolean("stats",false)
        model=prefs.getString("model","lite")!!
        setContent { App(this) }
        refresh(); sample()
    }
    override fun onStart() {
        super.onStart()
        timer=lifecycleScope.launch { while(isActive) { sync(); delay(60000) } }
    }
    override fun onStop() {
        timer?.cancel()
        playing=false
        active?.stop()
        super.onStop()
    }
    override fun onDestroy() {
        connection?.disconnect()
        active?.stop()
        worker.shutdown()
        super.onDestroy()
    }
}
