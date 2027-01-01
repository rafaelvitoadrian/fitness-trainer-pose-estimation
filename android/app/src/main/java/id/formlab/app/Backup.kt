package id.formlab.app

import android.content.SharedPreferences
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.time.LocalDate
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

// FLB1 || salt(16) || nonce(12) || authenticated UTF-8 JSON lines || tag(16).
// Never reuse the AndroidKeyStore device key for portable data.
internal object Backup {
    private const val limit=16*1024*1024
    private val magic="FLB1".toByteArray()
    private fun crypt(mode:Int,pass:String,salt:ByteArray,iv:ByteArray,data:ByteArray):ByteArray {
        require(pass.length in 12..128)
        val spec=PBEKeySpec(pass.toCharArray(),salt,600000,256)
        val secret=try {
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
        } finally {spec.clearPassword()}
        val cipher=Cipher.getInstance("AES/GCM/NoPadding")
        try {cipher.init(mode,SecretKeySpec(secret,"AES"),GCMParameterSpec(128,iv))}
        finally {secret.fill(0)}
        cipher.updateAAD(magic)
        return cipher.doFinal(data)
    }
    fun seal(pass:String,bytes:ByteArray):ByteArray {
        require(bytes.size<=limit)
        val salt=ByteArray(16).also {random.nextBytes(it)}
        val iv=ByteArray(12).also {random.nextBytes(it)}
        return magic+salt+iv+crypt(Cipher.ENCRYPT_MODE,pass,salt,iv,bytes)
    }
    fun open(pass:String,bytes:ByteArray):ByteArray {
        require(bytes.size in 49..limit+48 && bytes.copyOfRange(0,4).contentEquals(magic))
        return crypt(Cipher.DECRYPT_MODE,pass,bytes.copyOfRange(4,20),bytes.copyOfRange(20,32),
            bytes.copyOfRange(32,bytes.size))
    }
    fun create(pass:String,journal:Journal,prefs:SharedPreferences):ByteArray {
        val data=ByteArrayOutputStream()
        val meta=json("body" to JSONObject(prefs.getString(bodyKey,"{}")!!))
        prefs.getString(planKey,null)?.let {meta.put("plan",JSONObject(it))}
        data.write(meta.toString().toByteArray())
        for(row in journal.index()){
            val id=row.s("id")
            if(id=="sample" || row.optBoolean("deleted"))continue
            val bytes=JSONObject(journal.get(id),sessionFields).toString().toByteArray()
            require(data.size()+1+bytes.size<=limit)
            data.write(10)
            data.write(bytes)
        }
        return seal(pass,data.toByteArray())
    }
    private fun workout(line:String):Workout {
        val row=JSONObject(JSONObject(line),sessionFields)
        require(sessionIdPattern.matches(row.s("id")) && row.optLong("date") in 1..row.optLong("updated") &&
            row.optLong("updated")<=8640000000000000L && row.i("sets") in 0..10 && row.i("goal") in 0..150)
        require(!row.has("model") || row.s("model") in models)
        if(row.has("marks")){
            val marks=row.getJSONArray("marks")
            require(marks.length()<=34)
            for(mark in marks.rows())for(field in listOf("x","y","t"))require(mark.getDouble(field).isFinite())
        }
        return Workout(row)
    }
    fun restore(input:InputStream,pass:String,journal:Journal,prefs:SharedPreferences):Int {
        val buf=ByteArrayOutputStream()
        val chunk=ByteArray(32768)
        while(true){
            val n=input.read(chunk)
            if(n<0)break
            require(buf.size()+n<=limit+48)
            buf.write(chunk,0,n)
        }
        val rows=open(pass,buf.toByteArray()).decodeToString().lineSequence()
        val meta=JSONObject(rows.first())
        val incoming=meta.getJSONObject("body")
        val body=JSONObject(prefs.getString(bodyKey,"{}")!!)
        for(date in incoming.keys()){
            require(LocalDate.parse(date).toString()==date)
            val row=incoming.getJSONObject(date)
            val values=bodyEntry(row.keys().asSequence().associateWith { row.getString(it) })
            if(!body.has(date))body.put(date,values)
        }
        val plan=meta.optJSONObject("plan")
        if(plan!=null){
            require(plan.getJSONArray("days").length()>0 && plan.has("custom"))
            Scorer.training(json("today" to "2000-01-01","plan" to plan))
        }
        // Validate every row before writing. On a storage failure, retry safely.
        val ids=mutableSetOf<String>()
        for(row in rows.drop(1))require(ids.add(workout(row).data.s("id")))
        var count=0
        for(row in rows.drop(1))if(journal.restore(workout(row)))count++
        val edit=prefs.edit().putString(bodyKey,body.toString())
        if(plan!=null && !prefs.contains(planKey))edit.putString(planKey,plan.toString())
        check(edit.commit())
        return count
    }
}
