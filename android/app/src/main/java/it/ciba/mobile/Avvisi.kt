package it.ciba.mobile

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/** Il risultato quando non stai guardando l'app. Dalla notifica si annulla, si risponde o si corregge senza aprirla. */
object Avvisi {
    private const val CANALE = "pasti"; private const val RICORDA = "promemoria"; private const val N = 1
    private fun centro(c: Context) = c.getSystemService(NotificationManager::class.java)
    fun permesso(c: Context) = Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    /** Il permesso c'è, le notifiche dell'app sono accese e il canale dei promemoria non è stato spento. */
    fun libere(c: Context) = permesso(c) && centro(c).areNotificationsEnabled() && centro(c).getNotificationChannel(RICORDA)?.importance != NotificationManager.IMPORTANCE_NONE
    fun togli(c: Context) = centro(c).cancelAll()

    private fun base(c: Context, titolo: String, testo: String, ricorda: Boolean = false): Notification.Builder {
        if (ricorda) centro(c).createNotificationChannel(NotificationChannel(RICORDA, Testi.t(c, "Promemoria dei pasti"), NotificationManager.IMPORTANCE_DEFAULT).apply { description = Testi.t(c, "All’ora che hai scelto, se quel pasto non c’è ancora") })
        centro(c).createNotificationChannel(NotificationChannel(CANALE, Testi.t(c, "Pasti capiti"), NotificationManager.IMPORTANCE_DEFAULT).apply { description = Testi.t(c, "Quando Ciba capisce quello che hai scritto e l’app è chiusa"); setSound(null, null) })
        return Notification.Builder(c, if (ricorda) RICORDA else CANALE).setSmallIcon(R.drawable.ic_avviso).setColor(c.getColor(R.color.blu)).setContentTitle(titolo).setContentText(testo).setStyle(Notification.BigTextStyle().bigText(testo)).setAutoCancel(true)
    }
    fun manda(c: Context, o: JSONObject) {
        if (!permesso(c)) return; val id = o.getString("id"); val pasto = o.optString("pasto"); val segno = pasto.ifEmpty { id }; val ricorda = o.optBoolean("promemoria"); val b = base(c, o.getString("titolo"), o.getString("testo"), ricorda)
        b.setContentIntent(PendingIntent.getActivity(c, segno.hashCode(), Intent("it.ciba.PASTO").setClass(c, MainActivity::class.java).putExtra("pasto", pasto).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        fun invia(tipo: String, testo: String?, muta: Boolean): PendingIntent = PendingIntent.getBroadcast(c, 0, Intent(c, Risposta::class.java).setData(Uri.parse("ciba-avviso://$id/$tipo/${Uri.encode(testo.orEmpty())}")).putExtra("tipo", tipo).putExtra("id", id).putExtra("pasto", pasto).putExtra("testo", testo).putExtra("segno", segno), PendingIntent.FLAG_UPDATE_CURRENT or if (muta && Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else if (muta) 0 else PendingIntent.FLAG_IMMUTABLE)
        fun azione(nome: String, i: PendingIntent) = Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_avviso), nome, i)
        if (o.optBoolean("scrivi")) b.addAction(azione(Testi.t(c, "Scrivilo qui"), invia("scritto", null, true)).addRemoteInput(RemoteInput.Builder("testo").setLabel(Testi.t(c, "Pasta al tonno e una mela")).build()).build())
        val opzioni = o.optJSONArray("opzioni") ?: JSONArray(); for (k in 0 until minOf(2, opzioni.length())) b.addAction(azione(opzioni.getString(k), invia("testo", opzioni.getString(k), false)).build())
        if (o.optBoolean("correggi")) b.addAction(azione(if (opzioni.length() > 0) Testi.t(c, "Altro") else Testi.t(c, "Correggi"), invia("scritto", null, true)).addRemoteInput(RemoteInput.Builder("testo").setLabel(if (opzioni.length() > 0) Testi.t(c, "Rispondi") else Testi.t(c, "Per esempio: era metà")).apply { if (opzioni.length() > 2) setChoices(Array(opzioni.length()) { opzioni.getString(it) }) }.build()).build())
        if (o.optBoolean("annulla") && opzioni.length() == 0) b.addAction(azione(Testi.t(c, "Annulla"), invia("annulla", null, false)).build())
        // Il pasto scritto dal promemoria è arrivato: il suo «Lo segno» non serve più.
        if (!ricorda) listOf("colazione", "pranzo", "spuntino", "cena").forEach { centro(c).cancel("promemoria-$it", N) }
        centro(c).notify(segno, N, b.build())
    }
    fun aggiungiComando(c: Context, o: JSONObject) = synchronized(this) { val p = c.getSharedPreferences("sfondo", Context.MODE_PRIVATE); val l = JSONArray(p.getString("comandi", "[]")); l.put(o); p.edit().putString("comandi", l.toString()).commit() }
    fun prendiComandi(c: Context): JSONArray = synchronized(this) { val p = c.getSharedPreferences("sfondo", Context.MODE_PRIVATE); val l = JSONArray(p.getString("comandi", "[]")); if (l.length() > 0) p.edit().remove("comandi").commit(); l }

    class Risposta : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val tipo = i.getStringExtra("tipo") ?: return; val segno = i.getStringExtra("segno") ?: return; val testo = RemoteInput.getResultsFromIntent(i)?.getCharSequence("testo")?.toString() ?: i.getStringExtra("testo")
            if (tipo == "annulla") { centro(c).cancel(segno, N); aggiungiComando(c, JSONObject().put("tipo", "annulla").put("id", i.getStringExtra("id"))) }
            else { if (testo.isNullOrBlank()) return; if (permesso(c)) centro(c).notify(segno, N, base(c, if (i.getStringExtra("pasto").isNullOrEmpty()) Testi.t(c, "Lo segno") else Testi.t(c, "Correggo il pasto"), testo).build()); aggiungiComando(c, JSONObject().put("tipo", "testo").put("pasto", i.getStringExtra("pasto")).put("testo", testo)) }
            val a = MainActivity.viva; if (a?.davanti == true) a.ritorno() else Sfondo.subito(c)
        }
    }
}
