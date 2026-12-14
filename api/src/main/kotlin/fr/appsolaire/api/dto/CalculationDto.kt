package fr.appsolaire.api.dto

import jakarta.validation.constraints.DecimalMax
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Positive
import jakarta.validation.constraints.PositiveOrZero

/**
 * Body of POST /api/v1/calculations (ADR-006): the parameters of an installation kept on the
 * client's device. Nothing is stored and no name or address is sent.
 * Field names follow the contract of the mobile app (front/src/services/api.ts).
 */
data class CalculationRequest(

    @field:NotNull(message = "La latitude est obligatoire")
    @field:DecimalMin(value = "-90", message = "La latitude doit être comprise entre -90 et 90")
    @field:DecimalMax(value = "90", message = "La latitude doit être comprise entre -90 et 90")
    val latitude: Double?,

    @field:NotNull(message = "La longitude est obligatoire")
    @field:DecimalMin(value = "-180", message = "La longitude doit être comprise entre -180 et 180")
    @field:DecimalMax(value = "180", message = "La longitude doit être comprise entre -180 et 180")
    val longitude: Double?,

    /** Accepted for the contract, not used by the calculation (the peak power already reflects it). */
    val panelType: String? = null,
    val panelCount: Int? = null,

    @field:NotNull(message = "La puissance crête est obligatoire")
    @field:Positive(message = "La puissance crête (Wc) doit être strictement positive")
    val peakPowerWc: Double?,

    @field:NotNull(message = "La surface est obligatoire")
    @field:Positive(message = "La surface (m²) doit être strictement positive")
    val surfaceM2: Double?,

    /** Compass azimuth: 0 = north, 90 = east, 180 = south, 270 = west. */
    @field:DecimalMin(value = "0", message = "L'azimut doit être compris entre 0 et 360°")
    @field:DecimalMax(value = "360", message = "L'azimut doit être compris entre 0 et 360°")
    val azimuthDeg: Double? = 180.0,

    @field:NotNull(message = "L'inclinaison est obligatoire")
    @field:DecimalMin(value = "0", message = "L'inclinaison doit être comprise entre 0 et 90°")
    @field:DecimalMax(value = "90", message = "L'inclinaison doit être comprise entre 0 et 90°")
    val tiltDeg: Double?,

    @field:PositiveOrZero(message = "Le coût (€) ne peut pas être négatif")
    val costEur: Double? = null,

    @field:PositiveOrZero(message = "Les aides ne peuvent pas être négatives")
    val subsidiesEur: Double? = null,

    @field:Positive(message = "Le prix du kWh (€/kWh) doit être strictement positif")
    val electricityPriceEurPerKwh: Double? = null,

    /** Household size used to simulate the consumption (1 to 10, 2 by default). */
    @field:Min(value = 1, message = "Le nombre de personnes doit être compris entre 1 et 10")
    @field:Max(value = 10, message = "Le nombre de personnes doit être compris entre 1 et 10")
    val householdSize: Int? = null
)

/** Production and savings of one month (1 = January), so the app can sum any period (FCT-23). */
data class CalculationMonth(
    val month: Int,
    val productionKwh: Double,
    val savingsEur: Double?
)

/**
 * Answer of POST /api/v1/calculations. A value is null when it cannot be computed
 * (see [missing]: "production" when PVGIS is unreachable, "finances" when a price or a cost is missing).
 */
data class CalculationResponse(
    val yieldPct: Double,
    val annualProductionKwh: Double?,
    val annualSavingsEur: Double?,
    val selfConsumptionRatePercent: Double?,
    val netCostEur: Double?,
    /** Payback time in years, rounded to the month (e.g. 10.25 = 10 years and 3 months). */
    val paybackYears: Double?,
    val paybackLabel: String?,
    val monthly: List<CalculationMonth>,
    val missing: List<String>
)
