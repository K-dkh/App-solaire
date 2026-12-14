package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.CalculationRequest
import fr.appsolaire.api.dto.CalculationResponse
import fr.appsolaire.api.service.CalculationService
import jakarta.validation.Valid
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

/**
 * Stateless calculation route used by the dashboard of the app (ADR-006).
 * Public: it receives no personal data and stores nothing.
 */
@RestController
@RequestMapping("/api/v1/calculations")
class CalculationController(private val calculationService: CalculationService) {

    @PostMapping
    fun calculate(@Valid @RequestBody request: CalculationRequest): CalculationResponse =
        calculationService.calculate(request)
}
