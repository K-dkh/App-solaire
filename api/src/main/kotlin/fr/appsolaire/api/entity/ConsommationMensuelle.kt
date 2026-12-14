package fr.appsolaire.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import jakarta.persistence.UniqueConstraint

/** Consommation saisie (kWh) pour un mois d'une installation. */
@Entity
@Table(
    name = "consommations_mensuelles",
    uniqueConstraints = [UniqueConstraint(columnNames = ["installation_id", "mois"])]
)
class ConsommationMensuelle(

    @Column(name = "installation_id", nullable = false)
    val installationId: Long = 0,

    @Column(nullable = false)
    val mois: Int = 1,

    @Column(nullable = false)
    val kwh: Double = 0.0,

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
)