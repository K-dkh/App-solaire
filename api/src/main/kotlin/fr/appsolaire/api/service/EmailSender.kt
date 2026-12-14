package fr.appsolaire.api.service

import org.slf4j.LoggerFactory
import org.springframework.stereotype.Component

/** Envoi d'e-mails. Pour de vrais envois, écrire une autre implémentation (SMTP) à la place de la console. */
interface EmailSender {
    fun envoyer(destinataire: String, sujet: String, corps: String)
}

/** Version de développement : le « mail » s'affiche dans la console. À ne pas garder en production. */
@Component
class ConsoleEmailSender : EmailSender {

    private val log = LoggerFactory.getLogger(javaClass)

    override fun envoyer(destinataire: String, sujet: String, corps: String) {
        log.info("E-MAIL (simulé) à {} | {}\n{}", destinataire, sujet, corps)
    }
}