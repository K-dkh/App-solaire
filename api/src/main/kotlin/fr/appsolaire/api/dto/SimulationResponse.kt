package fr.appsolaire.api.dto

import fr.appsolaire.api.service.DelaiRentabilite
import fr.appsolaire.api.service.ProductionMois
import fr.appsolaire.api.service.ResultatEconomies

data class SimulationResponse(
    val rendementPourcent: Double,
    val productionAnnuelleKwh: Double,
    val productionMensuelleKwh: List<ProductionMois>,
    val consommationAnnuelleKwh: Double,
    val economies: ResultatEconomies,
    val netCostEur: Double,
    val payback: DelaiRentabilite
)