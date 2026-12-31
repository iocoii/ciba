package it.ciba.mobile

import android.content.Context
import android.database.DatabaseErrorHandler
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Il diario, in un database dell'app. L'archivio della pagina (IndexedDB) sta fra i dati del browser interno, che Android può svuotare da solo: il 31/12/2026 è successo.
 * Qui resta finché non si toglie l'app o non se ne cancellano i dati. La pagina tiene anche la sua copia: all'avvio si uniscono, e quella rimasta indietro si completa.
 */
class Dati private constructor(private val c: Context) : SQLiteOpenHelper(c, NOME, null, 1, Rovinato(c)) {
    override fun onCreate(d: SQLiteDatabase) { for (t in TABELLE) d.execSQL("CREATE TABLE $t(k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID") }
    override fun onUpgrade(d: SQLiteDatabase, da: Int, a: Int) {}
    override fun onConfigure(d: SQLiteDatabase) { d.disableWriteAheadLogging(); d.rawQuery("PRAGMA synchronous=FULL", null).use { it.moveToFirst() } }

    /** Le righe viaggiano come testo già pronto: a rileggerle una per una qui si perderebbe solo tempo. */
    fun leggi(): JSONObject {
        val righe = StringBuilder("["); tutte("riga") { _, v -> if (righe.length > 1) righe.append(','); righe.append(v) }; righe.append(']')
        val cose = JSONObject(); tutte("cosa") { k, v -> cose.put(k, v) }
        return JSONObject().put("righe", righe.toString()).put("cose", cose).put("foto", JSONArray(foto().list()?.filter { ID.matches(it) }.orEmpty()))
    }
    private fun tutte(t: String, f: (String, String) -> Unit) = readableDatabase.rawQuery("SELECT k,v FROM $t", null).use { while (it.moveToNext()) f(it.getString(0), it.getString(1)) }
    /** Coppie [chiave, testo]: o entrano tutte, o nessuna. */
    fun salva(t: String, coppie: JSONArray) {
        require(t in TABELLE); val d = writableDatabase; d.beginTransaction()
        try {
            for (i in 0 until coppie.length()) { val x = coppie.getJSONArray(i); d.execSQL("INSERT OR REPLACE INTO $t(k,v) VALUES(?,?)", arrayOf(x.getString(0), x.getString(1))) }
            d.setTransactionSuccessful()
        } finally { d.endTransaction() }
    }

    private fun foto() = File(c.filesDir, "foto").apply { mkdirs() }
    private fun una(id: String): File { require(ID.matches(id)); return File(foto(), id) }
    /** Prima un file accanto, poi il nome: una foto scritta a metà non prende il posto di quella buona. */
    fun salvaFoto(id: String, b64: String) { val f = una(id); val p = File(foto(), "$id.nuova"); p.outputStream().use { it.write(Base64.decode(b64, Base64.NO_WRAP)); it.fd.sync() }; check(p.renameTo(f)) }
    fun leggiFoto(id: String): String? = una(id).takeIf { it.isFile }?.let { Base64.encodeToString(it.readBytes(), Base64.NO_WRAP) }
    fun togliFoto(id: String) { una(id).delete() }

    /** Android, davanti a un database rovinato, lo cancella. Questo lo mette da parte e ne comincia uno nuovo, che si riempie dalla copia della pagina. */
    private class Rovinato(val c: Context) : DatabaseErrorHandler {
        override fun onCorruption(d: SQLiteDatabase) { runCatching { d.close() }; val f = c.getDatabasePath(NOME); if (f.exists()) f.renameTo(File(f.path + ".rovinato-" + System.currentTimeMillis())); File(f.path + "-journal").delete() }
    }

    companion object {
        private const val NOME = "diario.db"; private val TABELLE = listOf("riga", "cosa"); private val ID = Regex("[A-Za-z0-9-]{8,64}")
        /** Uno alla volta e nell'ordine in cui la pagina li chiede: due salvataggi della stessa cosa non si scambiano di posto. */
        val coda: ExecutorService = Executors.newSingleThreadExecutor()
        @Volatile private var uno: Dati? = null
        fun di(c: Context) = uno ?: synchronized(this) { uno ?: Dati(c.applicationContext).also { uno = it } }
    }
}
