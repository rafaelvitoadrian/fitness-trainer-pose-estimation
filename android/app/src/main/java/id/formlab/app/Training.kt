package id.formlab.app

import android.graphics.Region
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asComposePath
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.graphics.PathParser
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.time.*
import java.time.format.DateTimeFormatter
import java.util.Locale

private val focuses=listOf("Seimbang","Kekuatan","Daya tahan")
private val levels=listOf("Pemula","Menengah","Lanjut")
private val dateFormat=DateTimeFormatter.ofPattern("d MMM uuuu",Locale.forLanguageTag("id"))
private val shape=RoundedCornerShape(16.dp)
private fun pretty(date:String)=LocalDate.parse(date).format(dateFormat)
private fun JSONObject.items(key:String)=optJSONArray(key)?.rows().orEmpty()
private fun JSONArray.strings()=List(length()){getString(it)}

internal fun defaultPlan()=json("focus" to 0,"level" to 0,"days" to JSONArray(listOf(0,2,4)),"custom" to JSONObject())

internal fun trainingRows(history:List<JSONObject>,zone:ZoneId=ZoneId.systemDefault()):JSONArray{
    val rows=JSONArray()
    for(h in history){
        if(h.s("id")=="sample" || h.optBoolean("deleted") || h.i("count")<=0)continue
        val day=Instant.ofEpochMilli(h.optLong("date")).atZone(zone).toLocalDate()
        val row=JSONObject(h,h.keys().asSequence().toList().toTypedArray())
        row.put("day",day.toString()).put("score",h.s("score").toIntOrNull() ?: JSONObject.NULL)
        rows.put(row)
    }
    return rows
}

@Composable internal fun Training(a:MainActivity){
    var today by remember { mutableStateOf(LocalDate.now().toString()) }
    LaunchedEffect(Unit){while(true){delay(30000);today=LocalDate.now().toString()}}
    var plan by remember(a.programVersion) { mutableStateOf(a.prefs.getString(planKey,null)?.let{JSONObject(it)} ?: defaultPlan()) }
    var day by remember {mutableStateOf("")}
    var exercise by remember {mutableStateOf("")}
    var period by remember {mutableIntStateOf(28)}
    val rows=remember(a.history,today){trainingRows(a.history)}
    val report=remember(rows,plan,today,day,exercise,period){
        Scorer.training(json("today" to today,"selected" to day,"exercise" to exercise,"window" to period,"plan" to plan,"rows" to rows))
    }
    key(a.tab){
        val scroll=rememberScrollState()
        Column(Modifier.fillMaxSize().verticalScroll(scroll).padding(14.dp),verticalArrangement=Arrangement.spacedBy(14.dp)){
            if(a.tab==1) Program(a,report,plan,{ day=it },{
                a.prefs.edit().putString(planKey,it.toString()).apply()
                plan=it
                if(a.prefs.contains(linkKey))a.sync()
            }) else Progress(a,report,{exercise=it},{period=it},scroll)
        }
    }
}

@Composable private fun Editor(title:String,close:()->Unit,content:@Composable ColumnScope.()->Unit){
    Dialog(onDismissRequest=close,properties=DialogProperties(usePlatformDefaultWidth=false)){
        Box(Modifier.widthIn(max=520.dp).padding(14.dp)){
            Section{
                Line{Box(Modifier.weight(1f)){Title(title)}; TextButton(onClick=close){Text("Tutup")}}
                Column(Modifier.weight(1f,false).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp),content=content)
            }
        }
    }
}

@Composable private fun CalendarLine(
    list:List<JSONObject?>,r:JSONObject,compact:Boolean=false,select:(String)->Unit
){
    Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(2.dp)){
        for(d in list){
            if(d==null){Spacer(Modifier.weight(1f));continue}
            val date=d.s("Date")
            val on=date==r.s("Selected")
            val planned=d.optBoolean("Planned")
            val active=d.i("Sessions")>0
            val bg=when{
                on->if(compact)Ink else Lime
                planned->if(compact)Color(0xffecf4e7) else Color(0xff2b4139)
                else->Color.Transparent
            }
            val color=if(compact && !on && !planned) MaterialTheme.colorScheme.onSurface else if(compact==on)Color.White else Ink
            val today=date==r.s("Today")
            Column(Modifier.weight(1f).clip(RoundedCornerShape(10.dp)).background(bg)
                .then(if(today) Modifier.border(1.dp,Green,RoundedCornerShape(10.dp)) else Modifier)
                .clickable(role=Role.Button){select(date)}
                .semantics{this.selected=on;contentDescription=pretty(date)+(if(planned)", terjadwal" else "")+", "+d.i("Sessions")+" sesi"}
                .heightIn(min=if(compact)46.dp else 74.dp),horizontalAlignment=Alignment.CenterHorizontally,
                verticalArrangement=Arrangement.Center){
                if(!compact)Text(d.s("Label"),fontSize=12.sp,color=color)
                Text(d.s("Number"),fontSize=if(compact)14.sp else 18.sp,color=color,fontWeight=FontWeight.Bold)
                if(active)Box(Modifier.size(6.dp).background(if(color==Ink)Green else Lime,RoundedCornerShape(3.dp)))
            }
        }
    }
}

@Composable private fun Program(a:MainActivity,r:JSONObject,plan:JSONObject,select:(String)->Unit,save:(JSONObject)->Unit){
    val week=r.items("Week")
    val selected=r.s("Selected")
    val index=week.indexOfFirst {it.s("Date")==selected}
    val targets=r.items("Targets")
    var edit by remember { mutableStateOf(false) }
    var custom by remember {mutableStateOf(false)}
    Title("Program latihan")
    Line{
        Box(Modifier.weight(1f)){Note(focuses[plan.i("focus")]+" · "+levels[plan.i("level")]+" · "+r.i("Scheduled")+" hari per minggu")}
        OutlinedButton(onClick={edit=true}){Text("Atur program")}
    }
    Column(Modifier.fillMaxWidth().background(Ink,shape).padding(14.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        Line{
            Text(r.s("WeekLabel"),Modifier.weight(1f),color=Color.White,fontWeight=FontWeight.Bold,fontSize=14.sp)
            TextButton(onClick={select(r.s("Today"))}){Text("Hari ini",color=Lime)}
        }
        CalendarLine(week,r,select=select)
        Text("Hari latihan terpenuhi    "+r.i("Weekly")+" / "+r.i("Scheduled"),color=Color.White,fontSize=14.sp)
        LinearProgressIndicator(progress={r.i("Weekly").toFloat()/r.i("Scheduled").coerceAtLeast(1)},
            modifier=Modifier.fillMaxWidth(),color=Lime,trackColor=Color(0xff425549))
    }
    Line{
        Text((if(r.s("Today")==selected)"Hari ini" else week[index].s("Label"))+" · "+r.s("SelectedLabel"),
            modifier=Modifier.weight(1f),fontWeight=FontWeight.Bold)
        if(targets.isNotEmpty())TextButton(onClick={custom=true}){Text("Ubah latihan")}
    }
    Section{
        if(targets.isEmpty()){
            Title("Hari pemulihan")
            Note("Istirahat sesuai kebutuhan. Jadwal berikutnya pada "+pretty(r.s("NextDay"))+".")
            Action("Lihat latihan berikutnya",bright=true){select(r.s("NextDay"))}
        } else {
            if(selected!=r.s("Today"))Note("Mulai latihan ini sekarang untuk mencatatnya hari ini.")
            targets.forEachIndexed {i,t->
                if(i>0)HorizontalDivider()
                Line{
                    Column(Modifier.weight(1f)){
                        Text(t.s("Name"),fontWeight=FontWeight.Bold,fontSize=18.sp)
                        Text(t.s("Sets")+" × "+t.s("Goal")+" "+t.s("Unit")+
                            (if(t.n("Kg")>0)" · "+t.n("Kg").fmt()+" kg" else ""))
                        Text(t.s("Hint"),fontSize=13.sp,lineHeight=18.sp,color=if(t.optBoolean("Increase"))Green else Muted)
                        if(t.i("RecentDays")>0) {
                            Note("Target "+t.s("Adjustment")+" · "+t.i("RecentDays")+" hari latihan")
                            if(t.i("BaseGoal")!=t.i("Goal")) TextButton(onClick={
                                a.configure("Mulai kamera",t.s("ID"))
                                a.goal=t.s("BaseGoal");a.sets=t.s("Sets");a.kg=t.s("Kg")
                            }) {Text("Pakai target awal · ${t.i("BaseGoal")} ${t.s("Unit")}") }
                        }
                        if(t.i("Count")>0)Text("Tercatat "+t.i("Count")+" "+t.s("Unit"),color=Green,fontSize=13.sp)
                    }
                    Action("Mulai",modifier=Modifier.widthIn(min=78.dp).semantics{contentDescription="Mulai "+t.s("Name")}){
                        a.configure("Mulai kamera",t.s("ID"))
                        a.goal=t.s("Goal");a.sets=t.s("Sets");a.kg=t.s("Kg")
                    }
                }
            }
        }
    }
    ProgramLink(a,plan)
    Section{
        Line{
            TextButton(onClick={select(r.s("PreviousMonth"))},modifier=Modifier.semantics{contentDescription="Bulan sebelumnya"}){Text("‹",fontSize=26.sp)}
            Text(r.s("MonthLabel"),Modifier.weight(1f),textAlign=TextAlign.Center,fontWeight=FontWeight.Bold)
            TextButton(onClick={select(r.s("NextMonth"))},modifier=Modifier.semantics{contentDescription="Bulan berikutnya"}){Text("›",fontSize=26.sp)}
        }
        Row{week.forEach {Text(it.s("Label"),Modifier.weight(1f),fontSize=12.sp,textAlign=TextAlign.Center)}}
        val cells=List<JSONObject?>(r.i("Offset")){null}+r.items("Month")
        Column(verticalArrangement=Arrangement.spacedBy(3.dp)){
            for(line in cells.chunked(7))CalendarLine(line+List(7-line.size){null},r,true,select)
        }
        Note("Hijau muda · Jadwal rutin     Titik · Ada sesi")
        HorizontalDivider()
        Text("Sesi · "+r.s("SelectedLabel"),fontWeight=FontWeight.Bold)
        if(r.items("Activity").isEmpty())Note("Belum ada sesi dengan repetisi atau waktu tahan yang valid.")
        r.items("Activity").forEach {entry->
            val rule=Scorer.rule(entry.s("Exercise"))
            TextButton(onClick={a.replay(entry.s("ID"))}){
                Text(rule.s("Name")+" · "+entry.i("Count")+if(rule.s("Mode")=="hold")" dtk" else " rep")
            }
        }
    }
    if(edit)Editor("Atur program",{edit=false}){
        var focus by remember {mutableIntStateOf(plan.i("focus"))}
        var level by remember {mutableIntStateOf(plan.i("level"))}
        var days by remember {mutableStateOf(plan.getJSONArray("days").strings().map{it.toInt()})}
        Text("Fokus");Choices(focuses,focus){focus=it}
        Text("Tingkat");Choices(levels,level){level=it}
        Text("Hari latihan")
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(3.dp)){
            week.forEachIndexed {i,d->
                val on=i in days
                Box(Modifier.weight(1f).heightIn(min=48.dp).clip(RoundedCornerShape(8.dp)).background(if(on)Lime else Mist)
                    .clickable {days=if(on) days-i else days+i}.semantics{this.selected=on},contentAlignment=Alignment.Center){
                    Text(d.s("Label"),fontSize=12.sp,color=if(on)Ink else MaterialTheme.colorScheme.onSurface)
                }
            }
        }
        Note("Pilih minimal satu hari. Sisakan waktu pemulihan. Latihan khusus tetap berlaku saat fokus berubah. Jadwal tersimpan lokal dan dapat disinkronkan jika diaktifkan.")
        Action("Simpan program",bright=true,enabled=days.isNotEmpty()){
            save(JSONObject(plan.toString()).putAll("focus" to focus,"level" to level,"days" to JSONArray(days)))
            edit=false
        }
    }
    if(custom)Editor("Latihan setiap "+week[index].s("Label"),{custom=false}){
        var choices by remember {mutableStateOf(targets.map{it.s("ID")})}
        Note("Pilih 1–6 gerakan sesuai urutan latihan.")
        Column(Modifier.heightIn(max=300.dp).verticalScroll(rememberScrollState())){
            for(rule in Scorer.rules){
                val id=rule.s("ID")
                val n=choices.indexOf(id)
                TextButton(onClick={choices=if(n<0)choices+id else choices-id},enabled=n>=0||choices.size<6,
                    modifier=Modifier.fillMaxWidth().semantics{this.selected=n>=0}){
                    Text(rule.s("Name"),Modifier.weight(1f));Text(if(n>=0)(n+1).toString() else "+")
                }
            }
        }
        val next=JSONObject(plan.toString())
        Action("Simpan latihan",bright=true,enabled=choices.isNotEmpty()){
            next.getJSONObject("custom").put(index.toString(),JSONArray(choices))
            save(next);custom=false
        }
        if(plan.getJSONObject("custom").has(index.toString()))Action("Gunakan susunan otomatis"){
            next.getJSONObject("custom").remove(index.toString());save(next);custom=false
        }
    }
}

@Composable private fun Progress(a:MainActivity,r:JSONObject,choose:(String)->Unit,range:(Int)->Unit,scroll:ScrollState){
    val scope=rememberCoroutineScope()
    val periods=listOf(7,28,90)
    Title("Progres latihan")
    Note("Sesi pribadi · Tanpa video contoh")
    Choices(periods.map{"$it hari"},periods.indexOf(r.i("Window"))){range(periods[it])}
    Row(Modifier.fillMaxWidth().background(Ink,shape).padding(vertical=18.dp,horizontal=10.dp)){
        for((label,value) in listOf("Beruntun" to (r.s("Streak")+" hari"),"Terpanjang" to (r.s("Best")+" hari"),"Total" to (r.s("Total")+" sesi"))){
            Column(Modifier.weight(1f),horizontalAlignment=Alignment.CenterHorizontally){
                Text(value,fontWeight=FontWeight.Bold,color=Lime,fontSize=20.sp)
                Text(label,color=Color.White,fontSize=13.sp)
            }
        }
    }
    Section{
        Title("Perbandingan teknik")
        Exercise(r.s("Exercise"),select=choose)
        val c=r.getJSONObject("Coach")
        val learned=c.optBoolean("Learned")
        Column(Modifier.fillMaxWidth().background(MaterialTheme.colorScheme.surfaceVariant,shape).padding(14.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
            Note("Pelatih pribadi · "+if(learned)c.s("Samples")+" sesi terakhir" else "Panduan gerakan")
            Text(c.s("Focus")+if(learned)" · "+c.s("Mean")+"/100" else "",fontWeight=FontWeight.Bold,fontSize=18.sp)
            Text(c.s("Advice"))
            Note(if(learned)"Rerata berbobot · Perubahan dari sesi pertama ke terakhir "+(if(c.i("Change")>0)"+" else "")+c.s("Change")+" poin."
                else "Saran personal tersedia setelah 3 sesi gerakan ini memiliki rincian teknik.")
        }
        Note("Kini · "+r.s("CurrentLabel")+" · "+r.i("CurrentCount")+" sesi")
        Note("Lalu · "+r.s("PreviousLabel")+" · "+r.i("PreviousCount")+" sesi")
        val comparisons=r.items("Comparison")
        if(comparisons.isEmpty())Note("Belum ada nilai dalam dua periode ini.")
        else {
            ComparisonLine("Indikator","Lalu","Kini","Selisih",true)
            for(c in comparisons){
                val prev=c.s("Previous").toIntOrNull()
                val now=c.s("Current").toIntOrNull()
                val delta=if(prev==null||now==null)"—" else (if(now>prev)"+" else "")+(now-prev)
                ComparisonLine(c.s("Name"),prev?.toString()?:"—",now?.toString()?:"—",delta)
            }
        }
        Note("Setiap sesi memiliki bobot sama. Tanda — berarti data belum tersedia.")
        HorizontalDivider()
        Text("Rekor pribadi · Semua waktu",fontWeight=FontWeight.Bold,fontSize=18.sp)
        if(r.items("Records").isEmpty())Note("Selesaikan satu sesi gerakan ini untuk mencatat rekor.")
        for(v in r.items("Records")){
            val unit=when(v.s("Name")){
                "Terbanyak"->r.s("Unit")
                "Beban tertinggi"->"kg"
                else->"/ 100"
            }
            Row(Modifier.fillMaxWidth().clickable(role=Role.Button){a.replay(v.s("ID"))}.heightIn(min=54.dp),
                verticalAlignment=Alignment.CenterVertically){
                Column(Modifier.weight(1f)){
                    Text(v.s("Name"),fontWeight=FontWeight.Bold)
                    Note(pretty(v.s("Day")))
                }
                Text(v.n("Value").fmt()+" "+unit+"  ↗",color=Green,fontWeight=FontWeight.Bold)
            }
        }
    }
    BodyLog(a,r.s("Today"))
    val badges=r.items("Badges")
    Section{
        Title("Pencapaian · "+badges.count{it.optBoolean("Earned")}+"/"+badges.size)
        for(b in badges){
            val won=b.optBoolean("Earned")
            Line{
                Box(Modifier.size(38.dp).background(if(won)Lime else Mist,shape),contentAlignment=Alignment.Center){
                    Text(if(won)"✓" else "○",color=if(won)Ink else MaterialTheme.colorScheme.onSurface,fontWeight=FontWeight.Bold,fontSize=20.sp)
                }
                Column{
                    Text(b.s("Title"),fontWeight=FontWeight.Bold)
                    Note((if(won)"Diraih · " else "")+b.s("Detail"))
                }
            }
        }
    }
    MuscleMap(a,r.items("Groups"),r.s("Exercise")){
        choose(it)
        scope.launch {scroll.animateScrollTo(0)}
    }
}

@Composable private fun ComparisonLine(name:String,prev:String,now:String,delta:String,header:Boolean=false){
    Row(Modifier.fillMaxWidth()){
        for((i,s) in listOf(name,prev,now,delta).withIndex()){
            Text(s,Modifier.weight(when(i){0->2f;3->1.25f;else->1f}),
                fontSize=14.sp,fontWeight=if(header||i==2)FontWeight.Bold else FontWeight.Normal,
                textAlign=if(i==0) TextAlign.Start else TextAlign.End,color=if(s.startsWith("+")) Green else MaterialTheme.colorScheme.onSurface)
        }
    }
}

private val shades=listOf(Color(0xff374e48),Color(0xff517954),Color(0xff8abd51),Lime)
private class Area(val id:String,svg:String){
    private val path=requireNotNull(PathParser.createPathFromPathData(svg))
    val outline=path.asComposePath()
    val hit=Region().apply { setPath(path,Region(0,0,120,278)) }
}

@Composable private fun Figure(a:MainActivity,side:String,active:String,colors:Map<String,Color>,pick:(String)->Unit){
    val (base,areas)=remember(side){
        val svg=JSONObject(a.assets.open("anatomy.json").bufferedReader().use {it.readText()})
        Area("base",svg.s("base")) to listOf("both",side).flatMap{part->
            val data=svg.getJSONObject(part)
            data.keys().asSequence().map{Area(it,data.s(it))}.toList()
        }
    }
    Canvas(Modifier.fillMaxWidth().aspectRatio(120f/278).pointerInput(areas){
        detectTapGestures {p->
            val x=(p.x*120/size.width).toInt()
            val y=(p.y*278/size.height).toInt()
            areas.lastOrNull{it.hit.contains(x,y)||it.hit.contains(120-x,y)}?.let{pick(it.id)}
        }
    }){
        scale(size.width/120f,size.height/278f,pivot=Offset.Zero){
            drawPath(base.outline,Color(0xff2c403b))
            drawPath(base.outline,Color(0xff6b8178),style=Stroke(.65f))
            for(area in areas){
                val on=area.id==active
                repeat(2){mirror->
                    scale(if(mirror==1)-1f else 1f,1f,pivot=Offset(60f,0f)){
                        drawPath(area.outline,colors.getValue(area.id))
                        drawPath(area.outline,if(on)Color.White else Ink,style=Stroke(if(on)1.5f else .7f))
                    }
                }
            }
        }
    }
}

@Composable private fun MuscleMap(a:MainActivity,groups:List<JSONObject>,selected:String,choose:(String)->Unit){
    var active by remember {mutableStateOf("quads")}
    val high=groups.maxOf{it.i("Sessions")}.coerceAtLeast(1)
    val colors=groups.associate{it.s("ID") to shades[(3*it.i("Sessions")+high-1)/high]}
    val group=groups.first{it.s("ID")==active}
    Column(Modifier.fillMaxWidth().background(Ink,shape).padding(14.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        CompositionLocalProvider(LocalContentColor provides Color.White){
            Title("Peta otot")
            Text("Jumlah sesi yang melibatkan tiap kelompok otot. Makin terang, makin sering dilatih.",fontSize=14.sp)
            Row(Modifier.widthIn(max=380.dp).fillMaxWidth().align(Alignment.CenterHorizontally)){
                for(side in listOf("front","back")){
                    Column(Modifier.weight(1f),horizontalAlignment=Alignment.CenterHorizontally){
                        Figure(a,side,active,colors){active=it}
                        Text(if(side=="front")"Depan" else "Belakang",fontSize=13.sp)
                    }
                }
            }
            for(row in groups.chunked(2))Line{
                for(g in row){
                    val id=g.s("ID")
                    val on=active==id
                    Row(Modifier.weight(1f).clip(shape).background(if(on)Color(0xff344b42) else Ink)
                        .clickable(role=Role.Button){active=id}.semantics{this.selected=on}.heightIn(min=48.dp).padding(6.dp),
                        verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(6.dp)){
                        Box(Modifier.size(12.dp).background(colors.getValue(id),shape))
                        Text(g.s("Name")+" · "+g.i("Sessions"),fontSize=14.sp,lineHeight=18.sp)
                    }
                }
                if(row.size==1)Spacer(Modifier.weight(1f))
            }
            Text(group.s("Name")+" · "+group.i("Sessions")+" sesi",fontWeight=FontWeight.Bold,fontSize=18.sp)
            Text("Pilih gerakan untuk melihat teknik dan rekor.",fontSize=14.sp)
            for(row in group.getJSONArray("Moves").strings().chunked(2))Line{
                for(id in row)OutlinedButton(onClick={choose(id)},modifier=Modifier.weight(1f).semantics{this.selected=id==selected},
                    contentPadding=PaddingValues(6.dp)){
                    Text(Scorer.rule(id).s("Name"),color=if(id==selected)Lime else Color.White,textAlign=TextAlign.Center)
                }
                if(row.size==1)Spacer(Modifier.weight(1f))
            }
            Text("Perkiraan berdasarkan jenis latihan. Satu sesi dapat melibatkan beberapa kelompok otot.",fontSize=13.sp)
        }
    }
}

internal const val bodyKey="formlab-body-v1"
private data class Measure(val key:String,val name:String,val unit:String="cm",val max:Int=300)
private val fields=listOf(Measure("kg","Berat","kg",600),Measure("waist","Pinggang"),
    Measure("chest","Dada"),Measure("arm","Lengan",max=150),Measure("thigh","Paha",max=200))
internal fun bodyEntry(input:Map<String,String>):JSONObject {
    val next=JSONObject()
    for(f in fields){
        val value=input[f.key]?.trim()?.replace(',','.')?.takeIf{it.isNotEmpty()}?:continue
        val number=value.toDoubleOrNull()
        require(number!=null && number>0 && number<=f.max && Regex("[0-9]+([.][0-9])?").matches(value)){
            f.name+" harus lebih dari 0 hingga "+f.max+" dengan maksimal satu angka desimal."
        }
        next.put(f.key,number)
    }
    require(next.length()>0){"Isi minimal satu ukuran."}
    return next
}

@Composable private fun BodyLog(a:MainActivity,today:String){
    var log by remember(a.programVersion){mutableStateOf(JSONObject(a.prefs.getString(bodyKey,"{}")!!))}
    var date by remember{mutableStateOf("")}
    var open by remember{mutableStateOf(false)}
    val dates=log.keys().asSequence().sortedDescending().toList()
    fun save(next:JSONObject){
        a.prefs.edit().putString(bodyKey,next.toString()).apply()
        log=next;date=""
    }
    Section{
        Title("Ukuran tubuh")
        Note("Catat manual pada kondisi yang serupa. Data hanya tersimpan di perangkat ini.")
        for(f in fields){
            val days=dates.filter {log.getJSONObject(it).has(f.key)}
            if(days.isEmpty())continue
            val value=log.getJSONObject(days[0]).n(f.key)
            HorizontalDivider()
            Line{
                Column(Modifier.weight(1f)){
                    Text(f.name);Note(pretty(days[0]))
                }
                Column(Modifier.weight(1.35f),horizontalAlignment=Alignment.End){
                    Text(value.fmt()+" "+f.unit,fontWeight=FontWeight.Bold,fontSize=18.sp)
                    if(days.size>1){
                        val diff=value-log.getJSONObject(days[1]).n(f.key)
                        Note((if(diff>0)"+" else "")+diff.fmt()+" "+f.unit+" sejak "+pretty(days[1]))
                    }else Note("Catatan awal")
                }
            }
        }
        Action("Catat ukuran"){date=today}
        if(dates.isNotEmpty())TextButton(onClick={open=!open}){Text(if(open)"Tutup riwayat" else "Riwayat ukuran · "+dates.size+" hari")}
        if(open)for(d in dates){
            val row=log.getJSONObject(d)
            Line{
                Column(Modifier.weight(1f)){
                    Text(pretty(d),fontWeight=FontWeight.Bold)
                    Note(fields.filter{row.has(it.key)}.joinToString(" · "){it.name+" "+row.n(it.key).fmt()+" "+it.unit})
                }
                TextButton(onClick={date=d}){Text("Ubah")}
            }
        }
    }
    if(date.isNotEmpty())Editor("Catat ukuran",{date=""}){
        var message by remember(date){mutableStateOf("")}
        var remove by remember(date){mutableStateOf(false)}
        var input by remember(date){mutableStateOf(fields.associate{it.key to (log.optJSONObject(date)?.s(it.key)?:"")})}
        OutlinedButton(onClick={
            val day=LocalDate.parse(date)
            val popup=android.app.DatePickerDialog(a,{_,y,m,d->date=LocalDate.of(y,m+1,d).toString()},
                day.year,day.monthValue-1,day.dayOfMonth)
            popup.datePicker.maxDate=System.currentTimeMillis()
            popup.show()
        }){Text("Tanggal · "+pretty(date))}
        Note(if(log.has(date))"Perbarui catatan untuk tanggal ini." else "Isi minimal satu ukuran. Gunakan maksimal satu angka desimal.")
        for(f in fields){
            OutlinedTextField(input.getValue(f.key),{if(it.length<=6)input=input+(f.key to it)},
                modifier=Modifier.fillMaxWidth(),label={Text(f.name+" ("+f.unit+")")},singleLine=true,
                keyboardOptions=androidx.compose.foundation.text.KeyboardOptions(keyboardType=androidx.compose.ui.text.input.KeyboardType.Decimal))
        }
        if(message.isNotEmpty())Text(message,color=MaterialTheme.colorScheme.error)
        Action("Simpan ukuran",bright=true){
            try{save(JSONObject(log.toString()).put(date,bodyEntry(input)))}
            catch(e:IllegalArgumentException){message=e.message?:"Periksa ukuran."}
        }
        if(log.has(date))TextButton(onClick={remove=true}){Text("Hapus catatan")}
        if(remove)AlertDialog(onDismissRequest={remove=false},title={Text("Hapus ukuran "+pretty(date)+"?")},
            confirmButton={TextButton(onClick={save(JSONObject(log.toString()).apply{remove(date)})}){Text("Hapus")}},
            dismissButton={TextButton(onClick={remove=false}){Text("Batal")}})
    }
}
