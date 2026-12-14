package fr.appsolaire.api.service

data class EconomiesMois(
    val mois: Int,
    val productionKwh: Double,
    val consommationKwh: Double,
    val autoconsommeKwh: Double,
    val surplusKwh: Double,
    val economiesEur: Double
)

data class ResultatEconomies(
    val mois: List<EconomiesMois>,
    val productionKwh: Double,
    val autoconsommeKwh: Double,
    val surplusKwh: Double,
    val tauxAutoconsommationPourcent: Double,
    val economiesEur: Double
)

object CalculEconomies {

    private fun arrondi(x: Double) = Math.round(x * 100) / 100.0

    /**
     * Économies = énergie autoconsommée x prix du kWh (+ surplus x tarif de rachat si renseigné).
     * Hypothèse (à valider avec le PO) : au pas mensuel, autoconsommé = min(production, consommation).
     * C'est optimiste, car la production de journée ne couvre pas toute la consommation du soir.
     * Mois numérotés de 1 à 12, période de [debut] à [fin] inclus.
     */
    fun calculer(
        production: List<Double>,
        consommation: List<Double>,
        prixKwhEur: Double,
        tarifRachatEur: Double = 0.0,
        debut: Int = 1,
        fin: Int = 12
    ): ResultatEconomies {
        require(production.size == 12 && consommation.size == 12) { "Il faut 12 valeurs mensuelles" }
        require(prixKwhEur > 0.0) { "Le prix du kWh doit être strictement positif" }
        require(tarifRachatEur >= 0.0) { "Le tarif de rachat ne peut pas être négatif" }
        require(debut in 1..12 && fin in debut..12) { "Période invalide" }

        val mois = (debut..fin).map { m ->
            val prod = production[m - 1]
            val conso = consommation[m - 1]
            val auto = minOf(prod, conso)
            val surplus = prod - auto
            EconomiesMois(
                mois = m,
                productionKwh = arrondi(prod),
                consommationKwh = arrondi(conso),
                autoconsommeKwh = arrondi(auto),
                surplusKwh = arrondi(surplus),
                economiesEur = arrondi(auto * prixKwhEur + surplus * tarifRachatEur)
            )
        }
        val prodTotale = mois.sumOf { it.productionKwh }
        val autoTotal = mois.sumOf { it.autoconsommeKwh }
        return ResultatEconomies(
            mois = mois,
            productionKwh = arrondi(prodTotale),
            autoconsommeKwh = arrondi(autoTotal),
            surplusKwh = arrondi(mois.sumOf { it.surplusKwh }),
            tauxAutoconsommationPourcent = if (prodTotale <= 0.0) 0.0 else arrondi(autoTotal / prodTotale * 100.0),
            economiesEur = arrondi(mois.sumOf { it.economiesEur })
        )
    }
}