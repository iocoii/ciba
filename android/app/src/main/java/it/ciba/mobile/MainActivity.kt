package it.ciba.mobile

import android.Manifest
import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.Settings
import android.speech.RecognizerIntent
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.widget.FrameLayout
import android.window.OnBackInvokedDispatcher
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * La schermata di Ciba: la pagina vive dentro l'APK, quindi si apre sempre, senza rete, senza server e senza password.
 * Qui c'è solo quello che serve davanti agli occhi: fotocamera, voce, condivisione, permessi. Il resto sta in [Guscio].
 */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var guscio: Guscio
    private val lavori = Executors.newCachedThreadPool()
    private val arrivi = mutableListOf<JSONObject>()
    private val chiesti = HashMap<Int, (Boolean) -> Unit>()
    private var richiesta = 100
    private var pronta = false
    private var scelta: ValueCallback<Array<Uri>>? = null
    private var scatto: Uri? = null
    private var voce: String? = null
    private var sopra = 0
    private var sotto = 0
    private var tastiera = false
    var davanti = false; private set

    override fun onCreate(s: Bundle?) {
        super.onCreate(s); Sfondo.ora?.cedi(); viva = this; davanti = true; WindowCompat.setDecorFitsSystemWindows(window, false); guscio = Schermo()
        web = guscio.prepara(WebView(this)).apply { setBackgroundColor(getColor(R.color.blu)); overScrollMode = View.OVER_SCROLL_NEVER; isVerticalScrollBarEnabled = false; isHapticFeedbackEnabled = false; webChromeClient = Finestre(); settings.textZoom = (resources.configuration.fontScale * 100).toInt().coerceIn(85, 130) }
        val radice = FrameLayout(this).apply { addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)) }; setContentView(radice)
        ViewCompat.setOnApplyWindowInsetsListener(radice) { _, i ->
            val b = i.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()); val t = i.getInsets(WindowInsetsCompat.Type.ime()).bottom; val d = resources.displayMetrics.density
            tastiera = i.isVisible(WindowInsetsCompat.Type.ime()) && t > 0; (web.layoutParams as FrameLayout.LayoutParams).apply { setMargins(b.left, 0, b.right, if (tastiera) t else 0) }; web.requestLayout()
            sopra = (b.top / d).toInt(); sotto = if (tastiera) 0 else (b.bottom / d).toInt(); margini(); WindowInsetsCompat.CONSUMED
        }
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT) { indietro() }
        if (s == null) accogli(intent); web.loadUrl("${Guscio.ORIGINE}/index.html"); Sfondo.ogniTanto(this)
    }
    private fun margini() = guscio.js("(e=>{if(!e)return;e.style.setProperty('--sat','${sopra}px');e.style.setProperty('--sab','${sotto}px');e.classList.toggle('tastiera',$tastiera)})(document.documentElement)")
    /** Decide la pagina: chiude un foglio o torna a Oggi; se non c'è niente da chiudere si esce. */
    private fun indietro() = web.evaluateJavascript("!!(window.__indietro&&window.__indietro())") { if (it != "true") moveTaskToBack(true) }
    @Deprecated("Serve prima di Android 13") override fun onBackPressed() = indietro()
    override fun onStart() { super.onStart(); davanti = true }
    override fun onResume() { super.onResume(); Avvisi.togli(this); if (pronta) ritorno() }
    /** Si esce con qualcosa ancora da capire: ci pensa il lavoro in sottofondo. */
    override fun onStop() { super.onStop(); davanti = false; val s = getSharedPreferences("sfondo", MODE_PRIVATE); if (s.getInt("coda", 0) > 0 || s.getBoolean("prova", false)) Sfondo.subito(this) }
    override fun onDestroy() { if (viva === this) { viva = null; Sfondo.ora?.let { it.cedi(); Sfondo.subito(applicationContext) } }; guscio.chiudi(); lavori.shutdown(); super.onDestroy() }
    fun ritorno() = guscio.js("window.__ritorno&&window.__ritorno()")
    fun lavora() = guscio.js("window.__sfondo?window.__sfondo():Nativo.chiama('0','sfondoFatto','{\"restano\":1}')")

    // ---- permessi ----
    private fun chiedi(p: Array<String>, poi: (Boolean) -> Unit) = runOnUiThread { val m = p.filter { checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED }; if (m.isEmpty()) poi(true) else { val n = richiesta++; chiesti[n] = poi; requestPermissions(m.toTypedArray(), n) } }
    override fun onRequestPermissionsResult(n: Int, p: Array<String>, esito: IntArray) { super.onRequestPermissionsResult(n, p, esito); chiesti.remove(n)?.invoke(esito.isNotEmpty() && esito.all { it == PackageManager.PERMISSION_GRANTED }) }

    // ---- ciò che arriva da fuori: condivisioni, collegamento, scorciatoie, notifiche ----
    override fun onNewIntent(i: Intent) { super.onNewIntent(i); accogli(i) }
    private fun accogli(i: Intent?) {
        when (i?.action) {
            "it.ciba.SCATTA" -> scatta(DIRETTA); "it.ciba.INCOLLA" -> arriva(JSONObject().put("tipo", "incolla")); "it.ciba.BARRE" -> arriva(JSONObject().put("tipo", "barre"))
            "it.ciba.PASTO" -> i.getStringExtra("pasto")?.takeIf { it.isNotEmpty() }?.let { arriva(JSONObject().put("tipo", "pasto").put("id", it)) }
            Intent.ACTION_PROCESS_TEXT -> i.getCharSequenceExtra(Intent.EXTRA_PROCESS_TEXT)?.let { arriva(JSONObject().put("tipo", "testo").put("testo", it.toString())) }
            "it.ciba.SCRIVI" -> arriva(JSONObject().put("tipo", "scrivi"))
            Intent.ACTION_VIEW -> i.data?.takeIf { it.scheme == "ciba" }?.let { arriva(JSONObject().put("tipo", "collega").put("testo", it.toString())) }
            Intent.ACTION_SEND, Intent.ACTION_SEND_MULTIPLE -> {
                @Suppress("DEPRECATION") val uri: List<Uri> = if (i.action == Intent.ACTION_SEND) listOfNotNull(i.getParcelableExtra(Intent.EXTRA_STREAM)) else i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM).orEmpty()
                val testo = i.getStringExtra(Intent.EXTRA_TEXT); val immagini = i.type?.startsWith("image/") == true
                lavori.execute { runCatching { if (immagini) { val f = JSONArray(); uri.filter { it.scheme == "content" }.forEach { u -> contentResolver.openInputStream(u)?.use { f.put(Base64.encodeToString(it.readBytes(), Base64.NO_WRAP)) } }; arriva(JSONObject().put("tipo", "foto").put("foto", f)) } else { val t = testo ?: uri.firstOrNull()?.takeIf { it.scheme == "content" }?.let { u -> contentResolver.openInputStream(u)?.use { String(it.readBytes()) } }; if (t != null) arriva(JSONObject().put("tipo", "testo").put("testo", t)) } } }
            }
        }
    }
    private fun arriva(o: JSONObject) = runOnUiThread { if (pronta) guscio.js("window.__arrivo(${JSONObject.quote(o.toString())})") else arrivi.add(o) }

    private inner class Finestre : WebChromeClient() {
        override fun onShowFileChooser(v: WebView, k: ValueCallback<Array<Uri>>, p: FileChooserParams): Boolean {
            scelta?.onReceiveValue(null); scelta = k; val immagini = p.acceptTypes.any { it.startsWith("image/") }; if (p.isCaptureEnabled) { scatta(FOTO); return true }
            return runCatching {
                if (immagini && Build.VERSION.SDK_INT >= 33) startActivityForResult(Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*").putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, minOf(30, MediaStore.getPickImagesMaxLimit())), FILE)
                else if (p.acceptTypes.contains("application/json")) startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(DocumentsContract.EXTRA_INITIAL_URI, COPIE), FILE)
                else startActivityForResult(Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(if (immagini) "image/*" else "*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, immagini), FILE); true
            }.getOrElse { scelta = null; false }
        }
        /** Il lettore di codici a barre: solo la fotocamera, e solo per la nostra pagina. */
        override fun onPermissionRequest(r: PermissionRequest) = runOnUiThread { if (r.origin.host == Guscio.OSPITE && r.resources.contentEquals(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) r.grant(r.resources) else r.deny() }
    }
    private fun scatta(codice: Int) = chiedi(arrayOf(Manifest.permission.CAMERA)) { si -> if (!si || runCatching { @Suppress("DEPRECATION") startActivityForResult(fotocamera(), codice) }.isFailure) { scelta?.onReceiveValue(null); scelta = null } }
    /** Foto di passaggio: quelle di ieri non servono più a nessuno. */
    private fun scatti() = File(cacheDir, "scatti").apply { mkdirs(); listFiles()?.filter { System.currentTimeMillis() - it.lastModified() > 86_400_000 }?.forEach { it.delete() } }
    private fun fotocamera(): Intent {
        val d = scatti()
        scatto = FileProvider.getUriForFile(this, "$packageName.foto", File(d, "${System.currentTimeMillis()}.jpg"))
        return Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, scatto).addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    @Deprecated("Basta per un'attività sola") override fun onActivityResult(r: Int, esito: Int, d: Intent?) {
        super.onActivityResult(r, esito, d); val ok = esito == RESULT_OK
        when (r) {
            FOTO -> { scelta?.onReceiveValue(if (ok && scatto != null) arrayOf(scatto!!) else null); scelta = null }
            DIRETTA -> { val u = scatto; if (ok && u != null) lavori.execute { runCatching { contentResolver.openInputStream(u)!!.use { arriva(JSONObject().put("tipo", "foto").put("foto", JSONArray().put(Base64.encodeToString(it.readBytes(), Base64.NO_WRAP)))) } } } }
            FILE -> { val k = d?.clipData; scelta?.onReceiveValue(if (!ok) null else if (k != null) Array(k.itemCount) { k.getItemAt(it).uri } else d?.data?.let { arrayOf(it) }); scelta = null }
            VOCE -> { val id = voce ?: return; voce = null; guscio.rispondi(id, true, JSONObject().put("testo", d?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()).toString()) }
        }
    }

    // ---- ciò che la pagina può chiedere solo con la schermata aperta ----
    private inner class Schermo : Guscio(this@MainActivity) {
        override fun apriFuori(r: WebResourceRequest) { runCatching { startActivity(Intent(Intent.ACTION_VIEW, r.url)) } }
        override fun caricata() = margini()
        override fun esegui(id: String, nome: String, o: JSONObject): JSONObject? {
            val fatto = JSONObject()
            when (nome) {
                "pronto" -> runOnUiThread { pronta = true; margini(); arrivi.toList().also { arrivi.clear() }.forEach { arriva(it) } }
                "copia" -> runOnUiThread { getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Ciba", o.getString("testo"))) }
                "incolla" -> { runOnUiThread { rispondi(id, true, JSONObject().put("testo", getSystemService(ClipboardManager::class.java).primaryClip?.getItemAt(0)?.coerceToText(this@MainActivity)?.toString().orEmpty()).toString()) }; return null }
                "condividi" -> {
                    val testo = o.getString("testo"); val d = scatti(); val f = o.optJSONArray("foto") ?: JSONArray()
                    val uri = ArrayList((0 until f.length()).map { n -> val x = File(d, "invio-${System.currentTimeMillis()}-$n.jpg"); x.writeBytes(Base64.decode(f.getString(n), Base64.NO_WRAP)); FileProvider.getUriForFile(this@MainActivity, "$packageName.foto", x) })
                    // Alcune app prendono la foto e buttano il testo: il prompt resta comunque negli appunti.
                    runOnUiThread { getSystemService(ClipboardManager::class.java).setPrimaryClip(ClipData.newPlainText("Ciba", testo)); val i = Intent(if (uri.size > 1) Intent.ACTION_SEND_MULTIPLE else Intent.ACTION_SEND).setType(if (uri.isEmpty()) "text/plain" else "image/jpeg").putExtra(Intent.EXTRA_TEXT, testo).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); if (uri.size > 1) i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uri) else if (uri.size == 1) i.putExtra(Intent.EXTRA_STREAM, uri[0]); if (uri.isNotEmpty()) i.clipData = ClipData.newUri(contentResolver, "pasto", uri[0]).apply { uri.drop(1).forEach { addItem(ClipData.Item(it)) } }; startActivity(Intent.createChooser(i, Testi.t(this@MainActivity, "Porta il pasto in un’altra chat"))) }
                }
                // La versione nuova arriva da un tuo computer. Android la accetta solo se ha la stessa firma, e chiede conferma.
                "aggiorna" -> {
                    val f = File(File(cacheDir, "scatti").apply { mkdirs() }, "ciba.apk"); val k = URL(o.getString("url")).openConnection() as HttpURLConnection; k.connectTimeout = 5000; k.readTimeout = 60_000
                    try { check(k.responseCode == 200) { Testi.t(this@MainActivity, "Non riesco a scaricare la versione nuova") }; k.inputStream.use { da -> f.outputStream().use { da.copyTo(it) } } } finally { k.disconnect() }
                    val u = FileProvider.getUriForFile(this@MainActivity, "$packageName.foto", f); runOnUiThread { startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(u, "application/vnd.android.package-archive").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) }
                }
                "barre" -> runOnUiThread { (web.parent as View).setBackgroundColor(if (o.optBoolean("chiareSotto")) 0xFF0E0E13.toInt() else 0xFFFFFFFF.toInt()); WindowCompat.getInsetsController(window, web).apply { isAppearanceLightStatusBars = !o.optBoolean("chiare"); isAppearanceLightNavigationBars = !o.optBoolean("chiareSotto") } }
                "detta" -> { runOnUiThread { voce = id; runCatching { @Suppress("DEPRECATION") startActivityForResult(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM).putExtra(RecognizerIntent.EXTRA_LANGUAGE, Testi.lingua(this@MainActivity)).putExtra(RecognizerIntent.EXTRA_PROMPT, Testi.t(this@MainActivity, "Cosa hai mangiato?")), VOCE) }.onFailure { voce = null; rispondi(id, false, "assente") } }; return null }
                // Apre Health Connect o l'app della band: su ogni telefono stanno in un posto diverso delle impostazioni.
                "apri" -> {
                    // Si prova dalla più precisa alla più generica: la scheda dell'app c'è su ogni Android.
                    val cosa = o.getString("cosa"); val scheda = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))
                    val vie = when (cosa) {
                        "salute" -> listOf(Intent("android.health.connect.action.HEALTH_HOME_SETTINGS"), scheda)
                        "avvio" -> listOf("com.hihonor.systemmanager", "com.huawei.systemmanager").flatMap { p -> listOf("appcontrol.activity.StartupAppControlActivity", "startupmgr.ui.StartupNormalAppListActivity").map { a -> Intent().setClassName(p, "$p.$a") } } + scheda
                        "avvisi" -> listOf(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName), scheda)
                        else -> listOf(packageManager.getLaunchIntentForPackage(cosa) ?: error(Testi.t(this@MainActivity, "Questa app non è installata")))
                    }
                    runOnUiThread { val k = vie.indexOfFirst { i -> runCatching { startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }.isSuccess }; if (k < 0) rispondi(id, false, Testi.t(this@MainActivity, "Non riesco ad aprirla")) else rispondi(id, true, JSONObject().put("generica", vie.size > 1 && k == vie.lastIndex).toString()) }; return null
                }
                // Tutte le app che dichiarano di usare Health Connect, anche quelle che Ciba non conosce, più quelle note che non lo dichiarano.
                "appSalute" -> {
                    val pm = packageManager; val parla = listOf(Intent("androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE"), Intent("android.intent.action.VIEW_PERMISSION_USAGE").addCategory("android.intent.category.HEALTH_PERMISSIONS")).flatMap { i -> @Suppress("DEPRECATION") pm.queryIntentActivities(i, 0).map { it.activityInfo.packageName } }.toSet()
                    val note = o.getJSONArray("app").let { l -> (0 until l.length()).map { l.getString(it) } }.filter { pm.getLaunchIntentForPackage(it) != null }
                    val tutte = (note + parla).distinct().filter { it != packageName && !it.startsWith("it.ciba.mobile") && !it.startsWith("com.google.android.healthconnect") && it != "com.google.android.apps.healthdata" && pm.getLaunchIntentForPackage(it) != null }
                    return fatto.put("app", JSONArray(tutte.map { JSONObject().put("app", it).put("nome", Salute.nomeApp(this@MainActivity, it) ?: it).put("scrive", it in parla) }))
                }
                "permessoCamera" -> { chiedi(arrayOf(Manifest.permission.CAMERA)) { rispondi(id, it, if (it) "{}" else "La fotocamera non è permessa") }; return null }
                "permessoAvvisi" -> { if (Build.VERSION.SDK_INT < 33) return fatto; chiedi(arrayOf(Manifest.permission.POST_NOTIFICATIONS)) { si -> rispondi(id, true, JSONObject().put("si", si).toString()) }; return null }
                else -> return super.esegui(id, nome, o)
            }
            return fatto
        }
        override fun salute(id: String, o: JSONObject): JSONObject? { if (Build.VERSION.SDK_INT < 34 || o.getString("azione") != "chiedi") return super.salute(id, o); chiedi(Salute.TUTTI.toTypedArray()) { rispondi(id, true, Salute.stato(this@MainActivity).toString()) }; return null }
    }
    companion object { @Volatile var viva: MainActivity? = null; private set; private const val FOTO = 1; private const val FILE = 2; private const val VOCE = 3; private const val DIRETTA = 4
        /** Dove Ciba mette le copie: chi sceglie un file parte da lì. */
        private val COPIE = DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents/Ciba")
    }
}
