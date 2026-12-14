package fr.appsolaire.api.service

import fr.appsolaire.api.entity.Installation
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.web.client.RestClientException
import org.springframework.web.client.RestTemplate
import org.springframework.web.server.ResponseStatusException
import java.time.Duration
import java.time.Instant
import java.util.concurrent.ConcurrentHashMap

data class ProductionMois(val mois: Int, val productionKwh: Double)

data class ProductionPvgis(
    val mensuelle: List<ProductionMois>,
    val annuelleKwh: Double
)

@Service
class PvgisService {

    private data class EntreeCache(val horodatage: Instant, val valeur: ProductionPvgis)

    private val restTemplate = RestTemplate()
    private val cache = ConcurrentHashMap<String, EntreeCache>()
    // Les moyennes PVGIS sont climatiques : elles changent très peu, on garde 24 h.
    private val dureeCache = Duration.ofHours(24)

    /** PVGIS : aspect 0 = sud, 90 = ouest, -90 = est, 180 = nord. */
    private fun aspect(orientation: String): Int = when (orientation) {
        "S" -> 0
        "SE" -> -45
        "E" -> -90
        "NE" -> -135
        "N" -> 180
        "NW" -> 135
        "W" -> 90
        "SW" -> 45
        else -> 0
    }

    fun production(installation: Installation): ProductionPvgis {
        val puissanceKw = installation.puissanceCreteWc / 1000.0
        val angle = installation.inclinaisonDeg
        val aspect = aspect(installation.orientation)
        val cle = "${installation.latitude},${installation.longitude},$puissanceKw,$angle,$aspect"

        val existant = cache[cle]
        if (existant != null && Duration.between(existant.horodatage, Instant.now()) < dureeCache) {
            return existant.valeur
        }
        val valeur = appelerPvgis(installation.latitude, installation.longitude, puissanceKw, angle, aspect)
        cache[cle] = EntreeCache(Instant.now(), valeur)
        return valeur
    }

    private fun appelerPvgis(
        lat: Double, lon: Double, puissanceKw: Double, angle: Int, aspect: Int
    ): ProductionPvgis {
        val url = "https://re.jrc.ec.europa.eu/api/v5_2/PVcalc" +
                "?lat=$lat&lon=$lon&peakpower=$puissanceKw&loss=14" +
                "&angle=$angle&aspect=$aspect&outputformat=json"
        try {
            val reponse = restTemplate.getForObject(url, Map::class.java)
                ?: throw IllegalStateException("Réponse PVGIS vide")
            val outputs = reponse["outputs"] as Map<*, *>
            val monthly = (outputs["monthly"] as Map<*, *>)["fixed"] as List<*>
            val totals = (outputs["totals"] as Map<*, *>)["fixed"] as Map<*, *>

            val mensuelle = monthly.map {
                val m = it as Map<*, *>
                ProductionMois((m["month"] as Number).toInt(), (m["E_m"] as Number).toDouble())
            }
            return ProductionPvgis(mensuelle, (totals["E_y"] as Number).toDouble())
        } catch (e: RestClientException) {
            throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "Service PVGIS indisponible")
        }
    }
}