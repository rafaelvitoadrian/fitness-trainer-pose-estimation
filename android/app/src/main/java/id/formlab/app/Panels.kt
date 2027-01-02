package id.formlab.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import org.json.JSONObject
import kotlin.math.*
import kotlinx.coroutines.launch

@Composable internal fun NumberField(label:String,value:String,max:Int,modifier:Modifier=Modifier.fillMaxWidth(),change:(String)->Unit) {
    val decimal=max==1500
    OutlinedTextField(value,{ v ->
        val n=v.replace(',','.').toDoubleOrNull()
        if(v.isEmpty() || (n!=null && n in 0.0..max.toDouble() &&
            (if(decimal) v.matches(Regex("[0-9]+([.,][0-9]?)?")) else v.all(Char::isDigit)))) change(v)
    },modifier,label={Text(label)},singleLine=true,
        keyboardOptions=KeyboardOptions(keyboardType=if(decimal) KeyboardType.Decimal else KeyboardType.Number))
}
@Composable internal fun Exercise(id:String,all:Boolean=false,select:(String)->Unit) {
    var expanded by remember {mutableStateOf(false)}
    Box {
        OutlinedButton(modifier=Modifier.fillMaxWidth().heightIn(min=52.dp),shape=RoundedCornerShape(12.dp),
            onClick={expanded=true}) {
            Text(if(id=="") "Semua latihan" else Scorer.rule(id).s("Name"),Modifier.weight(1f),color=MaterialTheme.colorScheme.onSurface)
            Text("▾")
        }
        DropdownMenu(expanded=expanded,onDismissRequest={expanded=false}) {
            if(all) DropdownMenuItem(text={Text("Semua latihan")},onClick={expanded=false;select("")})
            Scorer.rules.forEach { r ->
                DropdownMenuItem(text={Text(r.s("Name"))},onClick={expanded=false;select(r.s("ID"))})
            }
        }
    }
}
@Composable internal fun Panels(a:MainActivity,w:Workout) {
    val name=a.panel
    Dialog(onDismissRequest={a.open("")},properties=DialogProperties(usePlatformDefaultWidth=false)) {
        Column(Modifier.padding(12.dp).widthIn(max=520.dp).fillMaxWidth()
            .background(MaterialTheme.colorScheme.surface,RoundedCornerShape(24.dp)).padding(18.dp)) {
            Line { Box(Modifier.weight(1f)) { Title(name) }; TextButton(onClick={a.open("")}){Text("Tutup")} }
            Column(Modifier.weight(1f,false).verticalScroll(rememberScrollState()),
                verticalArrangement=Arrangement.spacedBy(12.dp)) {
                when(name) {
                    "Mulai kamera","Unggah video" -> Setup(a,name=="Mulai kamera")
                    "Jenis latihan" -> Scorer.rules.forEach { rule ->
                        TextButton(onClick={a.changeExercise(rule.s("ID"))},modifier=Modifier.fillMaxWidth()) {
                            Text(rule.s("Name"),Modifier.weight(1f),color=MaterialTheme.colorScheme.onSurface)
                        }
                    }
                    "Profil" -> {
                        var text by remember {mutableStateOf(a.profile)}
                        OutlinedTextField(text,{text=it.take(40)},label={Text("Nama tampilan")},singleLine=true)
                        Action("Simpan profil",bright=true,enabled=text.isNotBlank()) {
                            a.profile=text.trim()
                            a.prefs.edit().putString("name",a.profile).apply()
                            a.open("")
                        }
                        TextButton(onClick={a.open("Sinkronisasi")}) {Text("Sinkronisasi")}
                        Privacy(a)
                    }
                    "Panduan" -> {
                        Text("Posisi kamera",fontWeight=FontWeight.Bold)
                        Note("Letakkan HP sejajar pinggul. Rekam dari samping untuk squat, deadlift, dan plank. Untuk curl, hadap kamera. Pastikan semua sendi terlihat.")
                        Video(a,null,Modifier.fillMaxWidth().aspectRatio(16f/9f))
                        HorizontalDivider()
                        Text("Pose 3D",fontWeight=FontWeight.Bold)
                        var yaw by remember { mutableFloatStateOf(0f) }
                        Canvas(Modifier.heightIn(max=280.dp).aspectRatio(w.ratio.toFloat()).align(Alignment.CenterHorizontally)
                            .clip(RoundedCornerShape(16.dp)).background(Ink)) {
                            drawContext.canvas.nativeCanvas.pose(w,a.cursor,size.width,size.height,Options(),yaw.toDouble())
                        }
                        Slider(yaw,{yaw=it},valueRange=-3.14f..3.14f,modifier=Modifier.semantics {contentDescription="Putar pose"})
                        Note("Geser untuk memutar pose. Kedalaman relatif dan skor teknik merupakan estimasi kamera, belum divalidasi pelatih.")
                        Note("Ketuk Bandingkan untuk melihat simulasi sudut sasaran. Ketuk lagi untuk melihat repetisi terbaik lain di sisi yang sama. Gunakan Ukur untuk menghitung perpindahan barbel pada bidang gambar.")
                    }
                    "Sinkronisasi" -> SyncForm(a)
                    "Laporan sesi" -> Report(a,w)
                }
            }
        }
    }
}
@Composable private fun Setup(a:MainActivity,camera:Boolean) {
    var ask by remember(camera){mutableStateOf(false)}
    if(ask) AlertDialog(
        onDismissRequest={ask=false},
        title={Text("Sebelum analisis")},
        text={Text("Gambar dan video diproses di perangkat. MediaPipe dapat mengirim metrik penggunaan dan performa ke Google untuk mengukur dan meningkatkan layanan. Google tidak menerima gambar atau video melalui MediaPipe. Anda dapat membatalkan dan tetap memakai fitur tanpa analisis kamera atau video.",Modifier.verticalScroll(rememberScrollState()))},
        confirmButton={TextButton(onClick={
            ask=false
            if(camera) a.startCamera() else a.gallery()
        }){Text("Setuju dan lanjut")}},
        dismissButton={TextButton(onClick={ask=false}){Text("Batal")}}
    )
    val rule=Scorer.rule(a.exercise)
    val keys=models.keys.toList()+"auto"
    Note("Jenis latihan")
    Exercise(a.exercise){a.exercise=it; a.defaultTarget(it)}
    Text("Model pose",fontWeight=FontWeight.Bold)
    Choices(listOf("Lite","Full","Heavy","Auto"),keys.indexOf(a.model)) {
        a.model=keys[it]
        a.prefs.edit().putString("model",a.model).apply()
    }
    Note(when(a.model) {"auto"->"Uji Lite, lalu pilih model";"lite"->"Paling ringan"; "full"->"Seimbang"; else->"Perlu lebih banyak daya"}+" · Tersedia offline")
    NumberField("Beban tambahan (kg)",a.kg,1500){a.kg=it}
    Note(rule.s("Cue"))
    if(camera) {
        Line {
            NumberField("Set",a.sets,10,Modifier.weight(.7f)){a.sets=it}
            NumberField(if(rule.s("Mode")=="hold") "Detik per set" else "Repetisi per set",a.goal,150,Modifier.weight(1.3f)){a.goal=it}
        }
        Text("Pelatih langsung",fontWeight=FontWeight.Bold)
        @Composable fun option(key:String,label:String,value:Boolean,set:(Boolean)->Unit){
            Row(Modifier.fillMaxWidth().toggleable(value,role=Role.Switch,onValueChange={
                set(it);a.prefs.edit().putBoolean(key,it).apply()
            }).heightIn(min=48.dp),verticalAlignment=Alignment.CenterVertically){
                Text(label,Modifier.weight(1f))
                Switch(checked=value,onCheckedChange=null)
            }
        }
        if((a.sets.toIntOrNull()?:0)>1){
            val intervals=listOf(0,15,30,45,60)
            Text("Istirahat antarset")
            Choices(listOf("Mati","15 dtk","30 dtk","45 dtk","60 dtk"),intervals.indexOf(a.restSeconds)){
                a.restSeconds=intervals[it]
                a.prefs.edit().putInt("restSeconds",a.restSeconds).apply()
            }
            if(a.restSeconds>0){
                option("restAudio","Suara saat jeda selesai",a.restAudio){a.restAudio=it}
                Note("Kamera tetap merekam selama jeda. Penghitungan berhenti sementara.")
            }
            val sets=a.sets.toIntOrNull()?:0
            if(a.restSeconds*(sets-1)+(if(rule.s("Mode")=="hold")sets*(a.goal.toIntOrNull()?:0) else sets*4*(a.goal.toIntOrNull()?:0))+sets*15>600)
                Text("Kurangi jeda atau target agar sesi muat dalam 10 menit.",color=MaterialTheme.colorScheme.error)
        }
        option("calibrate","Kalibrasi seluruh tubuh",a.calibrate){a.calibrate=it}
        option("voice","Suara bahasa Indonesia",a.voice){a.voice=it}
        option("planned","Tempo pelan terencana",a.planned){a.planned=it}
        option("trends","Saran jeda saat teknik turun",a.trends){a.trends=it}
        option("stats","Tampilkan performa",a.stats){a.stats=it}
        Choices(listOf("Kamera depan","Belakang"),if(a.front) 0 else 1){a.front=it==0}
        Note((if(rule.s("Mode")=="arms") "Tiap lengan dihitung sendiri. " else "")+"Sesi berhenti saat target tercapai atau setelah "+cameraLimit(a.sets.toIntOrNull()?:1,a.goal.toIntOrNull()?:1,rule.s("Mode")=="hold",a.restSeconds)/60+" menit termasuk jeda.")
        Action("Mulai latihan",bright=true,enabled=(a.sets.toIntOrNull() ?: 0)>0 && (a.goal.toIntOrNull() ?: 0)>0){ask=true}
    } else {
        Note("Video maksimal 3 menit. Rekaman tetap di perangkat.")
        Action("Analisis video",bright=true){ask=true}
    }
}
@Composable private fun SyncForm(a:MainActivity) {
    var server by remember {mutableStateOf(a.prefs.getString("server","")!!)}
    var token by remember {mutableStateOf("")}
    val connected=a.connected
    Note("Opsional. Sinkronkan sesi, pengaturan latihan, dan titik tubuh ke server pribadi. Video asli serta profil tetap di perangkat.")
    OutlinedTextField(server,{server=it},singleLine=true,label={Text("Alamat HTTPS")},enabled=!connected && !a.syncing)
    if(!connected) OutlinedTextField(token,{token=it},enabled=!a.syncing,label={Text("Kunci pribadi")},singleLine=true,
        visualTransformation=PasswordVisualTransformation())
    if(a.syncStatus.isNotEmpty()) Text(a.syncStatus)
    Action(if(connected) "Sinkronkan sekarang" else "Hubungkan",bright=true,enabled=!a.syncing) {
        if(connected) a.sync() else a.sync(server.trim(),token.trim())
    }
    if(connected || a.syncing) {
        TextButton(onClick={a.disconnect(); token=""}) {
            Text(if(connected) "Putuskan koneksi" else "Batalkan")
        }
        Note("Memutus koneksi menghapus kunci di HP. Riwayat tetap tersimpan.")
    }
}
@Composable private fun Report(a:MainActivity,w:Workout) {
    Text(w.rule.s("Name")+"  ·  "+a.profile,fontWeight=FontWeight.Bold)
    Score(w)
    Note(w.report.s("Visible")+" dari ${w.frames.size} sampel terdeteksi. Sinyal pose ${w.report.i("Confidence")}%. "+
        if(w.hold) "Pertahankan posisi." else "Target tempo ${w.rule.s("Min")}–${w.rule.s("Max")} detik.")
    if(!w.hold) {
        Note(w.reps.groupingBy { it.qualityLabel() }.eachCount().entries.joinToString("  ·  ") { "${it.key} ${it.value}" })

        w.report.optJSONArray("Skipped")?.rows()?.let { rows ->
            Text("Tidak dihitung (${rows.size})",fontWeight=FontWeight.Bold)
            rows.groupBy { it.s("Cue") }.forEach { (cue,items) -> Note("${items.size} × $cue") }
        }
    }
    SetAnalysis(a,w)
    w.report.optJSONArray("Sequence")?.rows()?.let { sequence ->
        Text("Urutan gerakan",fontWeight=FontWeight.Bold)
        Note("Estimasi otomatis. Ketuk bagian untuk memutar. Skor sesi mengikuti latihan yang dipilih.")
        sequence.forEach { part ->
            TextButton(onClick={a.open("");a.segmentReplay=part},modifier=Modifier.fillMaxWidth()) {
                Text(part.n("Start").time()+"–"+part.n("End").time()+" · "+part.s("Name")+" · "+part.i("Count")+" "+part.s("Unit")+" · "+part.s("Grade"))
            }
        }
    }
    if(a.marks.size>=4) {
        Text("Lintasan barbel 2D",fontWeight=FontWeight.Bold)
        Note(remember(w,a.marks,a.cm) {barPath(w,a.marks,a.cm.toDoubleOrNull() ?: 0.0).pathText()})
    }
    Action("Simpan PDF",bright=true){a.export("pdf")}
    Line {
        Action("Cetak",Modifier.weight(1f)){printSession(a,w)}
        Action("CSV",Modifier.weight(1f)){a.export("csv")}
    }
    if(w.sample || w.video!=null) {
        Text("Video beranotasi",fontWeight=FontWeight.Bold)
        Line {
            Action("WebM",Modifier.weight(1f)){a.export("webm")}
            Action("MP4",Modifier.weight(1f)){a.export("mp4")}
        }
    }
    Note("Ketuk baris untuk melihat posisi puncak. N/A berarti gerakan lengkap belum terukur.")
    w.reps.forEachIndexed { i,r ->
        HorizontalDivider()
        Column(Modifier.fillMaxWidth().clickable { a.jump(i) }.padding(vertical=6.dp)) {
            Text("#${i+1}  ${r.s("Side")}  ·  ${r.scoreText()} ${r.s("Grade")}  ·  ${(r.n("End")-r.n("Start")).fmt()} dtk",fontWeight=FontWeight.Bold)
            Note("Sudut ${r.n("Angle").degree()}   Lutut ${w.peak(r).n("Knee").degree()}   Badan ${w.peak(r).n("Back").degree()}")
        }
    }
}

@Composable internal fun History(a:MainActivity) {
    var filter by remember {mutableStateOf("")}
    var remove by remember {mutableStateOf("")}
    val shown=a.history.filter {filter=="" || it.s("exercise")==filter}
    val today=java.time.LocalDate.now()
    val zone=java.time.ZoneId.systemDefault()
    val days=(6 downTo 0).map { today.minusDays(it.toLong()) }
    val week=shown.filter { it.s("id")!="sample" }.groupBy {
        java.time.Instant.ofEpochMilli(it.getLong("date")).atZone(zone).toLocalDate()
    }.filterKeys { it in days }
    val recent=week.values.flatten()
    fun count(unit:String)=recent.filter { it.s("unit")==unit }.sumOf {it.i("count")}
    val scores=recent.mapNotNull {it.s("score").toIntOrNull()}
    val max=week.values.maxOfOrNull {it.size} ?: 1
    if(remove!="") AlertDialog(onDismissRequest={remove=""},title={Text("Hapus sesi?")},
        text={Text(if(a.prefs.contains("server") && remove!="sample") "Sesi ini akan dihapus di semua perangkat tersinkron." else "Sesi ini akan dihapus dari HP.")},
        confirmButton={TextButton(onClick={a.delete(remove);remove=""}){Text("Hapus")}},
        dismissButton={TextButton(onClick={remove=""}){Text("Batal")}})
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(14.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        item {Title("Riwayat latihan")}
        item {
            Line {
                Action("Video contoh",Modifier.weight(1f)){a.sample()}
                Action("Mulai kamera",Modifier.weight(1f),true){a.configure("Mulai kamera",filter.ifEmpty{"bicep_curl"})}
            }
        }
        item {
            Column(Modifier.fillMaxWidth().background(Ink,RoundedCornerShape(18.dp)).padding(18.dp)) {
                Text("7 hari terakhir",fontSize=22.sp,fontWeight=FontWeight.Bold,color=Color.White)
                Text("Tanpa sesi contoh",color=Color.LightGray)
                Row(Modifier.padding(vertical=14.dp),verticalAlignment=Alignment.Bottom) {
                    days.forEach { day ->
                        val n=week[day]?.size ?: 0
                        Column(Modifier.weight(1f),horizontalAlignment=Alignment.CenterHorizontally) {
                            if(n>0) Text(n.toString(),color=Lime)
                            Box(Modifier.fillMaxWidth(.78f).height((5+58*n/max).dp)
                                .background(if(n>0) Lime else Color(0xff425547),RoundedCornerShape(5.dp)))
                            Text(day.dayOfWeek.getDisplayName(java.time.format.TextStyle.SHORT,java.util.Locale.forLanguageTag("id")),color=Color.White)
                        }
                    }
                }
                Text("${recent.size} sesi   ·   ${count("rep")} rep   ·   ${count("dtk")} dtk",color=Color.White,fontWeight=FontWeight.Bold)
                Text("Skor rata-rata  "+if(scores.isEmpty()) "—" else scores.average().fmt(),color=Lime)
            }
        }
        item {
            OutlinedButton(modifier=Modifier.fillMaxWidth(),onClick={a.open("Sinkronisasi")}) {
                Text("Sinkronisasi  ·  "+a.syncStatus.ifEmpty { "Lokal" })
            }
        }
        item { Exercise(filter,true){filter=it} }
        if(shown.isEmpty()) item { Note("Belum ada sesi. Mulai kamera atau analisis video di Studio.") }
        items(shown,key={it.s("id")}) { row ->
            Line {
                Column(Modifier.weight(1f).clickable {a.replay(row.s("id"))}.padding(vertical=8.dp)) {
                    Text(Scorer.rule(row.s("exercise")).s("Name")+" · ${row.i("count")} ${row.s("unit")} · ${row.s("grade")}",fontWeight=FontWeight.Bold)
                    Note(java.text.DateFormat.getDateTimeInstance(2,3).format(java.util.Date(row.getLong("date")))+
                        if(row.s("id")=="sample") " · Contoh" else " · ${row.n("kg").fmt()} kg")
                    if(row.i("sets")>0) Note("Target ${row.i("sets")} × ${row.i("goal")} · ${row.s("model")}")
                }
                TextButton(onClick={remove=row.s("id")}) { Text("Hapus",color=Color(0xff982820)) }
            }
            HorizontalDivider()
        }
    }
}

@Composable private fun Privacy(a:MainActivity) {
    var pass by remember {mutableStateOf("")}
    var details by remember {mutableStateOf(false)}
    var consent by remember {mutableStateOf(a.prefs.getBoolean("diagnostics",false))}
    @Composable fun option(text:String,on:Boolean,toggle:(Boolean)->Unit){
        Row(Modifier.fillMaxWidth().heightIn(min=48.dp).toggleable(on,role=Role.Switch,onValueChange=toggle),
            verticalAlignment=Alignment.CenterVertically){
            Text(text,Modifier.weight(1f))
            Switch(on,null)
        }
    }
    HorizontalDivider()
    option("Mode gelap",a.dark){a.dark=it;a.prefs.edit().putBoolean("dark",it).apply()}
    RangeManager(a)
    var reports by remember{mutableStateOf(JSONObject(a.prefs.getString("bench","{}")!!))}
    var showReports by remember{mutableStateOf(false)}
    if(reports.length()>0){
        Action(if(showReports)"Tutup performa" else "Performa kamera"){showReports=!showReports}
        if(showReports){
            Note("Sesi terakhir tiap mode di perangkat ini. Tanda — berarti data tidak tersedia.")
            for(key in reports.keys())Text(reports.s(key))
            TextButton(onClick={a.prefs.edit().remove("bench").apply();reports=JSONObject()}){Text("Hapus ringkasan performa")}
        }
    }
    Title("Cadangan terenkripsi")
    Note("Pindahkan sesi, program dan ukuran tubuh ke Android atau web. Tanpa video dan kunci server. Maksimal 16 MiB per cadangan.")
    OutlinedTextField(pass,{pass=it.take(128)},Modifier.fillMaxWidth(),singleLine=true,
        label={Text("Kata sandi · minimal 12 karakter")},visualTransformation=PasswordVisualTransformation(),
        keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Password))
    Note("Simpan kata sandi sendiri. Data yang sudah ada tetap dipertahankan.")
    Action("Buat cadangan",enabled=pass.length>=12){a.backup(pass,false);pass=""}
    Action("Pulihkan cadangan",enabled=pass.length>=12 && !a.connected){a.backup(pass,true);pass=""}
    if(a.connected)Note("Putuskan sinkronisasi sebelum memulihkan data.")
    HorizontalDivider()
    option("Catat kegagalan aplikasi",consent){
        consent=it
        val edit=a.prefs.edit().putBoolean("diagnostics",it)
        if(!it)edit.remove("crashes")
        edit.apply()
    }
    Note("Hanya jumlah kegagalan di perangkat. Matikan untuk menghapusnya.")
    if(consent)TextButton(onClick={a.exportDiagnostics()}){Text("Ekspor laporan · "+a.prefs.getInt("crashes",0))}
    TextButton(onClick={details=!details}){Text("Privasi dan data")}
    if(details)Note("Kamera diproses di perangkat. Rekaman kamera sementara dihapus saat aplikasi dibuka kembali. Riwayat dan ukuran tersimpan terenkripsi. Hapus melalui Riwayat atau Progres. Saat disambungkan, koordinat pose dan data sesi dikirim ke server pribadi. Jadwal perlu izin terpisah. Ukuran tubuh tetap lokal. Berkas ekspor biasa tidak terenkripsi. Anda dapat memutus sinkronisasi di Riwayat. Salinan server dan cadangan perlu dihapus terpisah melalui pengelola server.")
    if(details) {
        Note("Untuk menghapus sesi tersinkron, hapus saat terhubung dan tunggu sinkronisasi selesai. Penanda penghapusan tetap di server. Minta pengelola server membersihkan cadangan.")
        TextButton(onClick={
            runCatching { a.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW,android.net.Uri.parse("https://github.com/rafaelvitoadrian/fitness-trainer-pose-estimation/blob/v1.16.0/release/Privacy.md"))) }
                .onFailure { a.toast("Buka kebijakan di peramban saat terhubung.") }
        }) { Text("Kebijakan privasi di GitHub") }
        Note("Gambar dan video diproses di perangkat. MediaPipe dapat mengirim metrik penggunaan dan performa ke Google untuk mengukur dan meningkatkan layanan. Google tidak menerima gambar atau video melalui MediaPipe. Anda dapat membatalkan dan tetap memakai fitur tanpa analisis kamera atau video. Kebijakan Google tersedia di policies.google.com/privacy.")
        Note("Formlab bukan perangkat medis dan tidak mendiagnosis, mengobati, menyembuhkan atau mencegah penyakit. Untuk saran medis, hubungi tenaga kesehatan.")
    }
}

@Composable private fun SetAnalysis(a:MainActivity,w:Workout) {
    val sets=remember(w){ w.report.optJSONArray("Sets")?.rows().orEmpty() }
    if(sets.isEmpty()) return
    var index by remember(w){mutableIntStateOf(0)}
    val set=sets[index]
    fun replay(number:Int) {
        a.jump(number-1)
        a.reportReplay=number-1
    }
    HorizontalDivider()
    Text("Analisis set",fontSize=18.sp,fontWeight=FontWeight.Bold,modifier=Modifier.semantics { heading() })
    if(sets.size>1) {
        LazyRow(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            items(sets.size) { i ->
                FilterChip(selected=i==index,onClick={index=i},label={Text("Set ${i+1}")})
            }
        }
    }
    val samples=set.i("Reliable")
    val unit=w.report.s("Unit")
    Text("Set ${set.i("Set")} · ${set.i("Count")} $unit · ${set.i("Score")} ${set.s("Grade")}",fontWeight=FontWeight.Bold)
    val tracks=set.getJSONArray("Tracks").rows()
    tracks.forEach { t ->
        val arc=t.n("Arc")
        Text("${t.s("Side")} · ${t.i("Count")} $unit · Skor ${t.i("Score")}",fontWeight=FontWeight.Medium)
        if(!w.hold) {
            LinearProgressIndicator(progress={ (arc/180).toFloat().coerceIn(0f,1f) },modifier=Modifier.fillMaxWidth(),trackColor=MaterialTheme.colorScheme.outlineVariant)
            Note("Rentang ${arc.degree()} · ${t.n("Seconds").fmt()} dtk · ${t.n("Speed").roundToInt()}°/dtk")
        }
        t.optJSONObject("Change")?.let { delta ->
            fun signed(n:Int)=if(n>0) "+$n" else "$n"
            Note("3 akhir vs 3 awal · Skor "+signed(delta.i("Score"))+
                if(w.hold) "" else " · Laju "+signed(delta.i("Speed"))+"% · Rentang "+signed(delta.n("Arc").roundToInt())+"°")
        }
    }
    if(!set.isNull("Gap")) Note((if(tracks.size==2) "Selisih rentang kiri dan kanan " else "Selisih sudut kiri dan kanan ")+set.n("Gap").degree())
    if(samples>0) Note((if(w.hold) "" else "Median gerak. ")+"Perbandingan memakai sinyal minimal 80%. Tren perlu 6 $unit berurutan per sisi.")
    Text(set.s("Focus"),fontWeight=FontWeight.Bold,color=Green)
    if(set.i("Review")>0) {
        Line {
            Action("Tinjau #${set.i("Review")}",Modifier.weight(1f),true){replay(set.i("Review"))}
            if(set.i("Reference")>0) Action("Acuan #${set.i("Reference")}",Modifier.weight(1f)){replay(set.i("Reference"))}
        }
    }
    HorizontalDivider()
}
