package fr.appsolaire.api.dto

import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Positive
import jakarta.validation.constraints.PositiveOrZero

data class FinancesRequest(

    @field:NotNull(message = "Le coût TTC est obligatoire")
    @field:Positive(message = "Le coût TTC (€) doit être strictement positif")
    val totalCostEur: Double?,

    @field:NotNull(message = "Le prix du kWh est obligatoire")
    @field:Positive(message = "Le prix du kWh (€/kWh) doit être strictement positif")
    val kwhPriceEur: Double?,

    @field:PositiveOrZero(message = "Les aides ne peuvent pas être négatives")
    val subsidiesEur: Double? = null
)