package fr.appsolaire.api.service

import fr.appsolaire.api.dto.ExportCompte
import fr.appsolaire.api.dto.ExportDonneesResponse
import fr.appsolaire.api.dto.ExportInstallation
import fr.appsolaire.api.dto.ExportMeteoManuelle
import fr.appsolaire.api.repository.ConsommationMensuelleRepository
import fr.appsolaire.api.repository.InstallationRepository
import fr.appsolaire.api.repository.MeteoJourRepository
import fr.appsolaire.api.repository.UtilisateurRepository
import org.springframework.http.HttpStatus
import org.springframework.stereotype.Service
import org.springframework.transaction.annotation.Transactional
import org.springframework.web.server.ResponseStatusException
import java.time.Instant

@Service
class ExportService(
    private val utilisateurRepository: UtilisateurRepository,
    private val installationRepository: InstallationRepository,
    private val consommationRepository: ConsommationMensuelleRepository,
    private val meteoRepository: MeteoJourRepository
) {

    /** Toutes les données du compte connecté, et d'aucun autre : tout part de l'identifiant du jeton. */
    @Transactional(readOnly = true)
    fun exporter(utilisateurId: Long): ExportDonneesResponse {
        val u = utilisateurRepository.findById(utilisateurId).orElse(null)
            ?: throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentification requise")

        val installations = installationRepository.findByUtilisateurId(utilisateurId).map { i ->
            val conso = consommationRepository.findByInstallationIdOrderByMois(i.id!!)
            ExportInstallation(
                id = i.id!!,
                name = i.nom,
                latitude = i.latitude,
                longitude = i.longitude,
                panelType = i.typePanneau,
                panelCount = i.nombrePanneaux,
                peakPowerWc = i.puissanceCreteWc,
                surfaceM2 = i.surfaceM2,
                orientation = i.orientation,
                tiltDeg = i.inclinaisonDeg,
                createdAt = i.creeLe,
                totalCostEur = i.coutTtcEur,
                subsidiesEur = i.aidesEur,
                kwhPriceEur = i.prixKwhEur,
                monthlyConsumptionKwh = conso.takeIf { it.isNotEmpty() }?.map { it.kwh },
                manualWeather = meteoRepository.findByInstallationIdOrderByJour(i.id!!)
                    .filter { it.manuelle }
                    .map {
                        ExportMeteoManuelle(
                            date = it.jour,
                            sunshineKwhM2 = it.ensoleillementKwhM2,
                            cloudCoverPercent = it.couvertureNuageusePourcent,
                            temperatureMaxC = it.temperatureMaxC,
                            temperatureMinC = it.temperatureMinC
                        )
                    }
            )
        }

        return ExportDonneesResponse(
            exportedAt = Instant.now(),
            account = ExportCompte(
                id = u.id!!,
                email = u.email,
                nom = u.nom,
                prenom = u.prenom,
                role = u.role,
                gdprConsent = u.consentementRgpd,
                consentDate = u.dateConsentement,
                createdAt = u.creeLe
            ),
            installations = installations
        )
    }
}