package fr.appsolaire.api.dto

import java.time.LocalDate

data class HistoriqueJourResponse(
    val date: String,
    val sunshineKwhM2: Double,
    val productionKwh: Double
)

data class HistoriqueMoisResponse(
    /** Format AAAA-MM. */
    val month: String,
    val productionKwh: Double
)

/** FCT-32 : historique de production simulé (météo passée + modèle de calcul de l'installation). */
data class HistoriqueResponse(
    val installationId: Long,
    val from: LocalDate,
    val to: LocalDate,
    val totalProductionKwh: Double,
    val monthly: List<HistoriqueMoisResponse>,
    val daily: List<HistoriqueJourResponse>
)