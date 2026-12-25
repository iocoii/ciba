package it.ciba.mobile

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.webkit.WebView
import org.json.JSONObject

/**
 * Il lavoro ad app chiusa. Scrivi un pasto, chiudi, e appena c'è rete questa parte lo fa capire, lo salva e manda la notifica.
 * Usa la stessa pagina dell'app: se è ancora in memoria lavora lì, altrimenti la apre senza schermo.
 */
class Sfondo : JobService() {
    private var p: JobParameters? = null; private var guscio: Guscio? = null
    override fun onStartJob(q: JobParameters): Boolean {
        val a = MainActivity.viva; if (a?.davanti == true) return false
        ora?.cedi(); ora = this; p = q; getSharedPreferences("sfondo", MODE_PRIVATE).edit().putLong("ultimo", System.currentTimeMillis()).apply()
        if (a != null) a.lavora() else guscio = Guscio(applicationContext).also { it.prepara(WebView(applicationContext)).loadUrl("${Guscio.ORIGINE}/index.html#sfondo") }
        return true
    }
    /** Android vuole fermarlo (manca la rete, o è passato troppo tempo): si riprova più tardi, niente va perso. */
    override fun onStopJob(q: JobParameters): Boolean { smonta(); p = null; return true }
    fun fatto(restano: Int) {
        val s = getSharedPreferences("sfondo", MODE_PRIVATE); if (s.getBoolean("prova", false)) { s.edit().remove("prova").apply(); Avvisi.manda(this, JSONObject().put("id", "prova").put("titolo", Testi.t(this, "Funziona")).put("testo", Testi.t(this, "Ciba ha lavorato da sola con l’app chiusa."))) }
        val q = p; smonta(); p = null; if (q != null) jobFinished(q, restano > 0 && q.jobId == SUBITO) }
    /** Si apre l'app: continua lei da dove si era rimasti. */
    fun cedi() = fatto(0)
    private fun smonta() { guscio?.chiudi(); guscio = null; if (ora === this) ora = null }

    companion object {
        private const val SUBITO = 1; private const val SPESSO = 2; var ora: Sfondo? = null; private set
        private fun piano(c: Context) = c.getSystemService(JobScheduler::class.java)
        private fun base(c: Context, id: Int) = JobInfo.Builder(id, ComponentName(c, Sfondo::class.java)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true)
        fun subito(c: Context) { val b = base(c, SUBITO).setBackoffCriteria(30_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL); if (Build.VERSION.SDK_INT >= 31) b.setExpedited(true); runCatching { piano(c).schedule(b.build()) }.onFailure { runCatching { piano(c).schedule(base(c, SUBITO).build()) } } }
        /** Se Android rifiuta un lavoro in sottofondo l'app si apre lo stesso. Ogni tre ore, se c'è rete: corpo, allineamento con gli altri nodi, copia del giorno. */
        fun ogniTanto(c: Context) { runCatching { if (piano(c).getPendingJob(SPESSO) == null) piano(c).schedule(base(c, SPESSO).setPeriodic(3 * 3_600_000L).build()) } }
    }
}
