# Compte rendu de réunion n°6

- **Projet :** App-solaire, application de calcul de rendement solaire
- **UCE :** Processus du développement logiciel (Master ILSEN, S1)
- **Date :** 10/12/2026
- **Type :** Séance de TP, Sprint 4 (sprint final), démo finale au Product Owner
- **Participants :** Sheinez, Malikath, Dédé, Téo
- **Rédacteur :** Téo

---

## 1. Suivi des actions du compte rendu n°5

- [x] Réviser l'ADR-006 après la décision sur les données : l'ADR-006 est maintenu pour les données des installations et complété par l'ADR-008 pour les comptes
- [x] Définir le contrat de l'API pour la connexion et les installations
- [x] Préparer la présentation finale et la rétrospective

## 2. Travail réalisé pendant le Sprint 4

### 2.1 Application (front)

- Écrans de connexion, d'inscription et de mot de passe oublié, avec la validation des champs et le client API des comptes ([PR #60](https://github.com/K-dkh/App-solaire/pull/60)) : FCT-01, FCT-02 et FCT-03.
- Modification d'une installation depuis sa fiche ([PR #52](https://github.com/K-dkh/App-solaire/pull/52)) : FCT-13.
- Correction du formulaire vide quand l'écran de saisie est ouvert au démarrage ([#43](https://github.com/K-dkh/App-solaire/issues/43)).
- Envoi de l'installation à l'API à l'enregistrement, avec l'affichage des erreurs renvoyées par l'API : FCT-07, FCT-08 et FCT-10.

### 2.2 API

- Refus des aides plus élevées que le coût de l'installation, et calcul de l'investissement net (FCT-10).
- Authentification, création des installations, prévision de production et suppression du compte.

### 2.3 Tests

- Nouveaux tests du front pour les écrans de compte, le client API des comptes et la modification d'une installation.
- Sur `main` à la fin de la séance : **196 tests** automatisés du front, tous au vert, et une couverture d'environ **98 %** des lignes.
- Les tests de l'API ne sont toujours pas lancés par la CI ([#45](https://github.com/K-dkh/App-solaire/issues/45)).

### 2.4 Gestion de projet

- Le projet a été recalé sur **15 h par personne** : 5 séances de travail de 3 h, soit 60 h pour l'équipe. Le total prévu à la fin du projet est de **45 h**, soit environ 11 h par personne ([liste des fonctionnalités](../CahierDesCharges/liste-fonctionnalites.md)).
- Rédaction de l'[ADR-008](../ArchitectureDecisionRecords/ADR-App-solaire.md) : comptes sur le serveur limités à l'identité et à l'abonnement. Les données des installations restent sur l'appareil (ADR-006).
- Préparation de la présentation finale.

## 3. Échanges avec le PO

- **Propositions du compte rendu n°5 :** le PO est d'accord avec l'ensemble : Sprint 4 comme sprint final, connexion sécurisée avec ses critères de sécurité, révision de l'ADR-006 et retour des tickets non prioritaires dans le backlog.
- **Démo du Sprint 4 :** ce qui avait été proposé a été implémenté. Le PO a validé la démo.

## 4. Décisions prises

- **Le Sprint 4 est clôturé.** C'est le dernier sprint du projet.
- Les tickets restés dans le backlog sont présentés comme perspectives lors de la présentation finale.

## 5. Points du compte rendu n°5

| Point | Réponse |
|---|---|
| Date du Sprint 4 | 10/12/2026 |
| Données sur le serveur | Les installations restent sur l'appareil (ADR-006). Seuls l'identité et l'abonnement sont sur le serveur (ADR-008). |
| Plafond de 15 h | Respecté : 45 h prévues pour l'équipe, soit environ 11 h par personne. |

## 6. Prochaines étapes

- [ ] Finir de relier l'application à l'API : comptes, installations et finances ([#50](https://github.com/K-dkh/App-solaire/issues/50))
- [ ] Lancer les tests de l'API dans la CI ([#45](https://github.com/K-dkh/App-solaire/issues/45))
- [ ] Présentation finale de 10 minutes et rendu ([#48](https://github.com/K-dkh/App-solaire/issues/48))
