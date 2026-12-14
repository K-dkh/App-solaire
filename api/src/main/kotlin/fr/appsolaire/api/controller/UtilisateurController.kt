package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.ProfilRequest
import fr.appsolaire.api.dto.SuppressionCompteRequest
import fr.appsolaire.api.dto.UtilisateurResponse
import fr.appsolaire.api.service.CompteService
import jakarta.validation.Valid
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/api/v1/utilisateurs")
class UtilisateurController(private val compteService: CompteService) {

    /** FCT-04 : consulter mon profil. */
    @GetMapping("/me")
    fun monProfil(@AuthenticationPrincipal userId: Long): UtilisateurResponse =
        UtilisateurResponse.from(compteService.lireProfil(userId))

    /** FCT-04 : modifier mon nom et mon e-mail (unique). */
    @PutMapping("/me")
    fun modifierMonProfil(
        @AuthenticationPrincipal userId: Long,
        @Valid @RequestBody request: ProfilRequest
    ): UtilisateurResponse =
        UtilisateurResponse.from(compteService.mettreAJourProfil(userId, request))

    /** FCT-05 : suppression définitive du compte, après confirmation par le mot de passe. */
    @DeleteMapping("/me")
    fun supprimerMonCompte(
        @AuthenticationPrincipal userId: Long,
        @Valid @RequestBody request: SuppressionCompteRequest
    ): ResponseEntity<Void> {
        compteService.supprimer(userId, request.motDePasse!!)
        return ResponseEntity.noContent().build()
    }
}