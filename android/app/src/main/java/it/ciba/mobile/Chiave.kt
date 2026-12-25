package it.ciba.mobile

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.net.URL
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Le chiavi API stanno cifrate nel portachiavi di Android, una per fornitore. La pagina non le rivede mai: le aggiunge il guscio, e solo verso l'indirizzo con cui sono state salvate. */
class Chiave(c: Context) {
    private val p = c.getSharedPreferences("chiave", Context.MODE_PRIVATE)
    // Fino alla 1.4 ce n'era una sola, senza nome.
    init { if (p.contains("dati") && !p.contains("prima.dati")) p.edit().putString("prima.dati", p.getString("dati", null)).putString("prima.iv", p.getString("iv", null)).putString("prima.base", p.getString("base", null)).remove("dati").remove("iv").remove("base").apply() }
    private fun segreta(): SecretKey {
        val k = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }; (k.getKey("ciba-api", null) as? SecretKey)?.let { return it }
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").apply { init(KeyGenParameterSpec.Builder("ciba-api", KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build()) }.generateKey()
    }
    private fun leggi(id: String): String? {
        val iv = Base64.decode(p.getString("$id.iv", null) ?: return null, Base64.NO_WRAP); val dati = Base64.decode(p.getString("$id.dati", null) ?: return null, Base64.NO_WRAP)
        return String(Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, segreta(), GCMParameterSpec(128, iv)) }.doFinal(dati))
    }
    /** Salva o sposta. Un indirizzo di un altro sito vuole la sua chiave: quella vecchia non lo segue. Restituisce le ultime quattro lettere. */
    fun salva(id: String, chiave: String?, base: String): String {
        val pulita = base.trimEnd('/'); val prima = p.getString("$id.base", null); val e = p.edit()
        if (chiave != null) { val c = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, segreta()) }; e.putString("$id.iv", Base64.encodeToString(c.iv, Base64.NO_WRAP)).putString("$id.dati", Base64.encodeToString(c.doFinal(chiave.toByteArray()), Base64.NO_WRAP)) }
        else check(prima == null || URL(prima).host == URL(pulita).host) { "Con un indirizzo diverso serve la sua chiave" }
        e.putString("$id.base", pulita).commit(); return leggi(id)?.takeLast(4).orEmpty()
    }
    fun togli(id: String) { p.edit().remove("$id.dati").remove("$id.iv").remove("$id.base").apply() }
    fun per(id: String, url: String): String? { val base = p.getString("$id.base", null) ?: return null; return if (base.isNotEmpty() && (url == base || url.startsWith("$base/"))) leggi(id) else null }
}
