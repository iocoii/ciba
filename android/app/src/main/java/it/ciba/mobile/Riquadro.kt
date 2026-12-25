package it.ciba.mobile

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.text.NumberFormat
import java.time.LocalDate
import java.util.Locale

/** Il riquadro per la schermata Home: il totale di oggi, e si aggiunge un pasto senza cercare l'app. */
class Riquadro : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) = disegna(c)

    companion object {
        fun disegna(c: Context) {
            val p = c.getSharedPreferences("riquadro", Context.MODE_PRIVATE); val n = NumberFormat.getIntegerInstance(Locale.forLanguageTag(Testi.lingua(c)))
            val v = RemoteViews(c.packageName, R.layout.riquadro); val kcal = if (p.getString("giorno", "") == LocalDate.now().toString()) p.getInt("kcal", 0) else 0
            v.setTextViewText(R.id.riga1, if (kcal > 0) "${n.format((kcal + 5) / 10 * 10)} kcal" else Testi.t(c, "Cosa hai mangiato?")); v.setTextViewText(R.id.riga2, if (kcal > 0) "${p.getInt("obiettivo", 0).let { if (it > 0) Testi.t(c, "di {0}, ", n.format(it)) else "" }}${Testi.t(c, "{0} g proteine", n.format(p.getInt("proteine", 0)))}" else Testi.t(c, "Scrivi o fotografa"))
            fun apri(azione: String, codice: Int) = PendingIntent.getActivity(c, codice, Intent(azione).setClass(c, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            v.setOnClickPendingIntent(R.id.scrivi, apri("it.ciba.SCRIVI", 1)); v.setOnClickPendingIntent(R.id.foto, apri("it.ciba.SCATTA", 2))
            AppWidgetManager.getInstance(c).updateAppWidget(ComponentName(c, Riquadro::class.java), v)
        }
    }
}
