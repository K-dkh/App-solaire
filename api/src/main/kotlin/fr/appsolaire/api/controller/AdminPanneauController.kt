package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.TypePanneauRequest
import fr.appsolaire.api.dto.TypePanneauResponse
import fr.appsolaire.api.entity.TypePanneau
import fr.appsolaire.api.repository.TypePanneauRepository
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException

/** FCT-51 : gestion du catalogue des panneaux (réservé à l'administrateur par SecurityConfig). */
@RestController
@RequestMapping("/api/v1/admin/panneaux")
class AdminPanneauController(
private val repository: TypePanneauRepository
) {

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    fun creer(@Valid @RequestBody request: TypePanneauRequest): TypePanneauResponse {
        val code = request.code!!.trim().lowercase()
        if (repository.existsByCode(code)) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Ce code de panneau existe déjà")
        }
        val type = repository.save(
            TypePanneau(
                code = code,
                libelle = request.label!!.trim(),
                description = request.description?.trim()?.ifBlank { null },
                rendementTypiquePourcent = request.typicalEfficiencyPercent
            )
        )
        return TypePanneauResponse.from(type)
    }

    @PutMapping("/{id}")
    fun modifier(
        @PathVariable id: Long,
        @Valid @RequestBody request: TypePanneauRequest
    ): TypePanneauResponse {
        val type = repository.findById(id).orElse(null)
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Type de panneau introuvable")
        val code = request.code!!.trim().lowercase()
        val autre = repository.findByCode(code)
        if (autre != null && autre.id != id) {
            throw ResponseStatusException(HttpStatus.CONFLICT, "Ce code de panneau existe déjà")
        }
        type.code = code
        type.libelle = request.label!!.trim()
        type.description = request.description?.trim()?.ifBlank { null }
        type.rendementTypiquePourcent = request.typicalEfficiencyPercent
        return TypePanneauResponse.from(repository.save(type))
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun supprimer(@PathVariable id: Long) {
        if (!repository.existsById(id)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Type de panneau introuvable")
        }
        repository.deleteById(id)
    }
}
