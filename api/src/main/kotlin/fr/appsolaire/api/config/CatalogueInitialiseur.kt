package fr.appsolaire.api.config

import fr.appsolaire.api.entity.TypePanneau
import fr.appsolaire.api.repository.TypePanneauRepository
import org.springframework.boot.ApplicationArguments
import org.springframework.boot.ApplicationRunner
import org.springframework.stereotype.Component

/** Crée les types de départ au premier lancement (table vide). */
@Component
class CatalogueInitialiseur(
    private val repository: TypePanneauRepository
) : ApplicationRunner {

    override fun run(args: ApplicationArguments) {
        if (repository.count() > 0) return
        repository.saveAll(
            listOf(
                TypePanneau("monocrystalline", "Monocristallin", "Rendement élevé, bon en faible lumière", 20.0),
                TypePanneau("polycrystalline", "Polycristallin", "Bon rapport qualité/prix", 16.0),
                TypePanneau("thin-film", "Couche mince", "Léger et flexible, rendement plus faible", 11.0)
            )
        )
    }
}