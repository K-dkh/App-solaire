package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.CreateInstallationRequest
import fr.appsolaire.api.dto.InstallationResponse
import fr.appsolaire.api.repository.InstallationRepository
import fr.appsolaire.api.repository.UtilisateurRepository
import fr.appsolaire.api.service.CalculSolaire
import fr.appsolaire.api.service.InstallationService
import fr.appsolaire.api.service.MeteoService
import fr.appsolaire.api.service.PvgisService
import org.springframework.web.bind.annotation.RequestParam
import fr.appsolaire.api.service.RendementJour
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.net.URI
import fr.appsolaire.api.dto.FinancesRequest
import fr.appsolaire.api.dto.FinancesResponse
import org.springframework.web.bind.annotation.PutMapping
import fr.appsolaire.api.dto.ConsommationRequest
import fr.appsolaire.api.dto.ConsommationResponse
import fr.appsolaire.api.service.ConsommationService
import fr.appsolaire.api.service.CalculEconomies
import fr.appsolaire.api.service.ResultatEconomies
import fr.appsolaire.api.service.CalculRentabilite
import fr.appsolaire.api.dto.MeteoResponse
import fr.appsolaire.api.service.MeteoInstallationService
import fr.appsolaire.api.dto.TableauDeBordResponse
import fr.appsolaire.api.service.TableauDeBordService

import fr.appsolaire.api.dto.HistoriqueJourResponse
import fr.appsolaire.api.dto.HistoriqueMoisResponse
import fr.appsolaire.api.dto.HistoriqueResponse
import org.springframework.format.annotation.DateTimeFormat
import java.time.LocalDate
import fr.appsolaire.api.dto.MeteoJourResponse
import fr.appsolaire.api.dto.MeteoManuelleRequest
import org.springframework.web.bind.annotation.DeleteMapping
import org.springframework.web.bind.annotation.ResponseStatus

@RestController
@RequestMapping("/api/v1/installations")
class InstallationController(
private val installationService: InstallationService,
private val installationRepository: InstallationRepository,
private val utilisateurRepository: UtilisateurRepository,
private val meteoService: MeteoService,
private val pvgisService: PvgisService,
private val consommationService: ConsommationService,
private val meteoInstallationService: MeteoInstallationService,
private val tableauDeBordService: TableauDeBordService
) {

    @PostMapping
    fun create(
        @AuthenticationPrincipal userId: Long,
        @Valid @RequestBody request: CreateInstallationRequest
    ): ResponseEntity<InstallationResponse> {
        if (!utilisateurRepository.existsById(userId)) {
            throw ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentification requise")
        }
        val created = installationService.create(userId, request)
        return ResponseEntity.created(URI.create("/api/v1/installations/${created.id}"))
            .body(InstallationResponse.from(created))
    }

    @GetMapping
    fun lister(@AuthenticationPrincipal userId: Long): List<InstallationResponse> =
        installationService.listerPourUtilisateur(userId)
            .map { InstallationResponse.from(it) }

    @GetMapping("/{id}/rendement")
    fun rendement(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long
    ): Map<String, Any> {
        val installation = installationRepository.findById(id).orElse(null)
        if (installation == null || installation.utilisateurId != userId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Installation introuvable")
        }
        val previsions = meteoService.irradiationPrevisions(installation.latitude, installation.longitude)
        return mapOf(
            "installationId" to id,
            "rendementPourcent" to CalculSolaire.rendementGlobalPourcent(installation),
            "jours" to CalculSolaire.calculer(installation, previsions)
        )
    }

    @GetMapping("/{id}/production")
    fun production(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @RequestParam(defaultValue = "annee") periode: String
    ): Map<String, Any> {
        val installation = installationRepository.findById(id).orElse(null)
        if (installation == null || installation.utilisateurId != userId) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Installation introuvable")
        }
        val prod = pvgisService.production(installation)
        return when (periode) {
            "mois" -> mapOf("installationId" to id, "periode" to "mois", "mois" to prod.mensuelle)
            "annee" -> mapOf("installationId" to id, "periode" to "annee", "productionKwh" to prod.annuelleKwh)
            else -> throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Période inconnue (mois ou annee)")
        }
    }

    @GetMapping("/{id}/finances")
    fun finances(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long
    ): FinancesResponse = FinancesResponse.from(installationDe(userId, id))

    @PutMapping("/{id}/finances")
    fun mettreAJourFinances(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @Valid @RequestBody request: FinancesRequest
    ): FinancesResponse {
        val installation = installationDe(userId, id)
        if ((request.subsidiesEur ?: 0.0) > request.totalCostEur!!) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les aides ne peuvent pas dépasser le coût TTC")
        }
        return FinancesResponse.from(installationService.mettreAJourFinances(installation, request))
    }

    private fun installationDe(userId: Long, id: Long) =
        installationRepository.findById(id).orElse(null)
            ?.takeIf { it.utilisateurId == userId }
            ?: throw ResponseStatusException(HttpStatus.NOT_FOUND, "Installation introuvable")


    @GetMapping("/{id}/consommation")
    fun consommation(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @RequestParam(defaultValue = "2") personnes: Int
    ): ConsommationResponse {
        installationDe(userId, id)
        if (personnes !in 1..10) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nombre de personnes doit être compris entre 1 et 10")
        }
        return consommationService.lire(id, personnes)
    }

    @PutMapping("/{id}/consommation")
    fun enregistrerConsommation(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @Valid @RequestBody request: ConsommationRequest
    ): ConsommationResponse {
        installationDe(userId, id)
        val valeurs = request.monthlyKwh!!
        if (valeurs.any { it < 0.0 }) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Les consommations ne peuvent pas être négatives")
        }
        return consommationService.enregistrer(id, valeurs)
    }

    @GetMapping("/{id}/economies")
    fun economies(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @RequestParam(defaultValue = "1") debut: Int,
        @RequestParam(defaultValue = "12") fin: Int,
        @RequestParam(defaultValue = "2") personnes: Int
    ): ResultatEconomies {
        val installation = installationDe(userId, id)
        val prix = installation.prixKwhEur
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseignez d'abord le prix du kWh (finances de l'installation)")
        if (debut !in 1..12 || fin !in debut..12) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Période invalide (mois de 1 à 12, début ≤ fin)")
        }
        if (personnes !in 1..10) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nombre de personnes doit être compris entre 1 et 10")
        }
        val production = pvgisService.production(installation).mensuelle
            .sortedBy { it.mois }.map { it.productionKwh }
        val consommation = consommationService.lire(id, personnes).monthlyKwh
        return CalculEconomies.calculer(production, consommation, prix, 0.0, debut, fin)
    }

    @GetMapping("/{id}/rentabilite")
    fun rentabilite(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @RequestParam(defaultValue = "2") personnes: Int
    ): Map<String, Any> {
        val installation = installationDe(userId, id)
        val coutTtc = installation.coutTtcEur
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseignez d'abord le coût de l'installation (finances)")
        val prix = installation.prixKwhEur
            ?: throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Renseignez d'abord le prix du kWh (finances)")
        if (personnes !in 1..10) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nombre de personnes doit être compris entre 1 et 10")
        }
        val production = pvgisService.production(installation).mensuelle
            .sortedBy { it.mois }.map { it.productionKwh }
        val consommation = consommationService.lire(id, personnes).monthlyKwh
        val economies = CalculEconomies.calculer(production, consommation, prix)
        val coutNet = coutTtc - (installation.aidesEur ?: 0.0)
        return mapOf(
            "installationId" to id,
            "netCostEur" to coutNet,
            "annualSavingsEur" to economies.economiesEur,
            "payback" to CalculRentabilite.delai(coutNet, economies.economiesEur)
        )
    }

    /** FCT-14 : fiche de l'installation (propriétaire seulement). */
    @GetMapping("/{id}")
    fun fiche(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long
    ): InstallationResponse = InstallationResponse.from(installationDe(userId, id))

    /** FCT-15 : modification (propriétaire seulement). */
    @PutMapping("/{id}")
    fun modifier(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @Valid @RequestBody request: CreateInstallationRequest
    ): InstallationResponse =
        InstallationResponse.from(installationService.mettreAJour(installationDe(userId, id), request))

    /** Suppression de l'installation et de ses données (propriétaire seulement). */
    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun supprimer(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long
    ) {
        installationService.supprimer(installationDe(userId, id))
    }

    /** FCT-22 : météo du jour et prévisions à 7 jours, avec la date de dernière mise à jour. */
    @GetMapping("/{id}/meteo")
    fun meteo(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long
    ): MeteoResponse =
        MeteoResponse.from(id, meteoInstallationService.meteo(installationDe(userId, id)))

    /** FCT-44 : tableau de bord d'accueil (rendement, météo du jour, production, économies, rentabilité). */
    @GetMapping("/{id}/tableau-de-bord")
    fun tableauDeBord(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @RequestParam(defaultValue = "2") personnes: Int
    ): TableauDeBordResponse {
        if (personnes !in 1..10) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "Le nombre de personnes doit être compris entre 1 et 10")
        }
        return tableauDeBordService.construire(installationDe(userId, id), personnes)
    }

    /** FCT-32 : historique journalier de production sur 12 mois, simulé à partir de la météo passée. */
    @GetMapping("/{id}/historique")
    fun historique(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) fin: LocalDate?
    ): HistoriqueResponse {
        val installation = installationDe(userId, id)
        val finMax = LocalDate.now().minusDays(7) // l'archive a quelques jours de retard
        val dateFin = fin ?: finMax
        if (dateFin.isAfter(finMax)) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "La date de fin doit être antérieure au $finMax")
        }
        val debut = dateFin.minusDays(364) // 365 jours

        val irradiations = meteoService.irradiationHistorique(
            installation.latitude, installation.longitude, debut, dateFin
        )
        val jours = CalculSolaire.calculer(installation, irradiations)
        fun arrondi(v: Double) = Math.round(v * 100) / 100.0

        val parMois = jours.groupBy { it.date.toString().substring(0, 7) }
            .toSortedMap()
            .map { (mois, js) -> HistoriqueMoisResponse(mois, arrondi(js.sumOf { it.productionKwh })) }

        return HistoriqueResponse(
            installationId = id,
            from = debut,
            to = dateFin,
            totalProductionKwh = arrondi(jours.sumOf { it.productionKwh }),
            monthly = parMois,
            daily = jours.map {
                HistoriqueJourResponse(it.date.toString(), arrondi(it.irradiationKwhM2), arrondi(it.productionKwh))
            }
        )
    }

    /** FCT-23 : saisie ou correction de la météo d'un jour (aujourd'hui et les 6 jours suivants). */
    @PutMapping("/{id}/meteo/{date}")
    fun saisirMeteo(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) date: LocalDate,
        @Valid @RequestBody request: MeteoManuelleRequest
    ): MeteoJourResponse {
        val installation = installationDe(userId, id)
        val aujourdhui = LocalDate.now()
        if (date.isBefore(aujourdhui) || date.isAfter(aujourdhui.plusDays(6))) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "La date doit être comprise entre aujourd'hui et dans 6 jours")
        }
        val tMax = request.temperatureMaxC
        val tMin = request.temperatureMinC
        if (tMax != null && tMin != null && tMin > tMax) {
            throw ResponseStatusException(HttpStatus.BAD_REQUEST, "La température minimale ne peut pas dépasser la maximale")
        }
        val jour = meteoInstallationService.saisirManuellement(
            installation, date, request.sunshineKwhM2!!, request.cloudCoverPercent, tMax, tMin
        )
        return MeteoJourResponse(
            date = jour.jour,
            sunshineKwhM2 = jour.ensoleillementKwhM2,
            cloudCoverPercent = jour.couvertureNuageusePourcent,
            temperatureMaxC = jour.temperatureMaxC,
            temperatureMinC = jour.temperatureMinC,
            manual = true
        )
    }

    /** FCT-23 : annule la saisie manuelle d'un jour ; la prévision automatique redevient la valeur du jour. */
    @DeleteMapping("/{id}/meteo/{date}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    fun supprimerSaisieMeteo(
        @AuthenticationPrincipal userId: Long,
        @PathVariable id: Long,
        @PathVariable @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) date: LocalDate
    ) {
        val supprimee = meteoInstallationService.supprimerSaisie(installationDe(userId, id), date)
        if (!supprimee) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Aucune saisie manuelle pour cette date")
        }
    }
}