package fr.appsolaire.api.service

import fr.appsolaire.api.entity.Installation
import java.time.LocalDate
import kotlin.math.PI
import kotlin.math.acos
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.tan

data class RendementJour(val date: String, val irradiationKwhM2: Double, val productionKwh: Double)

object CalculSolaire {

    /** Ratio de performance (pertes onduleur, câbles, température...). */
    const val RATIO_PERFORMANCE = 0.80
    private const val FRACTION_DIFFUSE = 0.5
    private const val ALBEDO = 0.2

    /** FCT-30 : rendement (%) = Wc / (surface x 1000) x 100. */
    fun rendementPanneauPourcent(puissanceCreteWc: Double, surfaceM2: Double): Double {
        require(surfaceM2 > 0.0) { "La surface doit être strictement positive" }
        return puissanceCreteWc / (surfaceM2 * 1000.0) * 100.0
    }

    fun rendementGlobalPourcent(installation: Installation): Double =
        rendementPanneauPourcent(installation.puissanceCreteWc, installation.surfaceM2)

    /** Facteurs indicatifs par rapport au plein sud (à valider avec PVGIS). */
    fun facteurOrientation(orientation: String): Double = when (orientation) {
        "S" -> 1.0
        "SE", "SW" -> 0.95
        "E", "W" -> 0.85
        "NE", "NW" -> 0.70
        "N" -> 0.60
        else -> throw IllegalArgumentException("Orientation inconnue : $orientation")
    }

    /**
     * Rapport entre l'irradiation sur le plan incliné et sur le plan horizontal
     * (modèle de Liu et Jordan, face au sud). Il varie avec la saison : le soleil
     * étant bas en hiver, un panneau incliné reçoit nettement plus qu'un plan horizontal.
     */
    fun facteurInclinaison(latitudeDeg: Double, inclinaisonDeg: Int, jourAnnee: Int): Double {
        val phi = Math.toRadians(latitudeDeg)
        val beta = Math.toRadians(inclinaisonDeg.toDouble())
        val decl = Math.toRadians(23.45 * sin(2 * PI * (284 + jourAnnee) / 365.0))

        val ws = acos((-tan(phi) * tan(decl)).coerceIn(-1.0, 1.0))
        val wsInclinee = min(ws, acos((-tan(phi - beta) * tan(decl)).coerceIn(-1.0, 1.0)))

        val rb = (cos(phi - beta) * cos(decl) * sin(wsInclinee) +
                wsInclinee * sin(phi - beta) * sin(decl)) /
                (cos(phi) * cos(decl) * sin(ws) + ws * sin(phi) * sin(decl))

        return (1 - FRACTION_DIFFUSE) * rb +
                FRACTION_DIFFUSE * (1 + cos(beta)) / 2 +
                ALBEDO * (1 - cos(beta)) / 2
    }

    /** FCT-31 : production (kWh) = kWc x ensoleillement x facteur orientation/inclinaison x ratio. */
    fun productionJournaliereKwh(
        puissanceCreteWc: Double,
        irradiationKwhM2: Double,
        facteurOrientationInclinaison: Double,
        ratioPerformance: Double = RATIO_PERFORMANCE
    ): Double =
        (puissanceCreteWc / 1000.0) * irradiationKwhM2 * facteurOrientationInclinaison * ratioPerformance

    fun calculer(installation: Installation, previsions: List<IrradiationJour>): List<RendementJour> {
        val orientation = facteurOrientation(installation.orientation)
        return previsions.map {
            val jour = LocalDate.parse(it.date).dayOfYear
            val facteur = orientation *
                    facteurInclinaison(installation.latitude, installation.inclinaisonDeg, jour)
            RendementJour(
                date = it.date,
                irradiationKwhM2 = it.kwhParM2,
                productionKwh = productionJournaliereKwh(installation.puissanceCreteWc, it.kwhParM2, facteur)
            )
        }
    }
}