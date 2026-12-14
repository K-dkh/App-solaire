package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.MessageResponse
import fr.appsolaire.api.dto.MotDePasseOublieRequest
import fr.appsolaire.api.dto.ReinitialisationRequest
import fr.appsolaire.api.service.ReinitialisationService
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController

/** FCT-03 : mot de passe oublié (routes publiques). */
@RestController
@RequestMapping("/api/v1/auth")
class MotDePasseController(
    private val reinitialisationService: ReinitialisationService
) {

    /** Même réponse que le compte existe ou non (pas de fuite d'information). */
    @PostMapping("/mot-de-passe-oublie")
    @ResponseStatus(HttpStatus.ACCEPTED)
    fun demander(@Valid @RequestBody request: MotDePasseOublieRequest): MessageResponse {
        reinitialisationService.demander(request.email!!)
        return MessageResponse("Si un compte existe pour cet e-mail, un lien de réinitialisation vient d'être envoyé.")
    }

    @PostMapping("/reinitialiser-mot-de-passe")
    fun reinitialiser(@Valid @RequestBody request: ReinitialisationRequest): MessageResponse {
        reinitialisationService.reinitialiser(request.token!!, request.nouveauMotDePasse!!)
        return MessageResponse("Mot de passe modifié. Vous pouvez vous connecter.")
    }
}