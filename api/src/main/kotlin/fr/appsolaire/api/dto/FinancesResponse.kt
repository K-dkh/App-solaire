package fr.appsolaire.api.dto

import fr.appsolaire.api.entity.Installation

data class FinancesResponse(
    val installationId: Long?,
    val totalCostEur: Double?,
    val subsidiesEur: Double?,
    val kwhPriceEur: Double?,
    val netCostEur: Double?
) {
    companion object {
        fun from(i: Installation) = FinancesResponse(
            installationId = i.id,
            totalCostEur = i.coutTtcEur,
            subsidiesEur = i.aidesEur,
            kwhPriceEur = i.prixKwhEur,
            netCostEur = i.coutTtcEur?.let { it - (i.aidesEur ?: 0.0) }
        )
    }
}