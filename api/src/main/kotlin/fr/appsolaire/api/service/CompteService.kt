package fr.appsolaire.api.service

import fr.appsolaire.api.dto.ProfilRequest
import fr.appsolaire.api.entity.Utilisateur
import fr.appsolaire.api.repository.ConsommationMensuelleRepository
import fr.appsolaire.api.repository.InstallationRepository
import fr.appsolaire.api.repository.MeteoJourRepository
import fr.appsolaire.api.repository.UtilisateurRepository
import org.springframework.http.HttpStatus
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException

@Service
class CompteService(
    private val utilisateurRepository: UtilisateurRepository,
    private val installationRepository: InstallationRepository,
    private val consommationRepository: ConsommationMensuelleRepository,
    private val meteoRepository: MeteoJourRepository,
    private val passwordEncoder: PasswordEncoder
) {

    /** FCT-05 : suppression définitive du compte, de ses installations et de leurs données. */
    @Transactional
    fun supprimer(utilisateurId: Long, motDePasse: String) {
        val utilisateur = utilisateurRepository.findById(utilisateurId).orElse(null)
            ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentification requise")

        if (!passwordEncoder.matches(motDePasse, utilisateur.motDePasse)) {
            throw ResponseStatusException(HttpStatus.FORBIDDEN, "Mot de passe incorrect")
        }

        val installations = installationRepository.findByUtilisateurId(utilisateurId)
        installations.forEach {
            consommationRepository.deleteByInstallationId(it.id!!)
            meteoRepository.deleteByInstallationId(it.id!!)
        }
        installationRepository.deleteAll(installations)
        utilisateurRepository.delete(utilisateur)
    }

    fun lireProfil(utilisateurId: Long): Utilisateur =
        utilisateurRepository.findById(utilisateurId).orElse(null)
            ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentification requise")

    /** FCT-04 : modification du nom et de l'e-mail. Le nouvel e-mail doit rester unique. */
    @Transactional
    fun mettreAJourProfil(utilisateurId: Long, request: ProfilRequest): Utilisateur {
        val utilisateur = lireProfil(utilisateurId)
        val email = request.email!!.trim().lowercase()
        if (email != utilisateur.email && utilisateurRepository.existsByEmail(email)) {
            throw EmailDejaUtiliseException()
        }
        utilisateur.nom = request.nom!!.trim()
        utilisateur.email = email
        return utilisateurRepository.save(utilisateur)
    }
}