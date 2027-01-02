package id.formlab.app

import android.net.Uri
import org.json.JSONObject
import org.json.JSONArray
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class OfflineTest {
    private val device = InstrumentationRegistry.getInstrumentation()
    private val context = device.targetContext

    @Test fun offlineProgramAndProgress() {
        val zone=java.time.ZoneId.of("Asia/Jakarta")
        val date=java.time.LocalDate.parse("2024-03-04")
        fun session(id:String,offset:Long,score:Int)=json(
            "id" to id,"date" to date.minusDays(offset).atStartOfDay(zone).toInstant().toEpochMilli(),
            "exercise" to "squat","kg" to 5.0,"sets" to 2,"goal" to 8,"count" to 16,
            "score" to score.toString(),"parts" to json("Postur" to 84))
        val rows=trainingRows(listOf(session("a",0,90),session("b",1,88),session("c",28,75),
            session("sample",0,100),session("del",0,100).put("deleted",true)),zone)
        assertEquals(3,rows.length())
        val plan=defaultPlan()
        plan.getJSONObject("custom").put("0", JSONArray(listOf("squat","plank")))
        val input=json("today" to date.toString(),"plan" to plan,"rows" to rows)
        val report=Scorer.training(input)
        val targets=report.getJSONArray("Targets").rows()
        assertEquals(2,targets.size)
        assertEquals(9,targets.first().i("Goal"))
        assertEquals("naik",targets.first().s("Adjustment"))
        val weak=trainingRows(listOf(session("d",0,65),session("e",1,68)),zone)
        val recovery=Scorer.training(JSONObject(input.toString()).put("rows",weak)).getJSONArray("Targets").getJSONObject(0)
        assertEquals(7,recovery.i("Goal"))
        assertEquals("ringan",recovery.s("Adjustment"))
        assertEquals("dtk",targets.last().s("Unit"))
        assertEquals(2,report.i("Streak"))
        assertEquals(1,report.i("Weekly"))
        assertEquals(3,report.getJSONArray("Records").length())
        assertEquals(2,report.getJSONArray("Badges").rows().count{it.optBoolean("Earned")})
        val score=report.getJSONArray("Comparison").getJSONObject(0)
        assertEquals(75,score.i("Previous"))
        assertEquals(89,score.i("Current"))
        val groups=report.getJSONArray("Groups").rows()
        assertEquals(2,groups.first{it.s("ID")=="quads"}.i("Sessions"))
        assertTrue(Scorer.training(input.put("window",7)).getJSONArray("Comparison").getJSONObject(0).isNull("Previous"))
        assertTrue(Workout.sample(context).summary.getJSONObject("parts").length()>0)
    }

    @Test fun personalProgressAndRest() {
        val measure=bodyEntry(mapOf("kg" to "72,4","waist" to "83.5"))
        assertEquals(72.4,measure.n("kg"),.001)
        for(bad in listOf("","-1","NaN","0","1.33","620")){
            assertTrue(runCatching{bodyEntry(mapOf("kg" to bad))}.isFailure)
        }
        val rows=JSONArray()
        for(day in 1..3)rows.put(json("id" to "test-$day","date" to day,"day" to "2026-01-0$day",
            "score" to 84,"exercise" to "squat","count" to 4,"parts" to json("Postur" to 60+day,"Tempo" to 92)))
        val c=Scorer.training(json("today" to "2026-01-04","rows" to rows)).getJSONObject("Coach")
        assertEquals("Postur",c.s("Focus"))
        assertTrue(c.optBoolean("Learned"))
        val sample=Workout.sample(context)
        val config=json("id" to sessionId(),"exercise" to "bicep_curl","goal" to 1,"sets" to 2,"rest" to 15)
        LiveWorkout(config).use {live->
            var paused=0;var resume=0
            for(frame in sample.frames){
                val u=live.push(frame.put("width",920).put("height",556))
                if(u.remaining>0){
                    assertEquals(1,u.count)
                    assertEquals(0,u.points.length())
                    paused++
                    if(paused==12)live.skipRest()
                }
                if(u.resumed)resume++
                if(live.done)break
            }
            assertEquals(12,paused)
            assertEquals(1,resume)
            assertTrue(live.done)
            assertEquals(2,Scorer.analyze(live.session).getJSONArray("Reps").length())
        }
    }

    @Test fun coachWorksWithoutNetwork() {
        val sample=Workout.sample(context)
        assertEquals("bicep_curl",sample.report.s("Detected"))
        assertEquals("heavy",Scorer.model(JSONArray("[8,10,14,70,13,14]")))
        assertEquals("full",Scorer.model(JSONArray("[18,22,21,24,23,21]")))
        assertEquals("lite",Scorer.model(JSONArray("[80,40,55,66]")))
        val config=json("id" to sessionId(),"exercise" to "bicep_curl","model" to "lite",
            "goal" to 10,"sets" to 2,"calibrate" to true)
        LiveWorkout(config).use { live ->
            var setCue=false
            for((i,frame) in sample.frames.withIndex()){
                val stats=live.push(frame.put("width",920).put("height",556))
                if(i==0)assertFalse(live.ready)
                if(stats.level=="set")setCue=true
            }
            assertTrue(live.ready)
            assertTrue(setCue)
            val result=Scorer.analyze(live.session)
            assertEquals(2,result.getJSONArray("Advice").length())
            assertEquals("bicep_curl",result.s("Detected"))
        }
        val assets=context.assets.list("coach")!!
        assertEquals(32,assets.size)
        for(name in assets)context.assets.openFd("coach/$name").use { assertTrue(it.length>1000) }
    }

    @Test fun allModelsReadRealFrames() {
        val clip = File(context.cacheDir, "test.mp4")
        context.assets.open("sample.mp4").use { input -> clip.outputStream().use { input.copyTo(it) } }
        try {
            for (name in listOf("lite","full","heavy")) {
                var seen = 0
                readGallery(context, Uri.fromFile(clip), name, 4, {false}) { frames ->
                    for(i in 0 until frames.length()) {
                        val points=frames.getJSONObject(i).getJSONArray("p")
                        if(points.length()==33 && (11..28).all { j ->
                            val p=points.getJSONArray(j)
                            p.length()==4 && p.getDouble(3).isFinite()
                        } && (11..28).any { points.getJSONArray(it).getDouble(3)!=0.0 }) seen++
                    }
                }
                assertTrue("Missing landmarks from $name", seen>0)
            }
        } finally { clip.delete() }
    }

    @Test fun matchesWebAssemblyForEveryExercise() {
        val parity=device.context.assets.open("recovery.json").bufferedReader().use { it.readText() }
        for(test in JSONArray(parity).rows()) {
            val label=test.s("Name")
            val input=test.getJSONObject("Input")
            val report=Scorer.analyze(input)
            assertEquals(label,test.i("Count"),report.getJSONArray("Reps").length())
            assertEquals(label,test.optInt("Score",-1),report.optInt("Score",-1))
            for(key in listOf("Grade","Detected")) assertEquals("$label $key",test.s(key),report.s(key))
            val expected=test.optJSONArray("Sequence")?.rows().orEmpty()
            val actual=report.optJSONArray("Sequence")?.rows().orEmpty()
            assertEquals(label,expected.size,actual.size)
            for((a,b) in expected.zip(actual)) {
                for(key in listOf("ID","Grade","Score","Count")) assertEquals("$label $key",a.s(key),b.s(key))
                for(key in listOf("Start","End")) assertEquals("$label $key",a.n(key),b.n(key),.001)
            }
            if(label=="return") assertEquals(1,report.getJSONArray("Reps").rows().count{it.s("Cue").contains("dipulihkan")})
        }
        val fixture=device.context.assets.open("web-scores.json").bufferedReader().use { it.readText() }
        val cases=JSONArray(fixture).rows()
        assertEquals(Scorer.rules.map { it.s("ID") }.sorted(),
            cases.map { it.getJSONObject("input").s("exercise") }.sorted())
        for(test in cases) {
            val data=test.getJSONObject("input")
            val id=data.s("exercise")
            val report=Scorer.analyze(data)
            assertEquals(id,100,report.i("Confidence"))
            val joints=report.getJSONArray("Reps").getJSONObject(0).getJSONArray("Joints")
            assertEquals(listOf("Bahu","Siku","Pinggul","Lutut"),joints.rows().map{it.s("Joint")})
            val analysis=report.getJSONArray("Sets").getJSONObject(0)
            assertEquals(id,test.i("count"),analysis.i("Reliable"))
            assertEquals(id,test.i("score"),analysis.i("Score"))
            assertTrue(id,analysis.i("Review")>0)
            if(test.s("unit")=="rep") assertTrue(id,analysis.getJSONArray("Tracks").getJSONObject(0).n("Speed")>0)
            assertTrue(id,report.getJSONArray("Reps").rows().all { it.i("Confidence")==100 && (test.s("unit")=="dtk" || it.n("Target")>0) })
            assertEquals(id,test.i("count"),report.getJSONArray("Reps").length())
            assertEquals(id,test.i("score"),report.getInt("Score"))
            assertEquals(id,test.s("grade"),report.s("Grade"))
            assertEquals(id,test.s("unit"),report.s("Unit"))
        }
    }

    @Test fun localReferenceIsOptional() {
        val raw=context.getSharedPreferences("range-test",0)
        val prefs=PrivateSettings(raw)
        val rep=json("Angle" to 90,"Arc" to 75,"Side" to "Tubuh","Confidence" to 90)
        val q=json("Exercise" to "squat","Rep" to rep,"First" to 32,"Second" to 40)
        val reference=Scorer.reference(q).getJSONObject("Candidate")
        assertEquals(165,reference.i("Ready"))
        assertEquals(.8,reference.n("Ratio"),.00001)
        try {
            assertTrue(prefs.edit().putString(rangeKey,reference.toString()).commit())
            assertFalse(raw.all.values.any{it.toString().contains("squat")})
            val saved=JSONObject(PrivateSettings(raw).getString(rangeKey,null)!!)
            q.put("Saved",saved)
            assertTrue(Scorer.reference(q).s("Detail").contains("100%"))
            saved.put("Disabled",true)
            assertEquals("",Scorer.reference(q).s("Detail"))
            assertTrue(prefs.edit().remove(rangeKey).commit())
            assertFalse(prefs.contains(rangeKey))
        }finally{raw.edit().clear().commit()}
    }

    @Test fun nativeScoringAndLiveMatch() {
        val sample=Workout.sample(context)
        assertEquals(18,Scorer.rules.size)
        val clip=File(context.cacheDir,"bar-test.mp4")
        try {
            device.context.assets.open("bar.mp4").use { input -> clip.outputStream().use { input.copyTo(it) } }
            val w=Workout(sample.data,Uri.fromFile(clip))
            val calibration=listOf(json("x" to 0,"y" to 0,"t" to 0),json("x" to 0.5,"y" to 0,"t" to 0))
            val points=kotlinx.coroutines.runBlocking { trackVideo(context,w,calibration,0.0) }
            assertTrue("Tracked "+points.size+" "+points,points.size in 11..13)
            assertEquals(33.0/144,points.last().n("y")-points.first().n("y"),.035)
        } finally {clip.delete()}
        val mask=ByteArray(5+192*144)
        assertFalse(Scorer.track(mask).getBoolean("Found"))
        for(y in 50..56) for(x in 20..26) mask[5+y*192+x]=1
        val detected=Scorer.track(mask)
        assertTrue(detected.getBoolean("Found"))
        assertEquals(23.5/192,detected.n("X"),.00001)
        assertEquals(19,sample.reps.size)
        assertEquals(91,sample.report.i("Score"))
        val block=sample.report.getJSONArray("Sequence").getJSONObject(0)
        assertEquals("bicep_curl",block.s("ID"))
        assertEquals(19,block.i("Count"))
        assertEquals(98,sample.report.i("Confidence"))
        val set=sample.report.getJSONArray("Sets").getJSONObject(0)
        assertEquals(19,set.i("Reliable"))
        assertEquals(2,set.getJSONArray("Tracks").length())
        assertTrue(set.getJSONArray("Tracks").rows().all {it.has("Change")})
        assertTrue(set.i("Reference")>0)
        assertEquals(sample.reps[set.i("Review")-1].s("Side"),sample.reps[set.i("Reference")-1].s("Side"))
        assertTrue(sample.reps.any { it.optBoolean("Personal") && it.n("Target") in 36.0..48.0 })
        assertTrue(sample.reps.all { it.getJSONObject("Parts").has("Kontrol") && it.s("Kind").isNotEmpty() })
        assertTrue(sample.reps.any { it.getJSONObject("Parts").has("Konsistensi") })
        assertEquals("A",sample.report.s("Grade"))
        for(rule in Scorer.rules) {
            val data=sample.copyWith("exercise" to rule.s("ID"))
            val handle=Scorer.start(json("exercise" to rule.s("ID"),"ratio" to data.ratio))
            try {
                var count=0
                var last=JSONObject()
                for(frame in data.frames) {
                    last=Scorer.push(handle,frame)
                    count+=last.getJSONArray("Reps").length()
                }
                assertEquals(data.reps.size,count)
                assertEquals(data.report.scoreText(),last.scoreText())
                assertEquals(data.report.s("Grade"),last.s("Grade"))
            } finally { Scorer.close(handle) }
        }
        val config=json("id" to sessionId(),"exercise" to "bicep_curl","model" to "lite","goal" to 2,"sets" to 2)
        LiveWorkout(config).use { live ->
            for(frame in sample.frames) {
                val update=live.push(frame.put("width",920).put("height",556))
                if(live.done) { assertEquals(4,update.count); break }
            }
            assertTrue(live.done)
        }
    }

    @Test fun historySyncAndDeletion() {
        val id=sessionId()
        val w=Workout.sample(context).copyWith("id" to id,"model" to "full","name" to "private",
            "playback" to "file:///private","sets" to 2,"goal" to 10)
        val journal=Journal(context)
        val remote=mutableMapOf<String,JSONObject>()
        fun server(path:String,method:String,body:JSONObject?):JSONObject {
            val key=path.drop(1)
            when(method) {
                "PUT" -> remote[key]=requireNotNull(body)
                "DELETE" -> remote[key]=json("id" to key,"deleted" to true)
                "GET" -> if(key.isNotEmpty()) return remote.getValue(key) else return JSONObject(remote)
            }
            return JSONObject()
        }
        try {
            journal.save(w)
            journal.reconcile(::server)
            val sent=remote.getValue(id)
            assertFalse(sent.has("name") || sent.has("playback"))
            assertEquals("full",sent.s("model"))
            journal.delete(id,false)
            journal.reconcile(::server)
            assertEquals(19,Workout(journal.get(id)).reps.size)
            journal.delete(id,true)
            journal.reconcile(::server)
            assertTrue(remote.getValue(id).getBoolean("deleted"))
        } finally {journal.delete(id,false)}
    }

    @Test fun exportFormatsAndMeasurement() {
        val sample=Workout.sample(context)
        val w=sample.copyWith("duration" to 1.0)
        val marks=listOf(json("x" to 0,"y" to 0,"t" to 0),json("x" to 1,"y" to 0,"t" to 0),
            json("x" to 0,"y" to 0,"t" to 0),json("x" to .5,"y" to 0,"t" to 1))
        assertEquals(.5,velocity(w,marks,100.0)!!,.00001)
        val path=barPath(w,marks+json("x" to 0,"y" to 0,"t" to 3),100.0)
        assertEquals(1.0,path.n("Distance"),.00001)
        assertEquals(1.0/3,path.n("Speed"),.00001)
        assertEquals(.5,path.n("Peak"),.00001)
        for(type in listOf("gif","csv","pdf","mp4","webm")) {
            val file=File(context.cacheDir,"export.$type")
            try {
                generate(context,file,type,w,Options(ghost=1,marks=marks),0){}
                assertTrue(type,file.length()>100)
                when(type) {
                    "gif" -> assertNotNull(android.graphics.BitmapFactory.decodeFile(file.path))
                    "csv" -> assertEquals(20,file.readLines().size)
                    "pdf" -> assertTrue(file.readBytes().take(4).toByteArray().decodeToString()=="%PDF")
                    else -> {
                        val reader=android.media.MediaMetadataRetriever()
                        try {
                            reader.setDataSource(file.path)
                            assertNotNull(type,reader.getFrameAtTime(0))
                        } finally { reader.release() }
                    }
                }
            } finally {file.delete()}
        }
    }

    @Test fun cameraAndStudioShareSession() {
        ActivityScenario.launch(MainActivity::class.java).use { activity ->
            fun until(desc:String,check:(MainActivity)->Boolean) {
                repeat(120) {
                    var ok=false
                    activity.onActivity { ok=check(it) }
                    if(ok) return
                    Thread.sleep(350)
                }
                fail(desc)
            }
            fun screenshot(name:String) {
                Thread.sleep(950)
                val image=device.uiAutomation.takeScreenshot() ?: return
                File(context.getExternalFilesDir(null),"$name.png").outputStream().use {
                    image.compress(android.graphics.Bitmap.CompressFormat.PNG,100,it)
                }
                image.recycle()
            }
            until("Studio") { it.workout!=null && it.progress==null }
            screenshot("studio")
            activity.onActivity { it.tab=1 }
            screenshot("program")
            activity.onActivity { it.tab=2 }
            screenshot("progress")
            activity.onActivity { it.tab=0 }
            activity.onActivity { it.configure("Mulai kamera") }
            screenshot("setup")
            // The emulator camera displays a pattern with no body. Calibration
            // is exercised independently with real landmarks in coachWorksWithoutNetwork.
            activity.onActivity {
                it.calibrate=false
                it.model="auto"
                it.stats=true
                it.voice=true
                it.startCamera()
            }
            until("CameraX live feedback") {
                it.active?.stats?.metrics?.contains("FPS")==true && models.containsKey(it.active?.variant ?: "")
            }
            screenshot("camera")
            activity.onActivity { it.active!!.stop() }
            until("Session saved") { a -> a.active==null && a.workout?.sample==false &&
                a.history.any {it.s("id")==a.workout?.data?.s("id")} }
            activity.onActivity { val result=JSONObject(it.prefs.getString("bench","{}")!!).getString("auto"); assertTrue(result.contains("p95") && result.contains("CPU")) }
            activity.onActivity { it.tab=3 }
            screenshot("history")
        }
    }
    @Test fun cameraDurationAndProfile(){
        assertEquals(180,cameraLimit(1,10,false,15))
        assertEquals(300,cameraLimit(3,12,false,30))
        assertEquals(240,cameraLimit(3,45,true,30))
        assertEquals(600,cameraLimit(10,150,false,60))
        val sample=Workout.sample(context)
        val session=LiveWorkout(sample.data.putAll("goal" to 10,"sets" to 3,"model" to "lite"))
        try {
            val best=sample.frames.take(30).maxOf {
                session.push(it.putAll("width" to 920,"height" to 556)).visibility
            }
            assertTrue(best in 1..100)
        }finally{ session.close() }
    }

    @Test fun privateJournalAndSettingsUpgrade(){
        val id=sessionId()
        val w=Workout.sample(context).copyWith("id" to id,"date" to 1,"updated" to 2)
        val j=Journal(context)
        val log=File(context.filesDir,"workouts/$id.log")
        val raw=context.getSharedPreferences("migration",0)
        try{
            log.writeText(w.summary.toString()+"\n"+w.data)
            raw.edit().putString("key","secret-value").putString("name","private-name").commit()
            val prefs=PrivateSettings(raw)
            assertEquals("secret-value",prefs.getString("key",null))
            prefs.edit().putString("server","private-origin").putString("key","different-secret").commit()
            assertFalse(raw.all.values.any{it.toString().contains("secret") || it.toString().contains("private-")})
            assertEquals("different-secret",prefs.getString("key",null))
            assertEquals(19,Workout(j.get(id)).reps.size)
            assertTrue(log.readText().startsWith("v1."))
            assertFalse(log.readText().contains("bicep_curl"))
            val body=log.readLines()[1]
            assertTrue(runCatching {DeviceVault.decrypt("sessions:wrong",body)}.isFailure)
            val damaged=android.util.Base64.decode(body,android.util.Base64.NO_WRAP)
            damaged[90]=(damaged[90].toInt() xor 1).toByte()
            assertTrue(runCatching {DeviceVault.decrypt("sessions:$id",
                android.util.Base64.encodeToString(damaged,android.util.Base64.NO_WRAP))}.isFailure)
            for(n in listOf(4,5,34,35)){
                val marks=JSONArray()
                repeat(n){marks.put(json("x" to .5,"y" to .3,"t" to it.toDouble()))}
                j.save(Workout(j.get(id)).copyWith("marks" to marks))
                val archive=Backup.create("kata-sandi-uji",j,prefs)
                j.delete(id,false)
                if(n>34){
                    assertTrue(runCatching{Backup.restore(archive.inputStream(),"kata-sandi-uji",j,prefs)}.isFailure)
                    assertTrue(runCatching{j.get(id)}.isFailure)
                    j.save(Workout.sample(context).copyWith("id" to id))
                }else{
                    assertTrue(Backup.restore(archive.inputStream(),"kata-sandi-uji",j,prefs)>=1)
                    assertEquals(n,j.get(id).getJSONArray("marks").length())
                    assertEquals(0,Backup.restore(archive.inputStream(),"kata-sandi-uji",j,prefs))
                }
            }
            val bytes=Backup.create("kata-sandi-uji",j,prefs)
            j.delete(id,false)
            assertTrue(Backup.restore(bytes.inputStream(),"kata-sandi-uji",j,prefs)>=1)
            assertEquals(19,Workout(j.get(id)).reps.size)
            assertEquals(0,Backup.restore(bytes.inputStream(),"kata-sandi-uji",j,prefs))
        }finally{j.delete(id,false);raw.edit().clear().commit()}
    }

    @Test fun restoreMarkerArchivesAcrossVersions(){
        val prefs=context.getSharedPreferences("marker-test",0)
        val journal=Journal(context)
        for(n in listOf(4,5,34,35)){
            val id="9-1-1-$n"
            val archive=device.context.assets.open("markers-$n.flb").use { it.readBytes() }
            fun restore()=Backup.restore(archive.inputStream(),"uji-lintas-perangkat",journal,PrivateSettings(prefs))
            try {
                if(n==35){
                    assertTrue(runCatching{restore()}.isFailure)
                    assertTrue(runCatching{journal.get(id)}.isFailure)
                }else{
                    assertEquals(1,restore())
                    assertEquals(0,restore())
                    assertEquals(n,journal.get(id).getJSONArray("marks").length())
                }
            } finally {journal.delete(id,false);prefs.edit().clear().commit()}
        }
    }

    @Test fun restoreWebCryptoAndRejectModifiedBackup(){
        val bytes=device.context.assets.open("web-backup.flb").use{it.readBytes()}
        val raw=context.getSharedPreferences("interop",0)
        val p=PrivateSettings(raw)
        try{
            val pass="uji-lintas-perangkat"
            assertTrue(runCatching{Backup.open("kata-sandi-salah",bytes)}.isFailure)
            assertEquals(0,Backup.restore(bytes.inputStream(),pass,Journal(context),p))
            assertEquals(73.5,JSONObject(p.getString(bodyKey,null)!!).getJSONObject("2026-02-18").n("kg"),0.01)
            assertEquals(2,JSONObject(p.getString(planKey,null)!!).i("focus"))
            bytes[bytes.lastIndex]=(bytes.last()+1).toByte()
            assertTrue(runCatching{Backup.open(pass,bytes)}.isFailure)
        }finally{raw.edit().clear().commit()}
    }
}
