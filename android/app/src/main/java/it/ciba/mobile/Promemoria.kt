package it.ciba.mobile

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

/** I promemoria dei pasti. La pagina dice gli orari e che cosa è già segnato; la sveglia la tiene Android, anche ad app chiusa. */
class Promemoria : BroadcastReceiver() {
    override fun onReceive(c: Context, i: Intent) {
        val k = i.getStringExtra("k")
        if (i.action == SUONA && k != null) runCatching { suona(c, k) }
        pianifica(c)
    }

    companion object {
        private const val SUONA = "it.ciba.PROMEMORIA"
        private val TUTTI = listOf("colazione", "pranzo", "spuntino", "cena")
        private fun casa(c: Context) = c.getSharedPreferences("promemoria", Context.MODE_PRIVATE)
        private fun oggi() = SimpleDateFormat("yyyy-MM-dd", Locale.ROOT).format(Date())
        private fun lista(c: Context) = JSONArray(casa(c).getString("lista", "[]")).let { l -> (0 until l.length()).map { l.getJSONObject(it) } }

        @Synchronized fun salva(c: Context, o: JSONObject) {
            val l = o.getJSONArray("lista").toString(); val nuovi = l != casa(c).getString("lista", "[]")
            casa(c).edit().putString("lista", l).putString("giorno", o.getString("giorno")).putString("fatti", o.getJSONArray("fatti").toString()).putBoolean("scrivi", o.optBoolean("scrivi")).apply()
            // Una sveglia passata da mezz'ora e mai suonata vuol dire che il telefono ha fermato Ciba.
            val adesso = System.currentTimeMillis(); val saltate = TUTTI.count { casa(c).getLong("prossima-$it", Long.MAX_VALUE) < adesso - 1_800_000 }
            if (saltate > 0) casa(c).edit().putInt("persi", persi(c) + saltate).apply()
            if (nuovi || saltate > 0) pianifica(c)
        }
        fun persi(c: Context) = casa(c).getInt("persi", 0)
        private fun intento(c: Context, k: String) = PendingIntent.getBroadcast(c, TUTTI.indexOf(k), Intent(c, Promemoria::class.java).setAction(SUONA).putExtra("k", k), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        /** Una sveglia per pasto, sempre la prossima. Si rifà quando suona, al riavvio, a un aggiornamento e se cambia l'ora. */
        @Synchronized fun pianifica(c: Context) {
            val s = c.getSystemService(AlarmManager::class.java); val e = casa(c).edit(); TUTTI.forEach { s.cancel(intento(c, it)); e.remove("prossima-$it") }
            for (p in lista(c)) runCatching {
                val (h, m) = p.getString("ora").split(":").map { it.toInt() }
                val q = Calendar.getInstance().apply { set(Calendar.HOUR_OF_DAY, h); set(Calendar.MINUTE, m); set(Calendar.SECOND, 0); set(Calendar.MILLISECOND, 0); if (timeInMillis <= System.currentTimeMillis()) add(Calendar.DAY_OF_YEAR, 1) }
                s.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, q.timeInMillis, intento(c, p.getString("k"))); e.putLong("prossima-${p.getString("k")}", q.timeInMillis)
            }
            e.apply()
        }
        private fun suona(c: Context, k: String) {
            if (MainActivity.viva?.davanti == true) return
            casa(c).edit().putInt("persi", 0).apply()
            val s = casa(c); val fatti = JSONArray(s.getString("fatti", "[]"))
            if (s.getString("giorno", "") == oggi() && (0 until fatti.length()).any { fatti.getString(it) == k }) return
            val p = lista(c).firstOrNull { it.getString("k") == k } ?: return
            Avvisi.manda(c, JSONObject().put("id", "promemoria-$k").put("titolo", p.getString("titolo")).put("testo", p.getString("testo")).put("promemoria", true).put("scrivi", s.getBoolean("scrivi", false)))
        }
    }
}
