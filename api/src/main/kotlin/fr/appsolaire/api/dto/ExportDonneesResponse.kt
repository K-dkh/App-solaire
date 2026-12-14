package fr.appsolaire.api.dto

import java.time.Instant
import java.time.LocalDate

/** FCT-06 : export des données personnelles (droit d'accès RGPD). Le mot de passe n'en fait jamais partie. */
data class ExportDonneesResponse(
    val exportedAt: Instant,
    val account: ExportCompte,
    val installations: List<ExportInstallation>
)

data class ExportCompte(
    val id: Long,
    val email: String,
    val nom: String,
    val prenom: String,
    val role: String,
    val gdprConsent: Boolean,
    val consentDate: Instant,
    val createdAt: Instant
)

data class ExportInstallation(
    val id: Long,
    val name: String,
    val latitude: Double,
    val longitude: Double,
    val panelType: String,
    val panelCount: Int,
    val peakPowerWc: Double,
    val surfaceM2: Double,
    val orientation: String,
    val tiltDeg: Int,
    val createdAt: Instant,
    val totalCostEur: Double?,
    val subsidiesEur: Double?,
    val kwhPriceEur: Double?,
    /** 12 valeurs saisies par l'utilisateur, ou null s'il n'a rien saisi. */
    val monthlyConsumptionKwh: List<Double>?,
    /** Météo saisie à la main par l'utilisateur. */
    val manualWeather: List<ExportMeteoManuelle>
)

data class ExportMeteoManuelle(
    val date: LocalDate,
    val sunshineKwhM2: Double,
    val cloudCoverPercent: Double?,
    val temperatureMaxC: Double?,
    val temperatureMinC: Double?
)