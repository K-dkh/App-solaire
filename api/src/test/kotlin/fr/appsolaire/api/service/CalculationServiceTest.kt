package fr.appsolaire.api.service

import fr.appsolaire.api.dto.CalculationRequest
import org.junit.jupiter.api.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlin.test.assertTrue

class CalculationServiceTest {

    /** PVGIS stand-in: 400 kWh every month (4800 kWh a year) and records the parameters it received. */
    private class FakePvgis(private val down: Boolean = false) : PvgisService() {
        var lastTilt: Int? = null
        var lastAspect: Int? = null

        override fun production(latitude: Double, longitude: Double, peakPowerWc: Double, tiltDeg: Int, aspect: Int): ProductionPvgis {
            if (down) throw IllegalStateException("PVGIS down")
            lastTilt = tiltDeg
            lastAspect = aspect
            return ProductionPvgis((1..12).map { ProductionMois(it, 400.0) }, 4800.0)
        }
    }

    private fun request(
        costEur: Double? = 8900.0,
        subsidiesEur: Double? = 0.0,
        price: Double? = 0.22,
        azimuthDeg: Double? = 180.0,
        tiltDeg: Double = 30.0
    ) = CalculationRequest(
        latitude = 43.95, longitude = 4.81,
        peakPowerWc = 4000.0, surfaceM2 = 19.0,
        azimuthDeg = azimuthDeg, tiltDeg = tiltDeg,
        costEur = costEur, subsidiesEur = subsidiesEur, electricityPriceEurPerKwh = price
    )

    @Test
    fun `computes yield, production, savings and payback`() {
        val result = CalculationService(FakePvgis()).calculate(request())

        assertEquals(21.05, result.yieldPct)
        assertEquals(4800.0, result.annualProductionKwh)
        // Savings use the consumption simulated for a household of 2 people.
        val expectedSavings = CalculEconomies.calculer(
            List(12) { 400.0 }, ConsommationService.profilSimule(2), 0.22
        ).economiesEur
        assertEquals(expectedSavings, result.annualSavingsEur)
        assertEquals(12, result.monthly.size)
        assertEquals(expectedSavings, result.monthly.sumOf { it.savingsEur!! }, 0.05)
        val payback = assertNotNull(result.paybackYears)
        assertEquals(8900.0 / expectedSavings, payback, 1.0 / 12)
        assertTrue(result.missing.isEmpty())
    }

    @Test
    fun `subsidies are deducted from the cost`() {
        val result = CalculationService(FakePvgis()).calculate(request(costEur = 8900.0, subsidiesEur = 1000.0))
        assertEquals(7900.0, result.netCostEur)
    }

    @Test
    fun `subsidies above the cost mean the installation is already paid back`() {
        val result = CalculationService(FakePvgis()).calculate(request(costEur = 1000.0, subsidiesEur = 2000.0))
        assertEquals(0.0, result.netCostEur)
        assertEquals(0.0, result.paybackYears)
        assertEquals("Déjà rentabilisé", result.paybackLabel)
    }

    @Test
    fun `without a kWh price, savings and payback are null and finances are reported missing`() {
        val result = CalculationService(FakePvgis()).calculate(request(price = null))
        assertEquals(4800.0, result.annualProductionKwh)
        assertNull(result.annualSavingsEur)
        assertNull(result.paybackYears)
        assertEquals(listOf("finances"), result.missing)
    }

    @Test
    fun `when PVGIS is down the yield is still returned`() {
        val result = CalculationService(FakePvgis(down = true)).calculate(request())
        assertEquals(21.05, result.yieldPct)
        assertNull(result.annualProductionKwh)
        assertNull(result.annualSavingsEur)
        assertNull(result.paybackYears)
        assertTrue(result.monthly.isEmpty())
        assertEquals(listOf("production"), result.missing)
    }

    @Test
    fun `tilt is rounded and the azimuth is converted to the PVGIS aspect`() {
        val pvgis = FakePvgis()
        CalculationService(pvgis).calculate(request(azimuthDeg = 135.0, tiltDeg = 29.6))
        assertEquals(30, pvgis.lastTilt)
        assertEquals(-45, pvgis.lastAspect)
    }

    @Test
    fun `pvgisAspect maps the compass points`() {
        assertEquals(0, CalculationService.pvgisAspect(180.0))
        assertEquals(-90, CalculationService.pvgisAspect(90.0))
        assertEquals(90, CalculationService.pvgisAspect(270.0))
        assertEquals(180, CalculationService.pvgisAspect(0.0))
        assertEquals(45, CalculationService.pvgisAspect(225.0))
        assertEquals(180, CalculationService.pvgisAspect(360.0))
    }
}
