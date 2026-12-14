package fr.appsolaire.api.dto

import jakarta.validation.constraints.NotNull
import jakarta.validation.constraints.Pattern

data class ChangerRoleRequest(

    @field:NotNull(message = "Le rôle est obligatoire")
    @field:Pattern(
        regexp = "CLIENT|CONSEILLER|ADMINISTRATEUR",
        message = "Rôle inconnu (CLIENT, CONSEILLER ou ADMINISTRATEUR)"
    )
    val role: String?
)