package fr.appsolaire.api.repository

import fr.appsolaire.api.entity.ConsommationMensuelle
import org.springframework.data.jpa.repository.JpaRepository

interface ConsommationMensuelleRepository : JpaRepository<ConsommationMensuelle, Long> {

    fun findByInstallationIdOrderByMois(installationId: Long): List<ConsommationMensuelle>

    fun deleteByInstallationId(installationId: Long)
}