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
    private const val CANALE = "pasti"; private const val N = 1
    private fun centro(c: Context) = c.getSystemService(NotificationManager::class.java)
    fun permesso(c: Context) = Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    fun togli(c: Context) = centro(c).cancelAll()

    private fun base(c: Context, titolo: String, testo: String): Notification.Builder {
        centro(c).createNotificationChannel(NotificationChannel(CANALE, "Pasti capiti", NotificationManager.IMPORTANCE_DEFAULT).apply { description = "Quando Ciba capisce quello che hai scritto e l’app è chiusa"; setSound(null, null) })
        return Notification.Builder(c, CANALE).setSmallIcon(R.drawable.ic_avviso).setColor(c.getColor(R.color.blu)).setContentTitle(titolo).setContentText(testo).setStyle(Notification.BigTextStyle().bigText(testo)).setAutoCancel(true)
    }
    fun manda(c: Context, o: JSONObject) {
        if (!permesso(c)) return; val id = o.getString("id"); val pasto = o.optString("pasto"); val segno = pasto.ifEmpty { id }; val b = base(c, o.getString("titolo"), o.getString("testo"))
        b.setContentIntent(PendingIntent.getActivity(c, segno.hashCode(), Intent("it.ciba.PASTO").setClass(c, MainActivity::class.java).putExtra("pasto", pasto).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        fun invia(tipo: String, testo: String?, muta: Boolean): PendingIntent = PendingIntent.getBroadcast(c, 0, Intent(c, Risposta::class.java).setData(Uri.parse("ciba-avviso://$id/$tipo/${Uri.encode(testo.orEmpty())}")).putExtra("tipo", tipo).putExtra("id", id).putExtra("pasto", pasto).putExtra("testo", testo).putExtra("segno", segno), PendingIntent.FLAG_UPDATE_CURRENT or if (muta && Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else if (muta) 0 else PendingIntent.FLAG_IMMUTABLE)
        fun azione(nome: String, i: PendingIntent) = Notification.Action.Builder(Icon.createWithResource(c, R.drawable.ic_avviso), nome, i)
        val opzioni = o.optJSONArray("opzioni") ?: JSONArray(); for (k in 0 until minOf(2, opzioni.length())) b.addAction(azione(opzioni.getString(k), invia("testo", opzioni.getString(k), false)).build())
        if (o.optBoolean("correggi")) b.addAction(azione(if (opzioni.length() > 0) "Altro" else "Correggi", invia("scritto", null, true)).addRemoteInput(RemoteInput.Builder("testo").setLabel(if (opzioni.length() > 0) "Rispondi" else "Per esempio: era metà").apply { if (opzioni.length() > 2) setChoices(Array(opzioni.length()) { opzioni.getString(it) }) }.build()).build())
        if (o.optBoolean("annulla") && opzioni.length() == 0) b.addAction(azione("Annulla", invia("annulla", null, false)).build())
        centro(c).notify(segno, N, b.build())
    }
    fun aggiungiComando(c: Context, o: JSONObject) = synchronized(this) { val p = c.getSharedPreferences("sfondo", Context.MODE_PRIVATE); val l = JSONArray(p.getString("comandi", "[]")); l.put(o); p.edit().putString("comandi", l.toString()).commit() }
    fun prendiComandi(c: Context): JSONArray = synchronized(this) { val p = c.getSharedPreferences("sfondo", Context.MODE_PRIVATE); val l = JSONArray(p.getString("comandi", "[]")); if (l.length() > 0) p.edit().remove("comandi").commit(); l }

    class Risposta : BroadcastReceiver() {
        override fun onReceive(c: Context, i: Intent) {
            val tipo = i.getStringExtra("tipo") ?: return; val segno = i.getStringExtra("segno") ?: return; val testo = RemoteInput.getResultsFromIntent(i)?.getCharSequence("testo")?.toString() ?: i.getStringExtra("testo")
            if (tipo == "annulla") { centro(c).cancel(segno, N); aggiungiComando(c, JSONObject().put("tipo", "annulla").put("id", i.getStringExtra("id"))) }
            else { if (testo.isNullOrBlank()) return; if (permesso(c)) centro(c).notify(segno, N, base(c, "Correggo il pasto", testo).build()); aggiungiComando(c, JSONObject().put("tipo", "testo").put("pasto", i.getStringExtra("pasto")).put("testo", testo)) }
            val a = MainActivity.viva; if (a?.davanti == true) a.ritorno() else Sfondo.subito(c)
        }
    }
}
