package fr.appsolaire.api.service

import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith

class CalculEconomiesTest {

    private val prod500 = List(12) { 500.0 }
    private val conso300 = List(12) { 300.0 }

    @Test
    fun `production superieure a la consommation donne surplus et economies sur l'autoconsomme`() {
        // 300 kWh autoconsommés x 0,25 = 75 EUR par mois, soit 900 EUR par an
        val r = CalculEconomies.calculer(prod500, conso300, 0.25)
        assertEquals(900.0, r.economiesEur, 0.01)
        assertEquals(3600.0, r.autoconsommeKwh, 0.01)
        assertEquals(2400.0, r.surplusKwh, 0.01)
        assertEquals(60.0, r.tauxAutoconsommationPourcent, 0.01)
    }

    @Test
    fun `consommation superieure a la production donne zero surplus`() {
        val r = CalculEconomies.calculer(List(12) { 100.0 }, List(12) { 300.0 }, 0.25)
        assertEquals(0.0, r.surplusKwh, 0.01)
        assertEquals(100.0, r.tauxAutoconsommationPourcent, 0.01)
        assertEquals(300.0, r.economiesEur, 0.01) // 100 kWh x 0,25 x 12 mois
    }

    @Test
    fun `le tarif de rachat valorise le surplus`() {
        // 75 EUR + 200 kWh x 0,10 = 95 EUR par mois, soit 1140 EUR par an
        val r = CalculEconomies.calculer(prod500, conso300, 0.25, tarifRachatEur = 0.10)
        assertEquals(1140.0, r.economiesEur, 0.01)
    }

    @Test
    fun `la periode choisie limite le calcul`() {
        // juin à août : 3 mois x 75 EUR
        val r = CalculEconomies.calculer(prod500, conso300, 0.25, debut = 6, fin = 8)
        assertEquals(225.0, r.economiesEur, 0.01)
        assertEquals(3, r.mois.size)
    }

    @Test
    fun `production nulle ne provoque pas de division par zero`() {
        val r = CalculEconomies.calculer(List(12) { 0.0 }, conso300, 0.25)
        assertEquals(0.0, r.tauxAutoconsommationPourcent, 0.0)
        assertEquals(0.0, r.economiesEur, 0.0)
    }

    @Test
    fun `prix du kWh nul est refuse`() {
        assertFailsWith<IllegalArgumentException> { CalculEconomies.calculer(prod500, conso300, 0.0) }
    }
}