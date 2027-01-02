package id.formlab.app

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import org.json.JSONObject

internal const val rangeKey="formlab-range-v1"

internal fun readRanges(a:MainActivity)=JSONObject(a.prefs.getString(rangeKey,"{}")!!)
internal fun saveRange(a:MainActivity,id:String,item:JSONObject?) {
    val next=readRanges(a)
    if(item==null) next.remove(id) else next.put(id,item)
    val edit=a.prefs.edit()
    if(next.length()==0) edit.remove(rangeKey) else edit.putString(rangeKey,next.toString())
    edit.apply()
    a.rangeRevision++
}

@Composable private fun Controls(a:MainActivity,id:String,saved:JSONObject){
    TextButton(onClick={saveRange(a,id,JSONObject(saved.toString()).put("Disabled",!saved.optBoolean("Disabled")))}) {
        Text(if(saved.optBoolean("Disabled")) "Aktifkan" else "Nonaktifkan")
    }
    TextButton(onClick={saveRange(a,id,null)}) { Text("Hapus acuan") }
}
@Composable internal fun RangeManager(a:MainActivity){
    val rows=remember(a.rangeRevision){readRanges(a)}
    if(rows.length()==0)return
    var opened by remember{mutableStateOf(false)}
    Action(if(opened)"Tutup daftar acuan" else "Kelola acuan pribadi"){opened=!opened}
    if(opened) for(id in rows.keys()){
        val item=rows.getJSONObject(id)
        Text(Scorer.rule(item.s("Exercise")).s("Name")+" · "+item.s("Side"))
        Line{Controls(a,id,item)}
    }
}

@Composable internal fun ReferencePanel(a:MainActivity,w:Workout,rep:JSONObject){
    var open by remember(w,rep){mutableStateOf(false)}
    Action("Acuan pribadi · "+rep.s("Side")){open=!open}
    if(!open)return
    Note("Versi 1 · Perbandingan lokal. Skor, grade dan riwayat tetap sama.")
    if(w.sample){Note("Gunakan sesi Anda sendiri untuk menyimpan acuan.");return}
    val exercise=w.rule.s("ID")
    val id=exercise+"-"+rep.s("Side")
    val saved=remember(id,a.rangeRevision){readRanges(a).optJSONObject(id)}
    var lengths by remember(w,rep){mutableStateOf(listOf("",""))}
    fun length(i:Int)=if(lengths[i].isEmpty())0.0 else lengths[i].replace(',','.').toDoubleOrNull()?.takeIf{it.isFinite()&&it>0} ?: -1.0
    val result=remember(rep,saved,lengths){Scorer.reference(json("Exercise" to exercise,"Rep" to rep,"First" to length(0),"Second" to length(1)).apply {if(saved!=null)put("Saved",saved)})}
    if(saved!=null){
        Text(if(saved.optBoolean("Disabled"))"Nonaktif" else "Acuan tersimpan")
        Note(result.s("Summary"))
        if(result.s("Detail").isNotEmpty())Text(result.s("Detail"))
        Line{Controls(a,id,saved)}
    }
    Note("Pilih "+(if(w.hold)"detik tahan" else "repetisi")+" yang nyaman. Gunakan sudut kamera yang sama. Jangan memaksakan gerakan.")
    if(!w.hold){
        Note("Opsional · Isi kedua panjang untuk membandingkan jarak relatif. Hanya rasionya disimpan.")
        for(i in 0..1) OutlinedTextField(lengths[i],{v->if(v.length<=6)lengths=lengths.toMutableList().apply{this[i]=v}},
            Modifier.fillMaxWidth(),label={Text(result.getJSONArray("Labels").getString(i)+" (cm)")},
            singleLine=true,keyboardOptions=KeyboardOptions(keyboardType=KeyboardType.Decimal))
    }
    Note(result.s("Error").ifEmpty{result.s("Preview")})
    Action(if(saved==null)"Simpan acuan" else "Ganti acuan",bright=true,enabled=!result.isNull("Candidate")){
        saveRange(a,id,result.getJSONObject("Candidate"))
    }
}
