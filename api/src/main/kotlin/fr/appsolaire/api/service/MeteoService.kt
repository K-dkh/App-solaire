package fr.appsolaire.api.service

import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.http.client.SimpleClientHttpRequestFactory
import org.springframework.stereotype.Service
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.RestClientException
import org.springframework.web.client.RestTemplate
import org.springframework.web.server.ResponseStatusException
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.util.concurrent.ConcurrentHashMap

data class IrradiationJour(val date: String, val kwhParM2: Double)

data class PrevisionJour(
    val jour: LocalDate,
    val ensoleillementKwhM2: Double,
    val couvertureNuageusePourcent: Double?,
    val temperatureMaxC: Double?,
    val temperatureMinC: Double?
)

@Service
class MeteoService(
    @Value("\${app.meteo.url:https://api.open-meteo.com/v1/forecast}")
    private val urlOpenMeteo: String,
    @Value("\${app.meteo.archive-url:https://archive-api.open-meteo.com/v1/archive}")
    private val urlArchive: String
) {

    private data class EntreeCache(val horodatage: Instant, val valeurs: List<IrradiationJour>)

    private val restTemplate = RestTemplate(
        SimpleClientHttpRequestFactory().apply {
            setConnectTimeout(Duration.ofSeconds(5))
            setReadTimeout(Duration.ofSeconds(5))
        }
    )
    private val cache = ConcurrentHashMap<String, EntreeCache>()
    private val dureeCache = Duration.ofHours(3)

    /** Irradiation des 7 prochains jours (kWh/m²/jour), mise en cache 3 h par position (utilisé par /rendement). */
    fun irradiationPrevisions(latitude: Double, longitude: Double): List<IrradiationJour> {
        val cle = "$latitude,$longitude"
        val existant = cache[cle]
        if (existant != null && Duration.between(existant.horodatage, Instant.now()) < dureeCache) {
            return existant.valeurs
        }
        val valeurs = appelerOpenMeteo(latitude, longitude)
        cache[cle] = EntreeCache(Instant.now(), valeurs)
        return valeurs
    }

    private fun appelerOpenMeteo(latitude: Double, longitude: Double): List<IrradiationJour> {
        val url = "$urlOpenMeteo?latitude=$latitude&longitude=$longitude" +
                "&daily=shortwave_radiation_sum&timezone=auto&forecast_days=7"
        try {
            val reponse = restTemplate.getForObject(url, Map::class.java)
                ?: throw IllegalStateException("Réponse Open-Meteo vide")
            val daily = reponse["daily"] as Map<*, *>
            val dates = daily["time"] as List<*>
            val mj = daily["shortwave_radiation_sum"] as List<*>

            // Open-Meteo donne des MJ/m² ; 1 kWh = 3,6 MJ
            return dates.indices.map { i ->
                IrradiationJour(dates[i].toString(), (mj[i] as Number).toDouble() / 3.6)
            }
        } catch (e: RestClientException) {
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "Service météo indisponible")
        }
    }

    /**
     * FCT-20 : ensoleillement, couverture nuageuse et températures des 7 prochains jours.
     * Les erreurs réseau (dont le dépassement de délai) remontent à l'appelant, qui sert les dernières données.
     */
    fun previsionsCompletes(latitude: Double, longitude: Double): List<PrevisionJour> =
        try {
            appelerComplet(latitude, longitude, "$VARIABLES,cloud_cover_mean")
        } catch (e: HttpClientErrorException) {
            // variable de couverture nuageuse refusée par l'API : on réessaie sans elle
            appelerComplet(latitude, longitude, VARIABLES)
        }

    private fun appelerComplet(latitude: Double, longitude: Double, variables: String): List<PrevisionJour> {
        val url = "$urlOpenMeteo?latitude=$latitude&longitude=$longitude" +
                "&daily=$variables&timezone=auto&forecast_days=7"
        val reponse = restTemplate.getForObject(url, Map::class.java)
            ?: throw IllegalStateException("Réponse Open-Meteo vide")
        val daily = reponse["daily"] as Map<*, *>
        val dates = daily["time"] as List<*>
        val rayonnement = daily["shortwave_radiation_sum"] as List<*>
        val tMax = daily["temperature_2m_max"] as? List<*>
        val tMin = daily["temperature_2m_min"] as? List<*>
        val nuages = daily["cloud_cover_mean"] as? List<*>

        return dates.indices.mapNotNull { i ->
            val mj = (rayonnement[i] as? Number)?.toDouble() ?: return@mapNotNull null
            PrevisionJour(
                jour = LocalDate.parse(dates[i].toString()),
                ensoleillementKwhM2 = mj / 3.6, // MJ/m² -> kWh/m²
                couvertureNuageusePourcent = (nuages?.getOrNull(i) as? Number)?.toDouble(),
                temperatureMaxC = (tMax?.getOrNull(i) as? Number)?.toDouble(),
                temperatureMinC = (tMin?.getOrNull(i) as? Number)?.toDouble()
            )
        }
    }

    private val cacheHistorique = ConcurrentHashMap<String, Pair<Instant, List<IrradiationJour>>>()

    /**
     * FCT-32 : irradiation quotidienne passée (kWh/m²/jour) entre deux dates incluses.
     * Les archives ne changent pas : mise en cache 24 h, ce qui rend le calcul reproductible.
     */
    fun irradiationHistorique(latitude: Double, longitude: Double, debut: LocalDate, fin: LocalDate): List<IrradiationJour> {
        val cle = "$latitude,$longitude,$debut,$fin"
        val existant = cacheHistorique[cle]
        if (existant != null && Duration.between(existant.first, Instant.now()) < Duration.ofHours(24)) {
            return existant.second
        }
        val url = "$urlArchive?latitude=$latitude&longitude=$longitude" +
                "&start_date=$debut&end_date=$fin&daily=shortwave_radiation_sum&timezone=auto"
        try {
            val reponse = restTemplate.getForObject(url, Map::class.java)
                ?: throw IllegalStateException("Réponse Open-Meteo vide")
            val daily = reponse["daily"] as Map<*, *>
            val dates = daily["time"] as List<*>
            val mj = daily["shortwave_radiation_sum"] as List<*>
            // Les derniers jours peuvent être null dans l'archive : on les ignore
            val valeurs = dates.indices.mapNotNull { i ->
                val v = (mj[i] as? Number)?.toDouble() ?: return@mapNotNull null
                IrradiationJour(dates[i].toString(), v / 3.6) // MJ/m² -> kWh/m²
            }
            cacheHistorique[cle] = Pair(Instant.now(), valeurs)
            return valeurs
        } catch (e: RestClientException) {
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "Service météo indisponible")
        }
    }

    companion object {
        private const val VARIABLES = "shortwave_radiation_sum,temperature_2m_max,temperature_2m_min"
    }
}