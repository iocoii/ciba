package it.ciba.mobile

import android.annotation.SuppressLint
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/** La pagina di Ciba e tutto quello che può chiedere anche senza una schermata: rete, chiave, notifiche, corpo, copie. */
open class Guscio(protected val c: Context) {
    private val chiave = Chiave(c); protected val lavori = Executors.newCachedThreadPool(); private val principale = Handler(Looper.getMainLooper()); private var chiuso = false
    lateinit var web: WebView; private set

    @SuppressLint("SetJavaScriptEnabled")
    fun prepara(w: WebView): WebView {
        web = w; w.settings.apply { javaScriptEnabled = true; domStorageEnabled = true; allowFileAccess = false; allowContentAccess = false; mediaPlaybackRequiresUserGesture = false; setSupportZoom(false); builtInZoomControls = false; displayZoomControls = false }
        w.addJavascriptInterface(Ponte(), "Nativo"); w.webViewClient = Pagina(); return w
    }
    fun chiudi() { if (chiuso) return; chiuso = true; web.destroy(); lavori.shutdown() }
    fun js(x: String) { if (!chiuso) web.evaluateJavascript(x, null) }
    fun sulPrincipale(f: () -> Unit) { principale.post(f) }
    protected open fun apriFuori(r: WebResourceRequest) {}
    protected open fun caricata() {}

    private inner class Pagina : WebViewClient() {
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest): WebResourceResponse? {
            if (r.url.host != OSPITE) return null; val p = r.url.path.orEmpty().trimStart('/').ifEmpty { "index.html" }
            val mime = when (p.substringAfterLast('.')) { "html" -> "text/html"; "js" -> "text/javascript"; "css" -> "text/css"; "svg" -> "image/svg+xml"; "woff2" -> "font/woff2"; "webmanifest" -> "application/manifest+json"; else -> "application/octet-stream" }
            return runCatching { WebResourceResponse(mime, "utf-8", c.assets.open("web/$p")) }.getOrElse { WebResourceResponse("text/plain", "utf-8", 404, "Manca", emptyMap(), "".byteInputStream()) }
        }
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean { if (r.url.host == OSPITE) return false; apriFuori(r); return true }
        override fun onPageFinished(v: WebView, u: String) = caricata()
    }

    fun rispondi(id: String, ok: Boolean, v: String) = sulPrincipale { js("window.__nativo(${JSONObject.quote(id)},$ok,${JSONObject.quote(v)})") }
    private inner class Ponte {
        @JavascriptInterface fun chiama(id: String, nome: String, dati: String) { if (!lavori.isShutdown) (if (nome.startsWith("dati.")) Dati.coda else lavori).execute { runCatching { esegui(id, nome, JSONObject(dati)) }.onSuccess { if (it != null) rispondi(id, true, it.toString()) }.onFailure { rispondi(id, false, it.message ?: it.javaClass.simpleName) } } }
    }

    /** null: la risposta arriva dopo, da un'altra parte. */
    protected open fun esegui(id: String, nome: String, o: JSONObject): JSONObject? {
        val fatto = JSONObject()
        when (nome) {
            "http" -> return http(o)
            "chiave" -> { val quale = o.getString("id"); if (o.optBoolean("togli")) chiave.togli(quale) else return fatto.put("coda", chiave.salva(quale, o.optString("chiave").ifEmpty { null }, o.getString("base"))) }
            "versione" -> return fatto.put("codice", c.packageManager.getPackageInfo(c.packageName, 0).longVersionCode)
            "vibra" -> if (MainActivity.viva?.davanti == true) @Suppress("DEPRECATION") c.getSystemService(Vibrator::class.java)?.vibrate(VibrationEffect.createOneShot(o.optLong("ms", 8).coerceIn(1, 40), 90))
            "riquadro" -> { c.getSharedPreferences("riquadro", Context.MODE_PRIVATE).edit().putString("giorno", o.getString("giorno")).putInt("kcal", o.getInt("kcal")).putInt("proteine", o.getInt("proteine")).putInt("obiettivo", o.optInt("obiettivo")).apply(); Riquadro.disegna(c) }
            "vecchi" -> return fatto.put("testo", File(c.filesDir, "pasti.json").takeIf { it.isFile }?.readText() ?: JSONObject.NULL)
            "coda" -> c.getSharedPreferences("sfondo", Context.MODE_PRIVATE).edit().putInt("coda", o.getInt("n")).apply()
            "comeSfondo" -> { val s = c.getSharedPreferences("sfondo", Context.MODE_PRIVATE); return fatto.put("ultimo", s.getLong("ultimo", 0)).put("marca", Build.MANUFACTURER).put("avvisi", Avvisi.libere(c)).put("persi", Promemoria.persi(c)) }
            "provaSfondo" -> { c.getSharedPreferences("sfondo", Context.MODE_PRIVATE).edit().putBoolean("prova", true).apply() }
            "comandi" -> return fatto.put("comandi", Avvisi.prendiComandi(c))
            "avvisa" -> Avvisi.manda(c, o)
            "promemoria" -> Promemoria.salva(c, o)
            "lingua" -> Testi.scegli(c, o.getString("lingua"))
            "togliAvvisi" -> Avvisi.togli(c)
            "sfondoFatto" -> sulPrincipale { Sfondo.ora?.fatto(o.optInt("restano")) }
            "salute" -> return salute(id, o)
            "dati.leggi" -> return Dati.di(c).leggi()
            "dati.righe" -> Dati.di(c).salva("riga", o.getJSONArray("coppie"))
            "dati.cose" -> Dati.di(c).salva("cosa", o.getJSONArray("coppie"))
            "dati.foto" -> return fatto.put("b64", Dati.di(c).leggiFoto(o.getString("id")) ?: JSONObject.NULL)
            "dati.salvaFoto" -> Dati.di(c).salvaFoto(o.getString("id"), o.getString("b64"))
            "dati.togliFoto" -> Dati.di(c).togliFoto(o.getString("id"))
            "copiaDati" -> copia(o.getString("nome"), o.getString("testo").toByteArray())
            "salva" -> {
                val nomeFile = o.getString("nome").replace(Regex("[^\\w.-]"), "_"); val dati = o.getString("testo").toByteArray()
                if (Build.VERSION.SDK_INT >= 29) { val u = c.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, ContentValues().apply { put(MediaStore.Downloads.DISPLAY_NAME, nomeFile); put(MediaStore.Downloads.MIME_TYPE, o.optString("mime", "application/json")) }) ?: error(Testi.t(c, "Non riesco a salvare")); c.contentResolver.openOutputStream(u)!!.use { it.write(dati) } }
                else File(c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), nomeFile).writeBytes(dati)
            }
            else -> error("Non so fare: $nome")
        }
        return fatto
    }

    protected open fun salute(id: String, o: JSONObject): JSONObject? {
        if (Build.VERSION.SDK_INT < 34) { if (o.getString("azione") == "stato") return JSONObject().put("c_e", false).put("dati", 0).put("tutti", 0).put("sfondo", false); error(Testi.t(c, "Health Connect non c’è")) }
        return when (o.getString("azione")) { "stato" -> Salute.stato(c); "leggi" -> Salute(c).leggi(o.optInt("giorni", 8)); else -> error(Testi.t(c, "Serve l’app aperta")) }
    }

    /**
     * Documenti/Ciba: si vede dal gestore dei file e resta anche se l'app si toglie.
     * Le righe tolte dal diario restano come segno, quindi un diario può solo crescere. Se quello nuovo ne ha meno, qualcosa è andato perso:
     * la copia che c'è non si tocca e la nuova va accanto, con un numero (ciba-ultima-2.json).
     */
    private fun copia(nome: String, dati: ByteArray) {
        val quante = quanteRighe(dati); val base = nome.removeSuffix(".json")
        for (n in 1..9) { val qui = if (n == 1) nome else "$base-$n.json"; if (quanteRighe(copiaLeggi(qui)) > quante) continue; copiaScrivi(qui, dati); return }
        error(Testi.t(c, "Non riesco a salvare la copia"))
    }
    private fun quanteRighe(b: ByteArray?) = if (b == null) 0 else runCatching { JSONObject(String(b)).getJSONArray("righe").length() }.getOrDefault(0)
    private val tutti = MediaStore.Files.getContentUri("external"); private val dove = "${Environment.DIRECTORY_DOCUMENTS}/Ciba/"
    private fun vecchiaCartella() = c.getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS)
    // Si ricorda quale file è il suo: se nella cartella ce n'è già uno con quel nome, di un'altra app o di un'installazione di prima, Android ne crea uno accanto,
    // e cercarlo per nome vorrebbe dire crearne uno nuovo ogni giorno.
    private fun mie() = c.getSharedPreferences("copie", Context.MODE_PRIVATE)
    private fun copiaUri(nome: String): Uri? {
        mie().getString(nome, null)?.let { Uri.parse(it) }?.let { u -> if (runCatching { c.contentResolver.openInputStream(u)!!.close() }.isSuccess) return u }
        return c.contentResolver.query(tutti, arrayOf(MediaStore.MediaColumns._ID), "${MediaStore.MediaColumns.DISPLAY_NAME}=? AND ${MediaStore.MediaColumns.RELATIVE_PATH}=?", arrayOf(nome, dove), null)?.use { if (it.moveToFirst()) ContentUris.withAppendedId(tutti, it.getLong(0)) else null }
    }
    private fun copiaLeggi(nome: String): ByteArray? = runCatching {
        if (Build.VERSION.SDK_INT < 29) File(vecchiaCartella(), nome).takeIf { it.isFile }?.readBytes() else copiaUri(nome)?.let { u -> c.contentResolver.openInputStream(u)?.use { it.readBytes() } }
    }.getOrNull()
    private fun copiaScrivi(nome: String, dati: ByteArray) {
        if (Build.VERSION.SDK_INT < 29) { File(vecchiaCartella(), nome).writeBytes(dati); return }
        val u = copiaUri(nome) ?: c.contentResolver.insert(tutti, ContentValues().apply { put(MediaStore.MediaColumns.DISPLAY_NAME, nome); put(MediaStore.MediaColumns.MIME_TYPE, "application/json"); put(MediaStore.MediaColumns.RELATIVE_PATH, dove) }) ?: error(Testi.t(c, "Non riesco a salvare la copia"))
        c.contentResolver.openOutputStream(u, "wt")!!.use { it.write(dati) }
        mie().edit().putString(nome, u.toString()).apply()
    }

    private fun http(o: JSONObject): JSONObject {
        val url = o.getString("url"); require(url.startsWith("http://") || url.startsWith("https://")) { Testi.t(c, "Indirizzo non valido") }
        val k = URL(url).openConnection() as HttpURLConnection
        try {
            k.requestMethod = o.optString("metodo", "GET"); k.connectTimeout = 4000; k.readTimeout = o.optInt("scadenza", 15_000); k.instanceFollowRedirects = false
            val h = o.optJSONObject("intestazioni") ?: JSONObject()
            for (n in h.keys()) k.setRequestProperty(n, SEGNAPOSTO.replace(h.getString(n)) { m -> chiave.per(m.groupValues[1], url) ?: error(Testi.t(c, "Chiave API assente")) })
            val corpo = if (o.has("corpoB64")) Base64.decode(o.getString("corpoB64"), Base64.NO_WRAP) else if (o.has("corpo")) o.getString("corpo").toByteArray() else null
            if (corpo != null) { k.doOutput = true; k.setFixedLengthStreamingMode(corpo.size); k.outputStream.use { it.write(corpo) } }
            val stato = k.responseCode; val b = (if (stato >= 400) k.errorStream else k.inputStream)?.use { it.readBytes() } ?: ByteArray(0)
            return JSONObject().put("stato", stato).apply { if (o.optBoolean("binario") && stato == 200) put("testo", "").put("b64", Base64.encodeToString(b, Base64.NO_WRAP)) else put("testo", String(b)) }
        } finally { k.disconnect() }
    }
    companion object { const val OSPITE = "ciba.local"; const val ORIGINE = "https://$OSPITE"; private val SEGNAPOSTO = Regex("\\{\\{CHIAVE:([\\w-]+)\\}\\}") }
}
