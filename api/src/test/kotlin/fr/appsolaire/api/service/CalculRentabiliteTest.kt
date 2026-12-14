package fr.appsolaire.api.service

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertTrue

class CalculRentabiliteTest {

    @Test
    fun `9500 EUR de cout net et 924,43 EUR par an donnent 10 ans et 3 mois`() {
        val d = CalculRentabilite.delai(9500.0, 924.43)
        assertTrue(d.calculable)
        assertEquals(10, d.annees)
        assertEquals(3, d.mois)
        assertEquals("10 ans et 3 mois", d.libelle)
    }

    @Test
    fun `un nombre d'annees entier n'affiche pas de mois`() {
        assertEquals("12 ans", CalculRentabilite.delai(12000.0, 1000.0).libelle)
    }

    @Test
    fun `singulier pour 1 an et pour 1 mois`() {
        assertEquals("1 an et 3 mois", CalculRentabilite.delai(1500.0, 1200.0).libelle)
        assertEquals("1 mois", CalculRentabilite.delai(100.0, 1200.0).libelle)
    }

    @Test
    fun `economies nulles ne provoquent pas d'erreur`() {
        val d = CalculRentabilite.delai(9500.0, 0.0)
        assertFalse(d.calculable)
        assertEquals("Délai non calculable : aucune économie", d.libelle)
    }

    @Test
    fun `cout net nul ou negatif est deja rentabilise`() {
        val d = CalculRentabilite.delai(0.0, 900.0)
        assertTrue(d.calculable)
        assertEquals("Déjà rentabilisé", d.libelle)
    }

    @Test
    fun `delai tres long est plafonne`() {
        assertEquals("Plus de 100 ans", CalculRentabilite.delai(1_000_000.0, 1.0).libelle)
    }
}