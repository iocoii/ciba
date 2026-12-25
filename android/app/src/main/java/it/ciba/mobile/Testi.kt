package it.ciba.mobile

import android.content.Context
import org.json.JSONObject
import java.util.Locale

/** Le poche frasi che dice Android: notifiche, riquadro, errori. In italiano nel codice, tradotte dalla lingua scelta nell'app. */
object Testi {
    private var tutti: JSONObject? = null
    fun lingua(c: Context): String = c.getSharedPreferences("lingua", Context.MODE_PRIVATE).getString("lingua", null) ?: Locale.getDefault().language
    fun scegli(c: Context, l: String) { if (l != lingua(c) || !c.getSharedPreferences("lingua", Context.MODE_PRIVATE).contains("lingua")) { c.getSharedPreferences("lingua", Context.MODE_PRIVATE).edit().putString("lingua", l).apply(); Riquadro.disegna(c) } }
    fun t(c: Context, testo: String, vararg x: Any): String {
        val l = lingua(c); var s = testo
        if (l != "it") { val j = tutti ?: JSONObject(c.resources.openRawResource(R.raw.testi).use { String(it.readBytes()) }).also { tutti = it }; s = (j.optJSONObject(l) ?: j.getJSONObject("en")).optString(testo, testo) }
        x.forEachIndexed { i, v -> s = s.replace("{$i}", v.toString()) }; return s
    }
}
