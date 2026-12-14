package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.SimulationRequest
import fr.appsolaire.api.dto.SimulationResponse
import fr.appsolaire.api.entity.Installation
import fr.appsolaire.api.service.CalculEconomies
import fr.appsolaire.api.service.CalculRentabilite
import fr.appsolaire.api.service.CalculSolaire
import fr.appsolaire.api.service.ConsommationService
import fr.appsolaire.api.service.InstallationService
import fr.appsolaire.api.service.PvgisService
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException

/** Routes réservées aux rôles CONSEILLER et ADMINISTRATEUR (voir SecurityConfig). */
@RestController
@RequestMapping("/api/v1/conseiller")
class ConseillerController(private val pvgisService: PvgisService) {

    /** FCT-50 : simulation pour un prospect. Aucune donnée n'est enregistrée (RGPD). */
    @PostMapping("/simulation")
    fun simuler(@Valid @RequestBody request: SimulationRequest): SimulationResponse {
        val aides = request.subsidiesEur ?: 0.0
        val coutTtc = request.totalCostEur!!
        if (aides > coutTtc) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les aides ne peuvent pas dépasser le coût TTC")
        }

        // Installation fictive, jamais passée au repository : elle n'existe qu'en mémoire.
        val prospect = Installation(
            latitude = InstallationService.roundToAboutOneKm(request.latitude!!),
            longitude = InstallationService.roundToAboutOneKm(request.longitude!!),
            typePanneau = request.panelType!!,
            puissanceCreteWc = request.peakPowerWc!!,
            surfaceM2 = request.surfaceM2!!,
            orientation = request.orientation!!,
            inclinaisonDeg = request.tiltDeg!!
        )

        val pvgis = pvgisService.production(prospect)
        val production = pvgis.mensuelle.sortedBy { it.mois }.map { it.productionKwh }
        val consommation = ConsommationService.profilSimule(request.personnes)

        val economies = CalculEconomies.calculer(production, consommation, request.kwhPriceEur!!)
        val coutNet = coutTtc - aides

        return SimulationResponse(
            rendementPourcent = CalculSolaire.rendementPanneauPourcent(prospect.puissanceCreteWc, prospect.surfaceM2),
            productionAnnuelleKwh = pvgis.annuelleKwh,
            productionMensuelleKwh = pvgis.mensuelle,
            consommationAnnuelleKwh = consommation.sum(),
            economies = economies,
            netCostEur = coutNet,
            payback = CalculRentabilite.delai(coutNet, economies.economiesEur)
        )
    }
}