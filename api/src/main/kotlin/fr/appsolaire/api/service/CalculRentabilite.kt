package fr.appsolaire.api.service

data class DelaiRentabilite(
    val calculable: Boolean,
    val annees: Int?,
    val mois: Int?,
    val libelle: String
)

object CalculRentabilite {

    private const val MOIS_MAX = 1200L // 100 ans : au-delà, on affiche un plafond

    /** Délai = coût net / économies annuelles, arrondi au mois le plus proche. */
    fun delai(coutNetEur: Double, economiesAnnuellesEur: Double): DelaiRentabilite {
        if (coutNetEur <= 0.0) {
            return DelaiRentabilite(true, 0, 0, "Déjà rentabilisé")
        }
        if (economiesAnnuellesEur <= 0.0) {
            return DelaiRentabilite(false, null, null, "Délai non calculable : aucune économie")
        }
        val totalMois = Math.round(coutNetEur / economiesAnnuellesEur * 12).coerceAtMost(MOIS_MAX).toInt()
        val annees = totalMois / 12
        val mois = totalMois % 12
        val libelle = when {
            totalMois >= MOIS_MAX -> "Plus de 100 ans"
            totalMois == 0 -> "Moins d'un mois"
            else -> listOfNotNull(
                if (annees > 0) "$annees ${if (annees > 1) "ans" else "an"}" else null,
                if (mois > 0) "$mois mois" else null
            ).joinToString(" et ")
        }
        return DelaiRentabilite(true, annees, mois, libelle)
    }
}