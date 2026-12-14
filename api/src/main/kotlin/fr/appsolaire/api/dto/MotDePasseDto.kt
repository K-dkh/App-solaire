package fr.appsolaire.api.dto

import jakarta.validation.constraints.Email
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size

data class MotDePasseOublieRequest(
    @field:NotBlank(message = "L'e-mail est obligatoire")
    @field:Email(message = "L'e-mail n'est pas valide")
    val email: String?
)

data class ReinitialisationRequest(
    @field:NotBlank(message = "Le jeton est obligatoire")
    val token: String?,

    // même règle que l'inscription
    @field:NotBlank(message = "Le mot de passe est obligatoire")
    @field:Size(min = 8, message = "Le mot de passe doit contenir au moins 8 caractères")
    val nouveauMotDePasse: String?
)

data class MessageResponse(val message: String)