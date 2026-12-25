package it.ciba.mobile

import android.content.Context
import android.content.pm.PackageManager
import android.health.connect.AggregateRecordsRequest
import android.health.connect.HealthConnectException
import android.health.connect.HealthConnectManager
import android.health.connect.LocalTimeRangeFilter
import android.health.connect.ReadRecordsRequestUsingFilters
import android.health.connect.ReadRecordsResponse
import android.health.connect.datatypes.ActiveCaloriesBurnedRecord
import android.health.connect.datatypes.AggregationType
import android.health.connect.datatypes.BasalMetabolicRateRecord
import android.health.connect.datatypes.Device
import android.health.connect.datatypes.ExerciseSessionRecord
import android.health.connect.datatypes.ExerciseSessionType
import android.health.connect.datatypes.HeartRateRecord
import android.health.connect.datatypes.Record
import android.health.connect.datatypes.RestingHeartRateRecord
import android.health.connect.datatypes.SleepSessionRecord
import android.health.connect.datatypes.StepsRecord
import android.health.connect.datatypes.TotalCaloriesBurnedRecord
import android.health.connect.datatypes.WeightRecord
import android.os.OutcomeReceiver
import androidx.annotation.RequiresApi
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.Period
import java.time.ZoneId
import java.util.concurrent.CompletableFuture
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit

/** Passi, sonno, battito, peso e allenamenti da Health Connect, dove li scrivono la band e le altre app. Si legge soltanto. */
@RequiresApi(34)
class Salute(private val c: Context) {
    private val m = c.getSystemService(HealthConnectManager::class.java) ?: error("Health Connect non c’è"); private val zona = ZoneId.systemDefault(); private val qui = Executor { it.run() }
    private fun <T : Any> attendi(f: (OutcomeReceiver<T, HealthConnectException>) -> Unit): T { val q = CompletableFuture<T>(); f(object : OutcomeReceiver<T, HealthConnectException> { override fun onResult(r: T) { q.complete(r) } override fun onError(e: HealthConnectException) { q.completeExceptionally(e) } }); return q.get(25, TimeUnit.SECONDS) }
    private fun ok(nome: String) = ha(c, "android.permission.health.READ_$nome")
    private fun giorno(i: Instant) = i.atZone(zona).toLocalDate()

    private fun <T : Any> perGiorno(da: LocalDate, a: LocalDateTime, t: AggregationType<T>): Map<LocalDate, T> =
        attendi { r -> m.aggregateGroupByPeriod(AggregateRecordsRequest.Builder<T>(LocalTimeRangeFilter.Builder().setStartTime(da.atStartOfDay()).setEndTime(a).build()).addAggregationType(t).build(), Period.ofDays(1), qui, r) }.mapNotNull { x -> x.get(t)?.let { x.startTime.toLocalDate() to it } }.toMap()
    private fun perOra(da: LocalDate, a: LocalDateTime, t: AggregationType<Long>): Map<LocalDate, LongArray> {
        val out = HashMap<LocalDate, LongArray>(); var x = da
        // Health Connect dà al massimo cinquemila gruppi alla volta: si va a pezzi di quattro mesi.
        while (x.atStartOfDay() < a) { val y = minOf(x.plusDays(120).atStartOfDay(), a); attendi { r -> m.aggregateGroupByDuration(AggregateRecordsRequest.Builder<Long>(LocalTimeRangeFilter.Builder().setStartTime(x.atStartOfDay()).setEndTime(y).build()).addAggregationType(t).build(), Duration.ofHours(1), qui, r) }.forEach { g -> g.get(t)?.let { v -> val z = g.startTime.atZone(zona); out.getOrPut(z.toLocalDate()) { LongArray(24) }[z.hour] = v } }; x = x.plusDays(120) }
        return out
    }
    private fun <T : Record> tutti(tipo: Class<T>, da: LocalDate, a: LocalDateTime): List<T> {
        val out = ArrayList<T>(); var pagina = -1L
        do { val b = ReadRecordsRequestUsingFilters.Builder(tipo).setTimeRangeFilter(LocalTimeRangeFilter.Builder().setStartTime(da.atStartOfDay()).setEndTime(a).build()).setPageSize(1000); if (pagina != -1L) b.setPageToken(pagina); val r: ReadRecordsResponse<T> = attendi { q -> m.readRecords(b.build(), qui, q) }; out.addAll(r.records); pagina = r.nextPageToken } while (pagina != -1L)
        return out
    }

    /**
     * I totali di Health Connect contano solo le app nella sua lista di priorità: se la band non c'è, il totale manca anche se i dati ci sono.
     * Allora si leggono i dati veri e si tiene, giorno per giorno, l'app che ne ha di più: sommarle conterebbe due volte gli stessi passi.
     */
    private fun <T : Record> daSoli(tipo: Class<T>, da: LocalDate, a: LocalDateTime, inizio: (T) -> Instant, quanto: (T) -> Double): Map<LocalDate, DoubleArray> =
        tutti(tipo, da, a).groupBy { giorno(inizio(it)) }.mapValues { (_, l) -> l.groupBy { it.metadata.dataOrigin.packageName }.values.map { q -> DoubleArray(24).also { o -> q.forEach { r -> o[inizio(r).atZone(zona).hour] += quanto(r) } } }.maxBy { it.sum() } }

    fun leggi(giorni: Int): JSONObject {
        val ora = LocalDateTime.now(); val oggi = ora.toLocalDate(); val da = oggi.minusDays(giorni.toLong().coerceAtLeast(1)); val g = sortedMapOf<LocalDate, JSONObject>(); fun di(d: LocalDate) = g.getOrPut(d) { JSONObject().put("date", d.toString()) }
        val errori = JSONArray(); fun prova(nome: String, f: () -> Unit) { if (ok(nome)) runCatching(f).onFailure { errori.put("$nome: ${(it.cause ?: it).message ?: it.javaClass.simpleName}") } }; val vicino = maxOf(da, oggi.minusDays(60))
        prova("STEPS") {
            val t = perGiorno(da, ora, StepsRecord.STEPS_COUNT_TOTAL).filterValues { it > 0 }; t.forEach { (d, v) -> di(d).put("steps", v) }; if (t.isNotEmpty()) perOra(da, ora, StepsRecord.STEPS_COUNT_TOTAL).forEach { (d, v) -> di(d).put("steps_hours", JSONArray(v.toList())) }
            daSoli(StepsRecord::class.java, vicino, ora, { it.startTime }, { it.count.toDouble() }).filterKeys { it !in t }.forEach { (d, o) -> di(d).put("steps", o.sum().toLong()).put("steps_hours", JSONArray(o.map { it.toLong() })) }
        }
        prova("ACTIVE_CALORIES_BURNED") {
            val t = perGiorno(da, ora, ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL).mapValues { it.value.inCalories / 1000 }.filterValues { it >= 1 }; t.forEach { (d, k) -> di(d).put("calories_kcal", k) }
            daSoli(ActiveCaloriesBurnedRecord::class.java, vicino, ora, { it.startTime }, { it.energy.inCalories / 1000 }).filterKeys { it !in t }.forEach { (d, o) -> if (o.sum() >= 1) di(d).put("calories_kcal", o.sum()) }
        }
        // Certi orologi scrivono solo le calorie totali. Il movimento è quello che resta togliendo il riposo, che Health Connect calcola da sé.
        if (ok("TOTAL_CALORIES_BURNED") && ok("BASAL_METABOLIC_RATE")) prova("TOTAL_CALORIES_BURNED") {
            val tot = perGiorno(da, ora, TotalCaloriesBurnedRecord.ENERGY_TOTAL).mapValues { it.value.inCalories / 1000 }; val riposo = perGiorno(da, ora, BasalMetabolicRateRecord.BASAL_CALORIES_TOTAL).mapValues { it.value.inCalories / 1000 }
            tot.forEach { (d, k) -> val r = riposo[d]; if (r != null && r > 0 && k - r >= 20 && g[d]?.has("calories_kcal") != true) di(d).put("calories_kcal", k - r) }
        }
        prova("RESTING_HEART_RATE") { perGiorno(da, ora, RestingHeartRateRecord.BPM_AVG).forEach { (d, v) -> di(d).put("resting_hr_bpm", v) } }
        prova("HEART_RATE") { perGiorno(da, ora, HeartRateRecord.BPM_AVG).forEach { (d, v) -> di(d).put("hr_avg_bpm", v) }; perOra(da, ora, HeartRateRecord.BPM_AVG).forEach { (d, v) -> di(d).put("hr_hours", JSONArray(v.map { if (it > 0) it else JSONObject.NULL })) } }
        prova("SLEEP") { tutti(SleepSessionRecord::class.java, da, ora).groupBy { giorno(it.endTime) }.forEach { (d, l) -> di(d).put("sleep", notte(l.maxBy { Duration.between(it.startTime, it.endTime) })) } }
        g[oggi]?.put("until", ora.atZone(zona).toInstant().toString()); val pesi = JSONArray(); val fatti = JSONArray()
        prova("WEIGHT") { tutti(WeightRecord::class.java, da, ora).groupBy { giorno(it.time) }.forEach { (d, l) -> pesi.put(JSONObject().put("giorno", d.toString()).put("kg", l.minBy { it.time }.weight.inGrams / 1000)) } }
        prova("EXERCISE") { tutti(ExerciseSessionRecord::class.java, da, ora).filter { it.exerciseType != ExerciseSessionType.EXERCISE_SESSION_TYPE_WALKING }.forEach { fatti.put(allenamento(it)) } }
        return JSONObject().put("days", JSONArray(g.values.toList())).put("pesi", pesi).put("attivita", fatti).put("errori", errori).put("fonti", fonti(oggi, ora))
    }
    /** Chi ha scritto i dati delle ultime due settimane, con che dispositivo e che cosa: ogni dato lo porta scritto addosso. */
    private fun fonti(oggi: LocalDate, ora: LocalDateTime): JSONArray {
        val da = oggi.minusDays(14); val m = LinkedHashMap<String, JSONObject>(); val cose = HashMap<String, LinkedHashSet<String>>()
        fun <T : Record> guarda(nome: String, permesso: String, tipo: Class<T>, quando: (T) -> Instant) {
            if (!ok(permesso)) return
            runCatching { attendi<ReadRecordsResponse<T>> { q -> this.m.readRecords(ReadRecordsRequestUsingFilters.Builder(tipo).setTimeRangeFilter(LocalTimeRangeFilter.Builder().setStartTime(da.atStartOfDay()).setEndTime(ora).build()).setAscending(false).setPageSize(600).build(), qui, q) }.records }.getOrDefault(emptyList()).forEach { r ->
                val d = r.metadata.device; val app = r.metadata.dataOrigin.packageName ?: return@forEach; val chiave = "$app|${d.model.orEmpty()}"; val g = giorno(quando(r)).toString()
                val o = m.getOrPut(chiave) { JSONObject().put("app", app).put("nome", nomeApp(c, app)).put("marca", d.manufacturer).put("modello", d.model).put("tipo", when (d.type) { Device.DEVICE_TYPE_WATCH -> "watch"; Device.DEVICE_TYPE_FITNESS_BAND -> "band"; Device.DEVICE_TYPE_RING -> "ring"; Device.DEVICE_TYPE_SCALE -> "scale"; Device.DEVICE_TYPE_PHONE -> "phone"; Device.DEVICE_TYPE_CHEST_STRAP -> "chest"; else -> null }).put("ultimo", g) }
                if (g > o.getString("ultimo")) o.put("ultimo", g); cose.getOrPut(chiave) { LinkedHashSet() }.add(nome)
            }
        }
        guarda("sonno", "SLEEP", SleepSessionRecord::class.java) { it.endTime }; guarda("battito", "HEART_RATE", HeartRateRecord::class.java) { it.endTime }; guarda("passi", "STEPS", StepsRecord::class.java) { it.endTime }; guarda("allenamenti", "EXERCISE", ExerciseSessionRecord::class.java) { it.endTime }; guarda("peso", "WEIGHT", WeightRecord::class.java) { it.time }
        return JSONArray(m.entries.sortedByDescending { cose[it.key]!!.size }.map { it.value.put("cosa", JSONArray(cose[it.key]!!.toList())) })
    }
    private fun notte(s: SleepSessionRecord): JSONObject {
        val fasi = JSONArray(); val min = HashMap<String, Long>()
        for (x in s.stages) { val f = when (x.type) { 5 -> "deep"; 6 -> "rem"; 2, 4 -> "light"; else -> "awake" }; fasi.put(JSONObject().put("stage", f).put("start", x.startTime.toString()).put("end", x.endTime.toString())); min[f] = (min[f] ?: 0) + Duration.between(x.startTime, x.endTime).toMinutes() }
        val dorme = if (min.isEmpty()) Duration.between(s.startTime, s.endTime).toMinutes() else min.filterKeys { it != "awake" }.values.sum()
        return JSONObject().put("start", s.startTime.toString()).put("end", s.endTime.toString()).put("total_minutes", dorme).put("deep_minutes", min["deep"]).put("rem_minutes", min["rem"]).put("light_minutes", min["light"]).put("stages", fasi)
    }
    private fun allenamento(s: ExerciseSessionRecord): JSONObject {
        val i = s.startTime.atZone(zona); val nome = s.title?.toString()?.takeIf { it.isNotBlank() } ?: Testi.t(c, NOMI[s.exerciseType] ?: "Allenamento"); val t = ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL
        val k = if (!ok("ACTIVE_CALORIES_BURNED")) null else runCatching { attendi { r -> m.aggregate(AggregateRecordsRequest.Builder<android.health.connect.datatypes.units.Energy>(LocalTimeRangeFilter.Builder().setStartTime(i.toLocalDateTime()).setEndTime(s.endTime.atZone(zona).toLocalDateTime()).build()).addAggregationType(t).build(), qui, r) }.get(t)?.let { Math.round(it.inCalories / 1000) } }.getOrNull()
        return JSONObject().put("id", s.metadata.id).put("giorno", i.toLocalDate().toString()).put("ora", i.toLocalTime().truncatedTo(java.time.temporal.ChronoUnit.MINUTES).format(ORA)).put("nome", nome).put("minuti", Duration.between(s.startTime, s.endTime).toMinutes()).apply { if (k != null && k > 0) put("kcal", k) }
    }

    companion object {
        private val ORA = java.time.format.DateTimeFormatter.ofPattern("HH:mm")
        val DATI = listOf("STEPS", "ACTIVE_CALORIES_BURNED", "SLEEP", "HEART_RATE", "RESTING_HEART_RATE", "WEIGHT", "EXERCISE", "TOTAL_CALORIES_BURNED", "BASAL_METABOLIC_RATE").map { "android.permission.health.READ_$it" }
        private const val SFONDO = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"; val TUTTI = DATI + SFONDO + "android.permission.health.READ_HEALTH_DATA_HISTORY"
        private val NOMI = mapOf(ExerciseSessionType.EXERCISE_SESSION_TYPE_RUNNING to "Corsa", ExerciseSessionType.EXERCISE_SESSION_TYPE_BIKING to "Bici", ExerciseSessionType.EXERCISE_SESSION_TYPE_STRENGTH_TRAINING to "Forza", ExerciseSessionType.EXERCISE_SESSION_TYPE_WEIGHTLIFTING to "Pesi", ExerciseSessionType.EXERCISE_SESSION_TYPE_CALISTHENICS to "Corpo libero", ExerciseSessionType.EXERCISE_SESSION_TYPE_HIKING to "Escursione", ExerciseSessionType.EXERCISE_SESSION_TYPE_SWIMMING_POOL to "Nuoto", ExerciseSessionType.EXERCISE_SESSION_TYPE_YOGA to "Yoga", ExerciseSessionType.EXERCISE_SESSION_TYPE_SOCCER to "Calcio")
        fun nomeApp(c: Context, app: String): String? = runCatching { c.packageManager.getApplicationLabel(c.packageManager.getApplicationInfo(app, 0)).toString() }.getOrNull()
        fun ha(c: Context, p: String) = c.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED
        fun stato(c: Context): JSONObject = JSONObject().put("c_e", c.getSystemService(HealthConnectManager::class.java) != null).put("dati", DATI.count { ha(c, it) }).put("tutti", DATI.size).put("sfondo", ha(c, SFONDO))
    }
}
