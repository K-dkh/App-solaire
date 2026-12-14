package fr.appsolaire.api.service

import fr.appsolaire.api.repository.InstallationRepository
import org.slf4j.LoggerFactory
import org.springframework.scheduling.annotation.Scheduled
import org.springframework.stereotype.Component

/** FCT-20 : mise à jour planifiée de la météo de toutes les installations, une fois par jour (5 h). */
@Component
class MeteoPlanificateur(
    private val installationRepository: InstallationRepository,
    private val meteoInstallationService: MeteoInstallationService
) {

    private val log = LoggerFactory.getLogger(javaClass)

    @Scheduled(cron = "\${app.meteo.cron:0 0 5 * * *}")
    fun miseAJourQuotidienne() {
        val installations = installationRepository.findAll()
        var reussies = 0
        installations.forEach {
            try {
                meteoInstallationService.rafraichir(it)
                reussies++
            } catch (e: Exception) {
                log.warn("Mise à jour météo impossible pour l'installation {} : {}", it.id, e.message)
            }
        }
        log.info("Mise à jour météo quotidienne : {}/{} installations", reussies, installations.size)
    }
}