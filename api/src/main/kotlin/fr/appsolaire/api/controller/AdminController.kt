package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.ChangerRoleRequest
import fr.appsolaire.api.repository.UtilisateurRepository
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException

/** Routes réservées au rôle ADMINISTRATEUR (voir SecurityConfig). */
@RestController
@RequestMapping("/api/v1/admin")
class AdminController(private val utilisateurRepository: UtilisateurRepository) {

    @PutMapping("/utilisateurs/{id}/role")
    fun changerRole(
        @AuthenticationPrincipal adminId: Long,
        @PathVariable id: Long,
        @Valid @RequestBody request: ChangerRoleRequest
    ): Map<String, Any?> {
        if (id == adminId) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Vous ne pouvez pas modifier votre propre rôle")
        }
        val utilisateur = utilisateurRepository.findById(id).orElse(null)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Utilisateur introuvable")
        utilisateur.role = request.role!!
        utilisateurRepository.save(utilisateur)
        return mapOf("id" to utilisateur.id, "email" to utilisateur.email, "role" to utilisateur.role)
    }
}