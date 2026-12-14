package fr.appsolaire.api.service

import fr.appsolaire.api.dto.CreateInstallationRequest
import fr.appsolaire.api.entity.Installation
import fr.appsolaire.api.repository.ConsommationMensuelleRepository
import fr.appsolaire.api.repository.InstallationRepository
import fr.appsolaire.api.repository.MeteoJourRepository
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import java.math.BigDecimal
import java.math.RoundingMode
import fr.appsolaire.api.dto.FinancesRequest

@Service
class InstallationService(
    private val installationRepository: InstallationRepository,
    private val consommationRepository: ConsommationMensuelleRepository,
    private val meteoRepository: MeteoJourRepository
) {

    /**
     * Creates an installation for the given user. The request is assumed to be validated,
     * so required fields are non-null. Coordinates are rounded to ~1 km (GDPR).
     */
    fun create(utilisateurId: Long, request: CreateInstallationRequest): Installation =
        installationRepository.save(
            Installation(
                utilisateurId = utilisateurId,
                nom = request.name?.trim().takeUnless { it.isNullOrEmpty() } ?: "Mon installation",
                latitude = roundToAboutOneKm(request.latitude!!),
                longitude = roundToAboutOneKm(request.longitude!!),
                typePanneau = request.panelType!!,
                nombrePanneaux = request.panelCount!!,
                puissanceCreteWc = request.peakPowerWc!!,
                surfaceM2 = request.surfaceM2!!,
                orientation = request.orientation!!,
                inclinaisonDeg = request.tiltDeg!!
            )
        )

    /** Supprime l'installation et ses données (consommation, météo), comme le fait la suppression du compte. */
    @Transactional
    fun supprimer(installation: Installation) {
        val id = installation.id!!
        consommationRepository.deleteByInstallationId(id)
        meteoRepository.deleteByInstallationId(id)
        installationRepository.delete(installation)
    }

    fun listerPourUtilisateur(utilisateurId: Long): List<Installation> =
        installationRepository.findByUtilisateurId(utilisateurId)

    fun mettreAJourFinances(installation: Installation, request: FinancesRequest): Installation {
        installation.coutTtcEur = request.totalCostEur!!
        installation.aidesEur = request.subsidiesEur
        installation.prixKwhEur = request.kwhPriceEur!!
        return installationRepository.save(installation)
    }

    companion object {
        /** 2 decimals of a degree is about 1.1 km of latitude. */
        fun roundToAboutOneKm(degrees: Double): Double =
            BigDecimal.valueOf(degrees).setScale(2, RoundingMode.HALF_UP).toDouble()
    }

    /** FCT-15 : tous les champs de la création sont modifiables. Mêmes règles qu'à la création. */
    fun mettreAJour(installation: Installation, request: CreateInstallationRequest): Installation {
        installation.nom = request.name?.trim().takeUnless { it.isNullOrEmpty() } ?: "Mon installation"
        installation.latitude = roundToAboutOneKm(request.latitude!!)
        installation.longitude = roundToAboutOneKm(request.longitude!!)
        installation.typePanneau = request.panelType!!
        installation.nombrePanneaux = request.panelCount!!
        installation.puissanceCreteWc = request.peakPowerWc!!
        installation.surfaceM2 = request.surfaceM2!!
        installation.orientation = request.orientation!!
        installation.inclinaisonDeg = request.tiltDeg!!
        return installationRepository.save(installation)
    }
}
