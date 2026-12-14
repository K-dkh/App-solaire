package fr.appsolaire.api.dto

import jakarta.validation.constraints.DecimalMax
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.NotNull

/** FCT-23 : valeurs saisies à la main pour un jour (l'ensoleillement est obligatoire, le reste optionnel). */
data class MeteoManuelleRequest(
    @field:NotNull(message = "L'ensoleillement est obligatoire")
    @field:DecimalMin(value = "0.0", message = "L'ensoleillement ne peut pas être négatif")
    @field:DecimalMax(value = "12.0", message = "L'ensoleillement ne peut pas dépasser 12 kWh/m²")
    val sunshineKwhM2: Double?,

    @field:DecimalMin(value = "0.0", message = "La couverture nuageuse doit être comprise entre 0 et 100")
    @field:DecimalMax(value = "100.0", message = "La couverture nuageuse doit être comprise entre 0 et 100")
    val cloudCoverPercent: Double? = null,

    @field:DecimalMin(value = "-60.0", message = "Température invalide")
    @field:DecimalMax(value = "60.0", message = "Température invalide")
    val temperatureMaxC: Double? = null,

    @field:DecimalMin(value = "-60.0", message = "Température invalide")
    @field:DecimalMax(value = "60.0", message = "Température invalide")
    val temperatureMinC: Double? = null
)