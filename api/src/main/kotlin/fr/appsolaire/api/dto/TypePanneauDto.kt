package fr.appsolaire.api.dto

import fr.appsolaire.api.entity.TypePanneau
import jakarta.validation.constraints.DecimalMax
import jakarta.validation.constraints.DecimalMin
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Pattern
import jakarta.validation.constraints.Size

data class TypePanneauRequest(
    @field:NotBlank(message = "Le code est obligatoire")
    @field:Size(max = 50, message = "Le code ne doit pas dépasser 50 caractères")
    @field:Pattern(regexp = "^[A-Za-z0-9_-]+$", message = "Le code ne peut contenir que des lettres, chiffres, - et _")
    val code: String?,

    @field:NotBlank(message = "Le libellé est obligatoire")
    @field:Size(max = 100, message = "Le libellé ne doit pas dépasser 100 caractères")
    val label: String?,

    @field:Size(max = 500, message = "La description ne doit pas dépasser 500 caractères")
    val description: String? = null,

    @field:DecimalMin(value = "0.0", inclusive = false, message = "Le rendement doit être positif")
    @field:DecimalMax(value = "100.0", message = "Le rendement ne peut pas dépasser 100 %")
    val typicalEfficiencyPercent: Double? = null
)

data class TypePanneauResponse(
    val id: Long,
    val code: String,
    val label: String,
    val description: String?,
    val typicalEfficiencyPercent: Double?
) {
    companion object {
        fun from(t: TypePanneau) = TypePanneauResponse(
            id = t.id!!,
            code = t.code,
            label = t.libelle,
            description = t.description,
            typicalEfficiencyPercent = t.rendementTypiquePourcent
        )
    }
}