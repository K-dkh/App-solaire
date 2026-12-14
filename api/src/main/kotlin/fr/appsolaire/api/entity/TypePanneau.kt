package fr.appsolaire.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table

/** FCT-11 / FCT-51 : type de panneau proposé à la création d'une installation. */
@Entity
@Table(name = "types_panneaux")
class TypePanneau(

    /** Valeur stockée dans `installations.type_panneau` (ex. "monocrystalline"). */
    @Column(nullable = false, unique = true, length = 50)
    var code: String = "",

    @Column(nullable = false, length = 100)
    var libelle: String = "",

    @Column(length = 500)
    var description: String? = null,

    @Column(name = "rendement_typique_pct")
    var rendementTypiquePourcent: Double? = null,

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
)