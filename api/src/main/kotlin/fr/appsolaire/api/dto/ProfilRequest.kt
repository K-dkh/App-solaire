package fr.appsolaire.api.dto

import jakarta.validation.constraints.Email
import jakarta.validation.constraints.NotBlank
import jakarta.validation.constraints.Size

data class ProfilRequest(

    @field:NotBlank(message = "Le nom est obligatoire")
    @field:Size(max = 100, message = "Le nom ne doit pas dépasser 100 caractères")
    val nom: String?,

    @field:NotBlank(message = "L'e-mail est obligatoire")
    @field:Email(message = "L'e-mail n'est pas valide")
    val email: String?
)