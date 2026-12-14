package fr.appsolaire.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import jakarta.persistence.UniqueConstraint
import java.time.Instant
import java.time.LocalDate
import org.hibernate.annotations.ColumnDefault

/** Prévision météo d'un jour pour une installation (FCT-20, FCT-21). */
@Entity
@Table(
    name = "meteo_jours",
    uniqueConstraints = [UniqueConstraint(columnNames = ["installation_id", "jour"])]
)
class MeteoJour(

    @Column(name = "installation_id", nullable = false)
    val installationId: Long = 0,

    /** Position pour laquelle la prévision a été récupérée (si l'installation déménage, on ne réutilise pas). */
    @Column(nullable = false)
    val latitude: Double = 0.0,

    @Column(nullable = false)
    val longitude: Double = 0.0,

    @Column(nullable = false)
    val jour: LocalDate = LocalDate.now(),

    @Column(name = "ensoleillement_kwh_m2", nullable = false)
    val ensoleillementKwhM2: Double = 0.0,

    @Column(name = "couverture_nuageuse_pct")
    val couvertureNuageusePourcent: Double? = null,

    @Column(name = "temperature_max_c")
    val temperatureMaxC: Double? = null,

    @Column(name = "temperature_min_c")
    val temperatureMinC: Double? = null,
    /** true si la valeur a été saisie par l'utilisateur (prioritaire sur Open-Meteo). */
    @Column(name = "manuelle", nullable = false)
    @ColumnDefault("false")
    val manuelle: Boolean = false,

    @Column(name = "maj_le", nullable = false)
    val majLe: Instant = Instant.now(),

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
)
