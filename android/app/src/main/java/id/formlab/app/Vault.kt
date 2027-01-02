package id.formlab.app

import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

internal object DeviceVault {
    private const val alias="formlab-private-v1"
    private val key:SecretKey by lazy {
        val store=KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        store.getKey(alias,null) as? SecretKey ?: KeyGenerator.getInstance("AES","AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build())
            generateKey()
        }
    }
    // Envelope encryption keeps large media landmark arrays out of the
    // Keystore IPC path on Android 8. Only the 32-byte record key goes
    // through AndroidKeyStore. Both layers authenticate the record name.
    private fun crypt(mode:Int,secret:SecretKey,aad:ByteArray,bytes:ByteArray):ByteArray {
        val cipher=Cipher.getInstance("AES/GCM/NoPadding")
        if(mode==Cipher.ENCRYPT_MODE){
            cipher.init(mode,secret)
            cipher.updateAAD(aad)
            check(cipher.iv.size==12)
            return cipher.iv+cipher.doFinal(bytes)
        }
        require(bytes.size>=28)
        cipher.init(mode,secret,GCMParameterSpec(128,bytes.copyOfRange(0,12)))
        cipher.updateAAD(aad)
        return cipher.doFinal(bytes.copyOfRange(12,bytes.size))
    }
    private const val envelopeSize=12+32+16
    fun encrypt(field:String,value:String):String {
        val aad=field.toByteArray()
        val raw=ByteArray(32).also { random.nextBytes(it) }
        try {
            val wrapped=crypt(Cipher.ENCRYPT_MODE,key,aad,raw)
            check(wrapped.size==envelopeSize)
            val data=crypt(Cipher.ENCRYPT_MODE,SecretKeySpec(raw,"AES"),aad,value.toByteArray())
            return Base64.encodeToString(wrapped+data,Base64.NO_WRAP)
        } finally {raw.fill(0)}
    }
    fun decrypt(field:String,value:String):String {
        val bytes=Base64.decode(value,Base64.NO_WRAP)
        require(bytes.size>=envelopeSize+28)
        val aad=field.toByteArray()
        val raw=crypt(Cipher.DECRYPT_MODE,key,aad,bytes.copyOfRange(0,envelopeSize))
        try {
            require(raw.size==32)
            return crypt(Cipher.DECRYPT_MODE,SecretKeySpec(raw,"AES"),aad,
                bytes.copyOfRange(envelopeSize,bytes.size)).decodeToString()
        } finally {raw.fill(0)}
    }
}

// Store under separate names so a legacy display name or bearer token can
// never be confused with ciphertext. Migrate all personal fields in one edit.
internal class PrivateSettings(private val raw:SharedPreferences): SharedPreferences by raw {
    private val fields=setOf("key","name","server","bench",rangeKey,bodyKey,planKey,linkKey)
    private fun path(k:String)=if(k in fields)"private.$k" else k
    init {
        val old=fields.filter { raw.contains(it) }
        if(old.isNotEmpty()){
            val edit=raw.edit()
            for(k in old){
                val name=path(k)
                if(!raw.contains(name))edit.putString(name,DeviceVault.encrypt(name,raw.getString(k,null)!!))
                edit.remove(k)
            }
            edit.apply()
        }
    }
    override fun getString(key:String,defValue:String?):String? {
        if(key !in fields)return raw.getString(key,defValue)
        val name=path(key)
        return raw.getString(name,null)?.let{DeviceVault.decrypt(name,it)} ?: defValue
    }
    override fun contains(key:String)=raw.contains(path(key))
    override fun edit():SharedPreferences.Editor {
        val editor=raw.edit()
        return object:SharedPreferences.Editor by editor {
            override fun putString(key:String,value:String?)=apply {
                val name=path(key)
                editor.putString(name,if(value!=null && key in fields) DeviceVault.encrypt(name,value) else value)
            }
            override fun remove(key:String)=apply {editor.remove(path(key))}
        }
    }
}

internal object Diagnostics {
    @Synchronized fun install(prefs:SharedPreferences){
        if(installed)return
        val previous=Thread.getDefaultUncaughtExceptionHandler() ?: return
        Thread.setDefaultUncaughtExceptionHandler { thread,error->
            try {
                if(prefs.getBoolean("diagnostics",false)){
                    val count=prefs.getInt("crashes",0)
                    prefs.edit().putInt("crashes",count+1).commit()
                }
            } finally {previous.uncaughtException(thread,error)}
        }
        installed=true
    }
    private var installed=false
}
