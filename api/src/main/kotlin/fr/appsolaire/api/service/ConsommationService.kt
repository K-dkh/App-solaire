package fr.appsolaire.api.service

import fr.appsolaire.api.dto.ConsommationResponse
import fr.appsolaire.api.entity.ConsommationMensuelle
import fr.appsolaire.api.repository.ConsommationMensuelleRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional

@Service
class ConsommationService(private val repository: ConsommationMensuelleRepository) {

    /** Consommation saisie si elle existe, sinon profil simulé selon le nombre de personnes. */
    fun lire(installationId: Long, personnes: Int): ConsommationResponse {
        val saisie = repository.findByInstallationIdOrderByMois(installationId)
        return if (saisie.size == 12) {
            val mensuel = saisie.map { it.kwh }
            ConsommationResponse(installationId, "saisie", mensuel, mensuel.sum())
        } else {
            val mensuel = profilSimule(personnes)
            ConsommationResponse(installationId, "simulee", mensuel, mensuel.sum())
        }
    }

    @Transactional
    fun enregistrer(installationId: Long, kwhParMois: List<Double>): ConsommationResponse {
        repository.deleteByInstallationId(installationId)
        repository.flush() // les suppressions doivent partir avant les insertions (contrainte d'unicité)
        repository.saveAll(
            kwhParMois.mapIndexed { i, kwh -> ConsommationMensuelle(installationId, i + 1, kwh) }
        )
        return ConsommationResponse(installationId, "saisie", kwhParMois, kwhParMois.sum())
    }

    companion object {
        /** Hypothèses indicatives, à valider avec le PO. */
        const val KWH_BASE = 1000.0
        const val KWH_PAR_PERSONNE = 1500.0

        /** Part de la consommation annuelle de chaque mois (janvier à décembre), somme = 1. */
        private val REPARTITION = listOf(
            0.105, 0.095, 0.090, 0.080, 0.075, 0.070,
            0.070, 0.070, 0.075, 0.080, 0.090, 0.100
        )

        fun profilSimule(personnes: Int): List<Double> {
            val annuel = KWH_BASE + KWH_PAR_PERSONNE * personnes
            return REPARTITION.map { Math.round(it * annuel * 10) / 10.0 }
        }
    }
}