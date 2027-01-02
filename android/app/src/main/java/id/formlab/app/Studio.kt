package id.formlab.app

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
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

internal val Ink=Color(0xff14231e)
internal val Lime=Color(0xffc1fa50)
internal val Green @Composable get()=MaterialTheme.colorScheme.primary
internal val Mist @Composable get()=MaterialTheme.colorScheme.background
internal val Muted @Composable get()=MaterialTheme.colorScheme.onSurfaceVariant
internal val colors=lightColorScheme(primary=Color(0xff3e660c),onPrimary=Color.White,surface=Color.White,
    onSurface=Ink,background=Color(0xfff5f6f3),onBackground=Ink,surfaceVariant=Color(0xfff5f6f3),onSurfaceVariant=Color(0xff52625b),
    surfaceContainerHigh=Color.White,outlineVariant=Color(0xffdfe5df))

private val night=darkColorScheme(primary=Lime,onPrimary=Ink,onSurface=Color(0xffedf5ee),
    background=Color(0xff0e1714),onBackground=Color(0xffedf5ee),surface=Color(0xff1c2b25),
    surfaceVariant=Color(0xff293c32),onSurfaceVariant=Color(0xffb8c9bf),
    surfaceContainerHigh=Color(0xff25372e),outlineVariant=Color(0xff455c50))

@Composable internal fun Title(text:String) = Text(text,fontWeight=FontWeight.Bold,fontSize=22.sp,lineHeight=28.sp,
    modifier=Modifier.semantics { heading() })
@Composable internal fun Note(text:String)=Text(text,color=Muted,style=MaterialTheme.typography.bodyMedium)
@Composable internal fun Action(text:String,modifier:Modifier=Modifier.fillMaxWidth(),bright:Boolean=false,
    enabled:Boolean=true,onClick:()->Unit) {
    Button(onClick=onClick,modifier=modifier.heightIn(min=50.dp),enabled=enabled,
        contentPadding=PaddingValues(8.dp),shape=RoundedCornerShape(14.dp),
        colors=ButtonDefaults.buttonColors(containerColor=if(bright) Lime else Ink,
            contentColor=if(bright) Ink else Color.White)) {Text(text,fontWeight=FontWeight.Bold)}
}
@Composable internal fun Line(content:@Composable RowScope.()->Unit) {
    Row(Modifier.fillMaxWidth(),verticalAlignment=Alignment.CenterVertically,
        horizontalArrangement=Arrangement.spacedBy(8.dp),content=content)
}
@Composable internal fun Section(content:@Composable ColumnScope.()->Unit) {
    Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surface,RoundedCornerShape(18.dp)).padding(16.dp),
        verticalArrangement=Arrangement.spacedBy(12.dp),content=content)
}
@Composable internal fun Choices(names:List<String>,selected:Int,select:(Int)->Unit) {
    Row(Modifier.fillMaxWidth().background(Color(0xffe8ede7),RoundedCornerShape(15.dp)).padding(4.dp)) {
        names.forEachIndexed { i,name ->
            Box(Modifier.weight(1f).heightIn(min=48.dp).clip(RoundedCornerShape(12.dp))
                .background(if(selected==i) Ink else Color.Transparent)
                .semantics { this.selected=i==selected }
                .clickable(role=Role.RadioButton) { select(i) },contentAlignment=Alignment.Center) {
                Text(name,color=if(selected==i) Lime else Ink,fontWeight=FontWeight.SemiBold,fontSize=14.sp)
            }
        }
    }
}

@Composable internal fun App(a:MainActivity) {
    val camera=a.active
    val w=a.workout
    SideEffect {
        val bars=androidx.core.view.WindowCompat.getInsetsController(a.window,a.window.decorView)
        bars.isAppearanceLightStatusBars=camera==null && !a.fullscreen && !a.dark
        bars.isAppearanceLightNavigationBars=bars.isAppearanceLightStatusBars
    }
    MaterialTheme(colorScheme=if(a.dark)night else colors) {
        CompositionLocalProvider(LocalContentColor provides MaterialTheme.colorScheme.onSurface){
        Box(Modifier.fillMaxSize().background(if(camera!=null || a.fullscreen) Ink else Mist).safeDrawingPadding(),
            contentAlignment=Alignment.TopCenter) {
            when {
                camera!=null -> { BackHandler {camera.stop()}; CameraScreen(camera) }
                w==null -> Column(Modifier.align(Alignment.Center)) {
                    if(a.progress==null) Action("Muat ulang contoh"){a.sample()}
                }
                a.fullscreen -> { BackHandler { a.fullscreen=false }; Player(a,w) }
                else -> {
                    BackHandler(a.tab!=0) {a.tab=0}
                    Column(Modifier.widthIn(max=800.dp).fillMaxHeight()) {
                        Line {
                            Spacer(Modifier.width(4.dp))
                            Image(painterResource(R.drawable.logo),null,Modifier.size(29.dp))
                            Text("Formlab",fontSize=21.sp,fontWeight=FontWeight.Bold)
                            Spacer(Modifier.weight(1f))
                            TextButton(onClick={a.open("Panduan")}) {Text("Panduan")}
                            Box(Modifier.size(48.dp).clip(CircleShape).background(Ink)
                                .clickable(role=Role.Button) { a.open("Profil") }.semantics { contentDescription="Profil" },
                                contentAlignment=Alignment.Center) {
                                Text(a.profile.take(2).uppercase(),color=Lime,fontWeight=FontWeight.Bold)
                            }
                            Spacer(Modifier.width(4.dp))
                        }
                        Box(Modifier.weight(1f)) { when(a.tab){0->Studio(a,w);3->History(a);else->Training(a)} }
                        Box(Modifier.padding(horizontal=14.dp,vertical=6.dp)) {
                            Choices(listOf("Studio","Program","Progres","Riwayat"),a.tab) {
                                a.playing=false; a.tab=it
                            }
                        }
                    }
                    if(a.panel.isNotEmpty()) Panels(a,w)
                }
            }
            a.progress?.let { message ->
                Dialog(onDismissRequest={}) {
                    Section {
                        Title(message)
                        LinearProgressIndicator(Modifier.fillMaxWidth())
                        if(message.startsWith("Menganalisis") || message.startsWith("Ekspor"))
                            TextButton(onClick=a::cancel) {Text("Batalkan")}
                    }
                }
            }
        }
    }
    }
}

@Composable private fun Studio(a:MainActivity,w:Workout) {
    val scroll=rememberLazyListState()
    val scope=rememberCoroutineScope()
    LaunchedEffect(w) { scroll.scrollToItem(0) }
    LaunchedEffect(a.reportReplay,w) {
        val index=a.reportReplay
        if(index>=0) {
            w.reps.getOrNull(index)?.let { rep ->
                scroll.scrollToItem(1)
                a.play(rep.n("Start"),rep.n("End"))
                a.chosen=index
            }
            a.reportReplay=-1
        }
    }
    LaunchedEffect(a.segmentReplay,w) {
        a.segmentReplay?.let {
            scroll.scrollToItem(1)
            a.play(it.n("Start"),it.n("End"))
            a.segmentReplay=null
        }
    }
    fun review(i:Int) { a.jump(i); scope.launch {scroll.scrollToItem(1)} }
    LazyColumn(state=scroll,contentPadding=PaddingValues(14.dp),verticalArrangement=Arrangement.spacedBy(12.dp)) {
        item {
            Title("Analisis gerakan")
            Note(if(w.sample) "Video contoh · Coba satu repetisi atau mulai latihan." else
                (if(w.video==null) "Putar pose" else "Video lokal")+"  ·  "+w.data.s("model").replaceFirstChar{it.uppercase()}+
                    "  ·  "+w.data.n("kg").fmt()+" kg")
            Spacer(Modifier.height(14.dp))
            Line {
                Action("Unggah video",Modifier.weight(1f)){a.pick()}
                Action("Mulai kamera",Modifier.weight(1f),true){a.configure("Mulai kamera")}
            }
        }
        item { Player(a,w) }
        if(a.measure) item {
            Section {
                Line {
                    NumberField("Acuan (cm)",a.cm,500,Modifier.weight(1f)){a.cm=it}
                    TextButton(onClick={a.marks=emptyList()}) {Text("Ulangi")}
                }
                val trace=remember(a.marks,a.cm,w) {barPath(w,a.marks,a.cm.toDoubleOrNull() ?: 0.0)}
                Note("Kamera diam. Pakai acuan di bidang gerak barbel dan tandai titik yang sama pada setiap waktu.")
                Text(listOf("Tandai ujung pertama acuan.","Tandai ujung kedua acuan.","Tandai posisi awal barbel.",
                    "Geser waktu maju, lalu tandai barbel.").getOrNull(a.marks.size) ?: trace.pathText())
                if(trace.optBoolean("Valid")) Note("Lintasan 2D · ${trace.i("Points")}/32 titik. Geser waktu untuk menambah titik.")
                BarTracker(a,w)
                if(a.marks.isNotEmpty()) TextButton(onClick={a.marks=a.marks.dropLast(1)}){Text("Urungkan titik")}
            }
        }
        item {
            Section {
                Line {
                    TextButton(onClick={a.open("Jenis latihan")},modifier=Modifier.weight(1f),contentPadding=PaddingValues(0.dp)) {
                        Text(w.rule.s("Name")+"  ▾",fontWeight=FontWeight.Bold,fontSize=17.sp,color=MaterialTheme.colorScheme.onSurface)
                    }
                    TextButton(onClick=a::save){Text("Simpan")}
                }
                val match=w.report.s("Detected")
                if(match.isNotEmpty()&&match!=w.rule.s("ID") && (w.report.optJSONArray("Sequence")?.length() ?: 0)<=1){
                    TextButton(onClick={a.changeExercise(match)}){Text("Mirip "+Scorer.rule(match).s("Name")+" · Hitung ulang")}
                }
                Score(w)
                if(!w.sample) w.report.optJSONArray("Advice")?.rows()?.let { tips ->
                    Column(Modifier.fillMaxWidth().heightIn(max=148.dp).verticalScroll(rememberScrollState())
                        .background(Mist,RoundedCornerShape(12.dp)).padding(12.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                        tips.forEach { tip ->
                            val label=if(w.data.i("goal")>0) "Set "+tip.i("Set") else "Fokus"
                            Text(label+" · "+tip.i("Count")+" "+w.report.s("Unit")+"   "+tip.s("Text"),color=Green,fontSize=14.sp)
                        }
                    }
                }
                HorizontalDivider()
                Chart(a,w)
                Action("Lihat laporan"){a.open("Laporan sesi")}
            }
        }
        item {
            Section {
                Line {
                    Text(if(w.hold) "Detail per detik" else "Detail repetisi",Modifier.weight(1f),fontWeight=FontWeight.Bold)
                    TextButton(onClick={a.export("csv")},enabled=w.reps.isNotEmpty()){Text("Unduh CSV")}
                }
                if(w.reps.isEmpty()) Note(w.report.s("Hint")+" "+w.rule.s("Cue"))
                else {
                    val selected=if(a.chosen>=0) a.chosen else w.reps.indexOfFirst { a.cursor in it.n("Start")..it.n("End") }
                    LazyRow(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        itemsIndexed(w.reps) { i,r ->
                            val on=selected==i
                            Column(Modifier.clip(RoundedCornerShape(12.dp)).background(if(on) Ink else Mist)
                                .clickable {review(i)}.padding(12.dp)) {
                                Text("#${i+1}",color=if(on) Color.White else Muted)
                                Text(r.scoreText()+" "+r.s("Grade"),color=if(on) Lime else Green,fontWeight=FontWeight.Bold)
                            }
                        }
                    }
                    w.reps.getOrNull(selected)?.let { r ->
                        Text("#${selected+1} · "+r.s("Side")+" · "+r.n("Angle").degree()+" · "+(r.n("End")-r.n("Start")).fmt()+" dtk",fontWeight=FontWeight.Bold)
                        if(!w.hold) {
                            Note("Set ${r.i("Set")} · Rentang ${r.n("Arc").degree()} · ${r.n("Speed").roundToInt()}°/dtk")
                            Text(r.qualityLabel(),color=Green,fontWeight=FontWeight.Bold)
                            Note("Menuju titik balik "+r.n("Inbound").fmt()+" · Jeda "+r.n("Pause").fmt()+" · Kembali "+r.n("Return").fmt()+" dtk")
                        }
                        Text(r.s("Cue"))
                        val target=if(w.hold) "" else (if(r.optBoolean("Personal")) " · Target pribadi " else " · Target awal ")+r.n("Target").degree()
                        val depth=if(r.isNull("Angle3D")) " · 2D" else " · Estimasi 3D "+r.n("Angle3D").degree()
                        Note("Sinyal pose "+r.i("Confidence")+"%"+target+depth)
                        Note("Lutut "+w.peak(r).n("Knee").degree()+" · Badan "+w.peak(r).n("Back").degree())
                        ReferencePanel(a,w,r)
                        r.optJSONArray("Joints")?.let { pairs ->
                            var expanded by remember { mutableStateOf(false) }
                            Action(if(expanded) "Tutup perbandingan" else "Bandingkan sisi tubuh"){ expanded=!expanded }
                            if(expanded){
                                Note("Sudut pada titik puncak, dari sisi tubuh Anda. 3D memakai estimasi kedalaman kamera. 2D memakai proyeksi gambar.")
                                for(pair in pairs.rows()){
                                    fun value(key:String)=if(pair.isNull(key)) "—" else pair.n(key).degree()
                                    Text(pair.s("Joint")+" · "+pair.s("Mode"),fontWeight=FontWeight.Bold)
                                    Note("Kiri "+value("Left")+" · Kanan "+value("Right")+" · Selisih "+value("Difference"))
                                }
                                Note("— berarti data kurang. Selisih wajar saat bergerak bergantian. Angka ini tidak mengubah skor dan bukan diagnosis.")
                            }
                        }
                        val parts=r.getJSONObject("Parts")
                        Note(parts.keys().asSequence().joinToString("   "){ it+" "+parts.s(it) })
                        Line {
                            Action("Putar ulang",Modifier.weight(1f)){a.play(r.n("Start"),r.n("End")); scope.launch {scroll.scrollToItem(1)}}
                            Action("GIF pose",Modifier.weight(1f),true){a.export("gif",selected)}
                        }
                    }
                }
            }
        }
    }
}

@Composable internal fun Score(w:Workout) {
    val r=w.report
    val value=r.i("Score")
    val ring=Mist
    Line {
        Box(Modifier.size(96.dp),contentAlignment=Alignment.Center) {
            Canvas(Modifier.fillMaxSize().padding(5.dp)) {
                val line=Stroke(7.dp.toPx(),cap=StrokeCap.Round)
                drawCircle(ring,style=line)
                drawArc(Color(0xff92cf32),-90f,value*3.6f,false,style=line)
            }
            Text(r.scoreText(),fontSize=32.sp,fontWeight=FontWeight.Bold)
        }
        Spacer(Modifier.width(5.dp))
        Column {
            Note("Skor teknik / 100")
            Title("Grade "+r.s("Grade"))
            Text(when {r.isNull("Score")->"Belum dinilai"; value>=90->"Sangat baik"; value>=80->"Baik"
                value>=70->"Cukup baik"; else->"Perlu latihan"},color=Green)
        }
    }
    Line {
        val tempo=if(w.hold) r.s("Current")+" dtk" else if(w.reps.isEmpty()) "—"
            else w.reps.map{it.n("End")-it.n("Start")}.average().fmt()+" dtk"
        listOf((if(w.hold) "Valid" else "Repetisi") to "${w.reps.size} ${r.s("Unit")}",
            "Durasi" to w.duration.time(),(if(w.hold) "Kontinu" else "Tempo") to tempo).forEach { (label,n) ->
            Column(Modifier.weight(1f)) { Note(label); Text(n,fontSize=18.sp,fontWeight=FontWeight.Bold) }
        }
    }
}

@Composable private fun Chart(a:MainActivity,w:Workout) {
    var metric by remember {mutableIntStateOf(0)}
    val name=listOf("Elbow","Knee","Back")[metric]
    val nums=remember(w,name) {
        w.readings.map { if(it.optBoolean("Valid")) it.n(name).toFloat() else -1f }
    }
    Line {
        Box(Modifier.weight(1f)){Choices(listOf("Siku","Lutut","Badan"),metric){metric=it}}
        Text(nums[w.index(a.cursor)].toDouble().degree(),fontWeight=FontWeight.Bold)
    }
    val trace=Green
    val cursor=MaterialTheme.colorScheme.onSurface
    Canvas(Modifier.fillMaxWidth().height(75.dp).pointerInput(w){
        detectTapGestures { a.playing=false; a.chosen=-1; a.cursor=w.duration*it.x/size.width }
    }) {
        val step=size.width/max(1,nums.lastIndex)
        fun pt(i:Int)=Offset(step*i,size.height*(1-nums[i]/180))
        for(i in 1..nums.lastIndex) if(nums[i]>=0 && nums[i-1]>=0) drawLine(trace,pt(i-1),pt(i),1.5.dp.toPx())
        val cur=pt(w.index(a.cursor))
        drawLine(cursor,Offset(cur.x,0f),Offset(cur.x,size.height),2.dp.toPx())
        if(nums[w.index(a.cursor)]>=0) drawCircle(cursor,4.dp.toPx(),cur)
    }
}
