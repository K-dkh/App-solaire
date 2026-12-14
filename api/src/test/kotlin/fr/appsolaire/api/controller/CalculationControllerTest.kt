package fr.appsolaire.api.controller

import fr.appsolaire.api.service.ProductionMois
import fr.appsolaire.api.service.ProductionPvgis
import fr.appsolaire.api.service.PvgisService
import org.junit.jupiter.api.Test
import org.mockito.ArgumentMatchers.anyDouble
import org.mockito.ArgumentMatchers.anyInt
import org.mockito.Mockito.`when`
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.test.context.SpringBootTest
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.http.MediaType
import org.springframework.test.context.bean.override.mockito.MockitoBean
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.header
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

/** POST /api/v1/calculations: the contract expected by the dashboard of the app (front/src/services/api.ts). */
@SpringBootTest
@AutoConfigureMockMvc
class CalculationControllerTest {

    @Autowired
    lateinit var mockMvc: MockMvc

    @MockitoBean
    lateinit var pvgisService: PvgisService

    // Body built by toCalculationRequest() in the app.
    private val body = """
        {
          "latitude": 43.95, "longitude": 4.81,
          "panelType": "monocrystalline", "panelCount": 10,
          "peakPowerWc": 4000, "surfaceM2": 19,
          "azimuthDeg": 180, "tiltDeg": 30,
          "costEur": 8900, "subsidiesEur": 0, "electricityPriceEurPerKwh": 0.22
        }
    """.trimIndent()

    @Test
    fun `answers without a token with the fields read by the app`() {
        `when`(pvgisService.production(anyDouble(), anyDouble(), anyDouble(), anyInt(), anyInt()))
            .thenReturn(ProductionPvgis((1..12).map { ProductionMois(it, 400.0) }, 4800.0))

        mockMvc.perform(post("/api/v1/calculations").contentType(MediaType.APPLICATION_JSON).content(body))
            .andExpect(status().isOk)
            .andExpect(jsonPath("$.yieldPct").value(21.05))
            .andExpect(jsonPath("$.annualProductionKwh").value(4800.0))
            .andExpect(jsonPath("$.annualSavingsEur").isNumber)
            .andExpect(jsonPath("$.paybackYears").isNumber)
            .andExpect(jsonPath("$.monthly.length()").value(12))
            .andExpect(jsonPath("$.missing").isEmpty)
    }

    @Test
    fun `invalid parameters give a 400 with the field in error`() {
        mockMvc.perform(
            post("/api/v1/calculations").contentType(MediaType.APPLICATION_JSON)
                .content(body.replace("\"surfaceM2\": 19", "\"surfaceM2\": 0"))
        )
            .andExpect(status().isBadRequest)
            .andExpect(jsonPath("$.fieldErrors.surfaceM2").exists())
    }

    @Test
    fun `the web app origin is allowed by CORS`() {
        mockMvc.perform(
            options("/api/v1/calculations")
                .header("Origin", "http://localhost:8081")
                .header("Access-Control-Request-Method", "POST")
                .header("Access-Control-Request-Headers", "content-type")
        )
            .andExpect(status().isOk)
            .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:8081"))
    }
}
