package fr.appsolaire.api.service

import fr.appsolaire.api.entity.Installation
import fr.appsolaire.api.entity.MeteoJour
import fr.appsolaire.api.repository.MeteoJourRepository
import org.slf4j.LoggerFactory
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.support.TransactionTemplate
import org.springframework.web.server.ResponseStatusException
import java.time.Duration
import java.time.Instant
import java.time.LocalDate

data class MeteoStockee(val jours: List<MeteoJour>, val majLe: Instant, val obsolete: Boolean)

@Service
class MeteoInstallationService(
    private val meteoService: MeteoService,
    private val repository: MeteoJourRepository,
    private val transactionTemplate: TransactionTemplate
) {

    private val log = LoggerFactory.getLogger(javaClass)

    /**
     * Météo à servir : la base si elle est récente (moins de 6 h), sinon une mise à jour ;
     * si Open-Meteo ne répond pas, les dernières données connues, marquées obsolètes (FCT-21).
     * Les valeurs saisies à la main (FCT-23) sont toujours conservées et prioritaires.
     */
    fun meteo(installation: Installation): MeteoStockee {
        val aujourdhui = LocalDate.now()
        val stockees = repository.findByInstallationIdOrderByJour(installation.id!!)
            .filter { it.manuelle || (it.latitude == installation.latitude && it.longitude == installation.longitude) }
            .filter { !it.jour.isBefore(aujourdhui) }
        val majLe = stockees.firstOrNull { !it.manuelle }?.majLe

        val fraiche = majLe != null &&
                Duration.between(majLe, Instant.now()) < DUREE_FRAICHEUR &&
                stockees.any { it.jour == aujourdhui }
        if (fraiche) return MeteoStockee(stockees, majLe!!, false)

        return try {
            val jours = rafraichir(installation)
            MeteoStockee(jours, jours.firstOrNull { !it.manuelle }?.majLe ?: Instant.now(), false)
        } catch (e: Exception) {
            log.warn("Open-Meteo indisponible pour l'installation {} : {}", installation.id, e.message)
            if (stockees.isEmpty()) {
                throw ResponseStatusException(HttpStatus.BAD_GATEWAY, "Service météo indisponible")
            }
            MeteoStockee(stockees, majLe ?: stockees.first().majLe, true)
        }
    }

    /** Récupère les prévisions et remplace les prévisions automatiques de l'installation (pas les saisies manuelles). */
    fun rafraichir(installation: Installation): List<MeteoJour> {
        val id = installation.id!!
        val previsions = meteoService.previsionsCompletes(installation.latitude, installation.longitude)
        require(previsions.isNotEmpty()) { "Aucune prévision reçue" }
        val maintenant = Instant.now()
        return transactionTemplate.execute<List<MeteoJour>> {
            repository.deleteByInstallationIdAndManuelleFalse(id)
            repository.flush() // les suppressions doivent partir avant les insertions (contrainte d'unicité)
            val manuelles = repository.findByInstallationIdOrderByJour(id)
            val joursManuels = manuelles.map { it.jour }.toSet()
            val nouvelles = repository.saveAll(
                previsions.filter { it.jour !in joursManuels }.map {
                    MeteoJour(
                        installationId = id,
                        latitude = installation.latitude,
                        longitude = installation.longitude,
                        jour = it.jour,
                        ensoleillementKwhM2 = it.ensoleillementKwhM2,
                        couvertureNuageusePourcent = it.couvertureNuageusePourcent,
                        temperatureMaxC = it.temperatureMaxC,
                        temperatureMinC = it.temperatureMinC,
                        majLe = maintenant
                    )
                }
            )
            (manuelles + nouvelles)
                .filter { !it.jour.isBefore(LocalDate.now()) }
                .sortedBy { it.jour }
        }!!
    }

    /** FCT-23 : saisie ou correction d'un jour. Remplace la valeur automatique éventuelle. */
    fun saisirManuellement(
        installation: Installation,
        jour: LocalDate,
        ensoleillementKwhM2: Double,
        couvertureNuageusePourcent: Double?,
        temperatureMaxC: Double?,
        temperatureMinC: Double?
    ): MeteoJour = transactionTemplate.execute<MeteoJour> {
        repository.findByInstallationIdAndJour(installation.id!!, jour)?.let {
            repository.delete(it)
            repository.flush()
        }
        repository.save(
            MeteoJour(
                installationId = installation.id!!,
                latitude = installation.latitude,
                longitude = installation.longitude,
                jour = jour,
                ensoleillementKwhM2 = ensoleillementKwhM2,
                couvertureNuageusePourcent = couvertureNuageusePourcent,
                temperatureMaxC = temperatureMaxC,
                temperatureMinC = temperatureMinC,
                manuelle = true,
                majLe = Instant.now()
            )
        )
    }!!

    /** Annule une saisie manuelle : la prévision automatique redevient la valeur du jour. */
    fun supprimerSaisie(installation: Installation, jour: LocalDate): Boolean {
        val supprimee = transactionTemplate.execute<Boolean> {
            val existante = repository.findByInstallationIdAndJour(installation.id!!, jour)
            if (existante != null && existante.manuelle) {
                repository.delete(existante)
                true
            } else false
        } == true
        if (supprimee) {
            try {
                rafraichir(installation)
            } catch (e: Exception) {
                log.warn("Rafraîchissement impossible après suppression de la saisie : {}", e.message)
            }
        }
        return supprimee
    }

    companion object {
        private val DUREE_FRAICHEUR: Duration = Duration.ofHours(6)
    }
}