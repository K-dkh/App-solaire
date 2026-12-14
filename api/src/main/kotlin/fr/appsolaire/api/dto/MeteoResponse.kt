package fr.appsolaire.api.dto

import fr.appsolaire.api.service.MeteoStockee
import java.time.Instant
import java.time.LocalDate

data class MeteoJourResponse(
    val date: LocalDate,
    val sunshineKwhM2: Double,
    val cloudCoverPercent: Double?,
    val temperatureMaxC: Double?,
    val temperatureMinC: Double?,
    val manual: Boolean = false

)

/** Météo du jour (premier élément de `days`) et prévisions à 7 jours, avec la date de dernière mise à jour. */
data class MeteoResponse(
    val installationId: Long,
    val updatedAt: Instant,
    /** true si les données viennent de la base parce que le service météo ne répond pas. */
    val stale: Boolean,
    val days: List<MeteoJourResponse>
) {
    companion object {
        fun from(installationId: Long, m: MeteoStockee) = MeteoResponse(
            installationId = installationId,
            updatedAt = m.majLe,
            stale = m.obsolete,
            days = m.jours.map {
                MeteoJourResponse(
                    date = it.jour,
                    sunshineKwhM2 = it.ensoleillementKwhM2,
                    cloudCoverPercent = it.couvertureNuageusePourcent,
                    temperatureMaxC = it.temperatureMaxC,
                    temperatureMinC = it.temperatureMinC,
                    manual = it.manuelle
                )
            }
        )
    }
}