package fr.appsolaire.api.service

import fr.appsolaire.api.dto.CalculationMonth
import fr.appsolaire.api.dto.CalculationRequest
import fr.appsolaire.api.dto.CalculationResponse
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Service
import kotlin.math.roundToInt

/**
 * Stateless calculation for an installation kept on the client's device (ADR-006):
 * panel yield (FCT-30), yearly production from PVGIS (FCT-31), savings (FCT-23) and payback (FCT-24).
 */
@Service
class CalculationService(private val pvgisService: PvgisService) {

    private val log = LoggerFactory.getLogger(javaClass)

    fun calculate(request: CalculationRequest): CalculationResponse {
        val peakPowerWc = request.peakPowerWc!!
        val missing = mutableListOf<String>()

        val monthlyProduction: List<Double>? = try {
            pvgisService.production(
                request.latitude!!,
                request.longitude!!,
                peakPowerWc,
                request.tiltDeg!!.roundToInt(),
                pvgisAspect(request.azimuthDeg ?: 180.0)
            ).mensuelle.sortedBy { it.mois }.map { it.productionKwh }
        } catch (e: Exception) {
            log.warn("Calculation: PVGIS unavailable: {}", e.message)
            null
        }
        if (monthlyProduction == null) missing += "production"

        val price = request.electricityPriceEurPerKwh
        val cost = request.costEur
        if (price == null || cost == null) missing += "finances"

        val savings = if (monthlyProduction != null && price != null) {
            val consumption = ConsommationService.profilSimule(request.householdSize ?: DEFAULT_HOUSEHOLD_SIZE)
            CalculEconomies.calculer(monthlyProduction, consumption, price)
        } else null

        val netCost = cost?.let { (it - (request.subsidiesEur ?: 0.0)).coerceAtLeast(0.0) }
        val payback = if (savings != null && netCost != null) {
            CalculRentabilite.delai(netCost, savings.economiesEur)
        } else null

        return CalculationResponse(
            yieldPct = round2(CalculSolaire.rendementPanneauPourcent(peakPowerWc, request.surfaceM2!!)),
            annualProductionKwh = monthlyProduction?.let { round2(it.sum()) },
            annualSavingsEur = savings?.economiesEur,
            selfConsumptionRatePercent = savings?.tauxAutoconsommationPourcent,
            netCostEur = netCost,
            paybackYears = payback?.takeIf { it.calculable }?.let { round2(it.annees!! + it.mois!! / 12.0) },
            paybackLabel = payback?.libelle,
            monthly = monthlyProduction?.mapIndexed { i, kwh ->
                CalculationMonth(i + 1, round2(kwh), savings?.mois?.get(i)?.economiesEur)
            } ?: emptyList(),
            missing = missing
        )
    }

    companion object {
        const val DEFAULT_HOUSEHOLD_SIZE = 2

        /** Compass azimuth (180 = south) to the PVGIS aspect (0 = south, -90 = east, 90 = west). */
        fun pvgisAspect(azimuthDeg: Double): Int {
            val aspect = ((azimuthDeg - 180.0) % 360.0 + 360.0) % 360.0
            return (if (aspect > 180.0) aspect - 360.0 else aspect).roundToInt()
        }

        private fun round2(x: Double) = Math.round(x * 100) / 100.0
    }
}
