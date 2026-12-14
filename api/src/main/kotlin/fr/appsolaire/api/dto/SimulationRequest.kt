package fr.appsolaire.api.dto

import jakarta.validation.constraints.DecimalMax
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.Max
import jakarta.validation.constraints.Min
import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Positive
import jakarta.validation.constraints.PositiveOrZero

/** Installation fictive d'un prospect (FCT-50). Rien de ce qui est envoyé ici n'est enregistré. */
data class SimulationRequest(

    @field:NotNull(message = "La latitude est obligatoire")
    @field:DecimalMin(value = "-90", message = "La latitude doit être comprise entre -90 et 90")
    @field:DecimalMax(value = "90", message = "La latitude doit être comprise entre -90 et 90")
    val latitude: Double?,

    @field:NotNull(message = "La longitude est obligatoire")
    @field:DecimalMin(value = "-180", message = "La longitude doit être comprise entre -180 et 180")
    @field:DecimalMax(value = "180", message = "La longitude doit être comprise entre -180 et 180")
    val longitude: Double?,

    @field:NotNull(message = "Le type de panneau est obligatoire")
    @field:Pattern(
        regexp = "monocrystalline|polycrystalline|thin-film",
        message = "Type de panneau inconnu (monocrystalline, polycrystalline ou thin-film)"
    )
    val panelType: String?,

    @field:NotNull(message = "La puissance crête est obligatoire")
    @field:Positive(message = "La puissance crête (Wc) doit être strictement positive")
    val peakPowerWc: Double?,

    @field:NotNull(message = "La surface est obligatoire")
    @field:Positive(message = "La surface (m²) doit être strictement positive")
    val surfaceM2: Double?,

    @field:NotNull(message = "L'orientation est obligatoire")
    @field:Pattern(
        regexp = "N|NE|E|SE|S|SW|W|NW",
        message = "Orientation inconnue (N, NE, E, SE, S, SW, W ou NW)"
    )
    val orientation: String?,

    @field:NotNull(message = "L'inclinaison est obligatoire")
    @field:Min(value = 0, message = "L'inclinaison doit être comprise entre 0 et 90°")
    @field:Max(value = 90, message = "L'inclinaison doit être comprise entre 0 et 90°")
    val tiltDeg: Int?,

    @field:NotNull(message = "Le coût TTC est obligatoire")
    @field:Positive(message = "Le coût TTC (€) doit être strictement positif")
    val totalCostEur: Double?,

    @field:PositiveOrZero(message = "Les aides ne peuvent pas être négatives")
    val subsidiesEur: Double? = null,

    @field:NotNull(message = "Le prix du kWh est obligatoire")
    @field:Positive(message = "Le prix du kWh (€/kWh) doit être strictement positif")
    val kwhPriceEur: Double?,

    @field:Min(value = 1, message = "Le nombre de personnes doit être compris entre 1 et 10")
    @field:Max(value = 10, message = "Le nombre de personnes doit être compris entre 1 et 10")
    val personnes: Int = 2
)