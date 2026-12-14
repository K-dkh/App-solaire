package fr.appsolaire.api.entity

import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Table
import java.time.Instant

/** FCT-03 : jeton de réinitialisation. Seule l'empreinte (SHA-256) est stockée, jamais le jeton lui-même. */
@Entity
@Table(name = "jetons_reinitialisation")
class JetonReinitialisation(

    @Column(name = "utilisateur_id", nullable = false)
    val utilisateurId: Long = 0,

    @Column(name = "token_hash", nullable = false, unique = true, length = 64)
    val tokenHash: String = "",

    @Column(name = "expire_le", nullable = false)
    val expireLe: Instant = Instant.now(),

    @Column(name = "cree_le", nullable = false)
    val creeLe: Instant = Instant.now(),

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    val id: Long? = null
)