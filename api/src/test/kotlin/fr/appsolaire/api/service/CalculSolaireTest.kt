package fr.appsolaire.api.service

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue

class CalculSolaireTest {

    @Test
    fun `400 Wc sur 1,9 m2 donne 21,05 pourcent`() {
        assertEquals(21.05, CalculSolaire.rendementPanneauPourcent(400.0, 1.9), 0.01)
    }

    @Test
    fun `surface nulle ou negative leve une erreur explicite`() {
        assertFailsWith<IllegalArgumentException> { CalculSolaire.rendementPanneauPourcent(400.0, 0.0) }
        assertFailsWith<IllegalArgumentException> { CalculSolaire.rendementPanneauPourcent(400.0, -2.0) }
    }

    @Test
    fun `Toit 4 kWc sud 30 degres le 10 decembre est a moins de 10 pourcent de PVGIS`() {
        // PVGIS : 321,49 kWh en décembre, soit 10,37 kWh/jour
        val facteur = CalculSolaire.facteurOrientation("S") *
                CalculSolaire.facteurInclinaison(43.95, 30, 344)
        val prod = CalculSolaire.productionJournaliereKwh(4000.0, 1.8806, facteur)
        assertEquals(10.37, prod, 10.37 * 0.10)
    }

    @Test
    fun `le sud produit plus que le nord`() {
        assertTrue(CalculSolaire.facteurOrientation("S") > CalculSolaire.facteurOrientation("N"))
    }
}