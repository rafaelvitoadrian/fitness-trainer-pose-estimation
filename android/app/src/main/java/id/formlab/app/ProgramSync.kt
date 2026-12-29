package id.formlab.app

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

internal const val planKey="formlab-plan-v1"
internal const val linkKey="formlab-plan-link"
private fun normalized(p:JSONObject):String {
    val days=p.getJSONArray("days")
    val custom=p.getJSONObject("custom")
    return listOf(p.i("level"),p.i("focus"),List(days.length()){days.getInt(it)}.sorted(),
        List(7){custom.optJSONArray(it.toString())?.toString()}).toString()
}

internal fun planAction(local:String?,link:JSONObject,remote:JSONObject):String {
    val incoming=remote.optJSONObject("plan")
    if(incoming==null)return if(local==null)"same" else "push"
    if(local==null)return "pull"
    if(normalized(incoming)==normalized(JSONObject(local)))return "same"
    if(local==link.s("saved"))return "pull"
    if(link.optLong("revision",-1)==remote.getLong("revision"))return "push"
    return "conflict"
}

internal suspend fun MainActivity.syncProgram(conn:Connection) {
    val start=prefs.getString(linkKey,null)?:return
    val link=JSONObject(start)
    val local=prefs.getString(planKey,null)
    fun current()=!conn.cancelled && prefs.getString(linkKey,null)==start && prefs.getString(planKey,null)==local
    val remote=withContext(Dispatchers.IO){conn.request("/plan","GET",null)}
    if(!current())return
    var rev=remote.getLong("revision")
    require(rev>=0)
    if(rev>0){
        val p=remote.getJSONObject("plan")
        require(p.has("custom")&&p.getJSONArray("days").length()>0)
        Scorer.training(json("today" to "2000-01-01","plan" to p))
    }
    val edit=prefs.edit()
    var saved=local
    when(planAction(local,link,remote)){
        "pull"->{
            saved=remote.getJSONObject("plan").toString()
            edit.putString(planKey,saved)
        }
        "push"->{
            val body=json("revision" to rev,"plan" to JSONObject(requireNotNull(local)))
            withContext(Dispatchers.IO){conn.request("/plan","PUT",body)}
            if(!current())return
            rev++
        }
        "conflict"->{
            edit.putString(linkKey,link.put("conflict",remote).toString()).apply()
            programVersion++
            return
        }
    }
    edit.putString(linkKey,json("revision" to rev,"saved" to (saved ?: JSONObject.NULL)).toString()).apply()
    programVersion++
}

@Composable internal fun ProgramLink(a:MainActivity,plan:JSONObject) {
    if(!a.connected){Note("Untuk berbagi jadwal antarperangkat, hubungkan server di Riwayat → Sinkronisasi.");return}
    val link=remember(a.programVersion){a.prefs.getString(linkKey,null)?.let{JSONObject(it)}}
    val conflict=link?.optJSONObject("conflict")
    Line{
        Text("Sinkronkan program dengan server pribadi",Modifier.weight(1f))
        Switch(checked=link!=null,enabled=!a.syncing,onCheckedChange={on->
            a.prefs.edit().putString(linkKey,if(on)"{}" else null).apply()
            a.programVersion++
            if(on)a.sync()
        })
    }
    if(link==null)return
    if(conflict==null){
        Line{
            Box(Modifier.weight(1f)){Note(a.syncStatus)}
            TextButton(onClick={a.sync()},enabled=!a.syncing){Text("Sinkronkan sekarang")}
        }
        return
    }
    var use by remember(conflict.toString()){mutableIntStateOf(-1)}
    val items=listOf(plan,conflict.getJSONObject("plan"))
    val sources=listOf("perangkat","server")
    Section{
        Title("Dua versi jadwal")
        Note("Pilih jadwal yang ingin dipertahankan.")
        for((i,p) in items.withIndex()){
            val days=p.getJSONArray("days")
            val labels=listOf("Sen","Sel","Rab","Kam","Jum","Sab","Min")
            Text(listOf("Seimbang","Kekuatan","Daya tahan")[p.i("focus")]+" · "+
                listOf("Pemula","Menengah","Lanjut")[p.i("level")]+" · "+
                List(days.length()){labels[days.getInt(it)]}.joinToString(", "))
            for(d in 0..6){
                val moves=p.getJSONObject("custom").optJSONArray(d.toString())?:continue
                Note(labels[d]+" · "+List(moves.length()){Scorer.rule(moves.getString(it)).s("Name")}.joinToString(", "))
            }
            OutlinedButton(onClick={use=i},enabled=!a.syncing){Text("Pilih "+sources[i])}
        }
    }
    if(use>=0)AlertDialog(onDismissRequest={use=-1},title={Text("Ganti jadwal lainnya?")},
        text={Text("Jadwal "+sources[use]+" akan berlaku di kedua perangkat.")},
        confirmButton={TextButton(onClick={
            val next=json("revision" to conflict.getLong("revision"))
            val edit=a.prefs.edit()
            if(use==1){
                edit.putString(planKey,items[1].toString())
                next.put("saved",items[1].toString())
            }
            edit.putString(linkKey,next.toString()).apply()
            a.programVersion++
            use=-1
            a.sync()
        }){Text("Gunakan jadwal")}},dismissButton={TextButton(onClick={use=-1}){Text("Batal")}})
}
