package fr.appsolaire.api.service

import fr.appsolaire.api.entity.JetonReinitialisation
import fr.appsolaire.api.repository.JetonReinitialisationRepository
import fr.appsolaire.api.repository.UtilisateurRepository
import org.springframework.beans.factory.annotation.Value
import org.springframework.http.HttpStatus
import org.springframework.security.crypto.password.PasswordEncoder
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Duration
import java.time.Instant
import java.util.Base64

@Service
class ReinitialisationService(
    private val utilisateurRepository: UtilisateurRepository,
    private val jetonRepository: JetonReinitialisationRepository,
    private val passwordEncoder: PasswordEncoder,
    private val emailSender: EmailSender,
    @Value("\${app.reset.link-base:http://localhost:8081/reinitialiser-mot-de-passe}")
    private val lienBase: String
) {

    private val random = SecureRandom()

    /**
     * Crée un jeton à usage unique (30 min) et l'envoie par e-mail.
     * Ne dit rien sur l'existence du compte : l'appelant répond toujours la même chose.
     */
    @Transactional
    fun demander(emailBrut: String) {
        jetonRepository.deleteByExpireLeBefore(Instant.now())
        val utilisateur = utilisateurRepository.findByEmail(emailBrut.trim().lowercase()) ?: return

        jetonRepository.deleteByUtilisateurId(utilisateur.id!!) // un seul lien valable à la fois
        jetonRepository.flush()

        val token = genererToken()
        jetonRepository.save(
            JetonReinitialisation(
                utilisateurId = utilisateur.id!!,
                tokenHash = empreinte(token),
                expireLe = Instant.now().plus(VALIDITE)
            )
        )
        emailSender.envoyer(
            destinataire = utilisateur.email,
            sujet = "Réinitialisation de votre mot de passe",
            corps = "Bonjour,\n\nVous avez demandé à réinitialiser votre mot de passe. " +
                    "Ce lien est valable 30 minutes et ne peut servir qu'une fois :\n\n" +
                    "$lienBase?token=$token\n\n" +
                    "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message."
        )
    }

    /** Change le mot de passe si le jeton est valide, puis le détruit (usage unique). */
    @Transactional
    fun reinitialiser(token: String, nouveauMotDePasse: String) {
        val jeton = jetonRepository.findByTokenHash(empreinte(token.trim()))
        if (jeton == null || jeton.expireLe.isBefore(Instant.now())) {
            throw lienInvalide()
        }
        val utilisateur = utilisateurRepository.findById(jeton.utilisateurId).orElse(null)
            ?: throw lienInvalide()

        utilisateur.motDePasse = passwordEncoder.encode(nouveauMotDePasse)!!
        utilisateurRepository.save(utilisateur)
        jetonRepository.deleteByUtilisateurId(utilisateur.id!!)
    }

    private fun lienInvalide() =
        ResponseStatusException(HttpStatus.BAD_REQUEST, "Lien invalide ou expiré")

    private fun genererToken(): String {
        val octets = ByteArray(32)
        random.nextBytes(octets)
        return Base64.getUrlEncoder().withoutPadding().encodeToString(octets)
    }

    private fun empreinte(token: String): String =
        MessageDigest.getInstance("SHA-256")
            .digest(token.toByteArray())
            .joinToString("") { "%02x".format(it) }

    companion object {
        private val VALIDITE: Duration = Duration.ofMinutes(30)
    }
}