package fr.appsolaire.api.dto

import jakarta.validation.constraints.NotBlank

data class SuppressionCompteRequest(

    @field:NotBlank(message = "Le mot de passe est obligatoire pour confirmer la suppression")
    val motDePasse: String?
)