package fr.appsolaire.api.service

import fr.appsolaire.api.dto.CalculationMonth
import fr.appsolaire.api.dto.MeteoJourResponse
import fr.appsolaire.api.dto.TableauDeBordResponse
import fr.appsolaire.api.entity.Installation
import org.slf4j.LoggerFactory
import org.springframework.stereotype.Service
import java.time.LocalDate


@Service
class TableauDeBordService(
    private val pvgisService: PvgisService,
    private val consommationService: ConsommationService,
    private val meteoInstallationService: MeteoInstallationService,
) {

    private val log = LoggerFactory.getLogger(javaClass)

    fun construire(installation: Installation, personnes: Int): TableauDeBordResponse {
        val id = installation.id!!
        val manque = mutableListOf<String>()

        // Météo du jour
        val meteo = try {
            meteoInstallationService.meteo(installation)
        } catch (e: Exception) {
            log.warn("Tableau de bord : météo indisponible pour l'installation {} : {}", id, e.message)
            null
        }
        val jour = meteo?.jours?.let { jours -> jours.firstOrNull { it.jour == LocalDate.now() } ?: jours.firstOrNull() }
        if (jour == null) manque += "weather"

        // Production annuelle (PVGIS)
        val productionMensuelle: List<Double>? = try {
            pvgisService.production(installation).mensuelle.sortedBy { it.mois }.map { it.productionKwh }
        } catch (e: Exception) {
            log.warn("Tableau de bord : PVGIS indisponible pour l'installation {} : {}", id, e.message)
            null
        }
        if (productionMensuelle == null) manque += "production"

        // Économies et rentabilité : il faut la production et le prix du kWh (coût pour la rentabilité)
        val prix = installation.prixKwhEur
        val coutTtc = installation.coutTtcEur
        val economies = if (productionMensuelle != null && prix != null) {
            val consommation = consommationService.lire(id, personnes).monthlyKwh
            CalculEconomies.calculer(productionMensuelle, consommation, prix)
        } else null
        if (prix == null || coutTtc == null) manque += "finances"

        val coutNet = coutTtc?.let { it - (installation.aidesEur ?: 0.0) }
        val rentabilite = if (economies != null && coutNet != null) {
            CalculRentabilite.delai(coutNet, economies.economiesEur)
        } else null

        return TableauDeBordResponse(
            installationId = id,
            name = installation.nom,
            panelEfficiencyPercent = CalculSolaire.rendementPanneauPourcent(
                installation.puissanceCreteWc, installation.surfaceM2
            ),
            today = jour?.let {
                MeteoJourResponse(
                    date = it.jour,
                    sunshineKwhM2 = it.ensoleillementKwhM2,
                    cloudCoverPercent = it.couvertureNuageusePourcent,
                    temperatureMaxC = it.temperatureMaxC,
                    temperatureMinC = it.temperatureMinC,
                    manual = it.manuelle
                )
            },
            weatherStale = meteo?.obsolete,
            annualProductionKwh = productionMensuelle?.sum(),
            annualSavingsEur = economies?.economiesEur,
            selfConsumptionRatePercent = economies?.tauxAutoconsommationPourcent,
            netCostEur = coutNet,
            payback = rentabilite,
            monthly = productionMensuelle?.mapIndexed { i, kwh ->
                CalculationMonth(i + 1, Math.round(kwh * 100) / 100.0, economies?.mois?.get(i)?.economiesEur)
            } ?: emptyList(),
            missing = manque
        )
    }


}