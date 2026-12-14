package fr.appsolaire.api.repository

import fr.appsolaire.api.entity.MeteoJour
import org.springframework.data.jpa.repository.JpaRepository
import java.time.LocalDate

interface MeteoJourRepository : JpaRepository<MeteoJour, Long> {

    fun findByInstallationIdOrderByJour(installationId: Long): List<MeteoJour>

    fun findByInstallationIdAndJour(installationId: Long, jour: LocalDate): MeteoJour?

    fun deleteByInstallationId(installationId: Long)

    /** Mise à jour automatique : on remplace les prévisions, jamais les saisies manuelles. */
    fun deleteByInstallationIdAndManuelleFalse(installationId: Long)
}
