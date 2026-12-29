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
    fun encrypt(field:String,value:String):String {
        val c=Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.ENCRYPT_MODE,key)
        c.updateAAD(field.toByteArray())
        check(c.iv.size==12)
        return Base64.encodeToString(c.iv+c.doFinal(value.toByteArray()),Base64.NO_WRAP)
    }
    fun decrypt(field:String,value:String):String {
        val bytes=Base64.decode(value,Base64.NO_WRAP)
        val c=Cipher.getInstance("AES/GCM/NoPadding")
        c.init(Cipher.DECRYPT_MODE,key,GCMParameterSpec(128,bytes,0,12))
        c.updateAAD(field.toByteArray())
        return c.doFinal(bytes,12,bytes.size-12).decodeToString()
    }
}

// Store under separate names so a legacy display name or bearer token can
// never be confused with ciphertext. Migrate all personal fields in one edit.
internal class PrivateSettings(private val raw:SharedPreferences): SharedPreferences by raw {
    private val fields=setOf("key","name","server",bodyKey,planKey,linkKey)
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
