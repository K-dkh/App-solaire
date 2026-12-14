package fr.appsolaire.api.repository

import fr.appsolaire.api.entity.TypePanneau
import org.springframework.data.jpa.repository.JpaRepository

interface TypePanneauRepository : JpaRepository<TypePanneau, Long> {

    fun findAllByOrderByLibelle(): List<TypePanneau>

    fun findByCode(code: String): TypePanneau?

    fun existsByCode(code: String): Boolean
}