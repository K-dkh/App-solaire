package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.TypePanneauResponse
import fr.appsolaire.api.repository.TypePanneauRepository
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

/** FCT-11 : liste des types de panneaux, pour le choix à la création d'une installation. */
@RestController
@RequestMapping("/api/v1/panneaux")
class PanneauController(
    private val repository: TypePanneauRepository
) {

    @GetMapping
    fun lister(): List<TypePanneauResponse> =
        repository.findAllByOrderByLibelle().map(TypePanneauResponse::from)
}