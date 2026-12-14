package fr.appsolaire.api.dto

import fr.appsolaire.api.service.DelaiRentabilite

/** FCT-44 : synthèse de l'écran d'accueil. Un bloc vaut null s'il n'a pas pu être calculé (voir `missing`). */
data class TableauDeBordResponse(
    val installationId: Long,
    val name: String,
    /** Rendement du panneau en % (puissance crête / surface). */
    val panelEfficiencyPercent: Double,
    /** Météo du jour (null si le service météo est indisponible et qu'aucune donnée n'est stockée). */
    val today: MeteoJourResponse?,
    val weatherStale: Boolean?,
    /** Production annuelle estimée par PVGIS. */
    val annualProductionKwh: Double?,
    val annualSavingsEur: Double?,
    val selfConsumptionRatePercent: Double?,
    val netCostEur: Double?,
    val payback: DelaiRentabilite?,
    /** Production and savings of each month, so the app can show the savings of a period (FCT-23). */
    val monthly: List<CalculationMonth>,
    /** Ce qui manque pour compléter le tableau de bord : "weather", "production", "finances". */
    val missing: List<String>
)