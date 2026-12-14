package fr.appsolaire.api.dto

data class ConsommationResponse(
    val installationId: Long,
    /** "saisie" (valeurs de l'utilisateur) ou "simulee" (profil selon le foyer). */
    val source: String,
    val monthlyKwh: List<Double>,
    val annualKwh: Double
)