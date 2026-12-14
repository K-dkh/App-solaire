package fr.appsolaire.api.controller

import fr.appsolaire.api.dto.ExportDonneesResponse
import fr.appsolaire.api.service.ExportService
import org.springframework.http.HttpHeaders
import org.springframework.http.ResponseEntity
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

/** FCT-06 : téléchargement des données personnelles du compte connecté. */
@RestController
@RequestMapping("/api/v1/utilisateurs/me")
class ExportController(
    private val exportService: ExportService
) {

    @GetMapping("/export")
    fun exporter(@AuthenticationPrincipal userId: Long): ResponseEntity<ExportDonneesResponse> =
        ResponseEntity.ok()
            .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"mes-donnees-app-solaire.json\"")
            .body(exportService.exporter(userId))
}