package fr.appsolaire.api.repository

import fr.appsolaire.api.entity.JetonReinitialisation
import org.springframework.data.jpa.repository.JpaRepository
import java.time.Instant

interface JetonReinitialisationRepository : JpaRepository<JetonReinitialisation, Long> {

    fun findByTokenHash(tokenHash: String): JetonReinitialisation?

    fun deleteByUtilisateurId(utilisateurId: Long)

    fun deleteByExpireLeBefore(instant: Instant)
}