package fr.appsolaire.api.dto

import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Size

data class ConsommationRequest(

    @field:NotNull(message = "Les 12 valeurs mensuelles sont obligatoires")
    @field:Size(min = 12, max = 12, message = "Il faut exactement 12 valeurs (janvier à décembre)")
    val monthlyKwh: List<Double>?
)