# Diet6 XML Migrator

Module d'extraction, de normalisation et de réconciliation de sauvegardes XML issues de l'ancien logiciel **Diet6**, isolé depuis **Dietabil** (application desktop *local-first* pour diététiciens).

## Périmètre du dépôt

Ce dépôt contient **uniquement** la logique pure de parsing et de transformation (`src/parser.js`), sans accès base de données, sans API système de fichiers ni couche d'interface :

- **Patients & dossiers cliniques** : extraction des fiches (`CL_Client`), statuts (`actif`, `inactif`, `archive`), antécédents médicaux, journées types (`JT`) et grossesses (`CL_Grossesse`) avec filtrage des dates sentinelles (`1900-01-01`, `0001-01-01`).
- **Consultations & mesures** : normalisation des dates, calcul d'IMC, séparation passé/futur et détection heuristique des unités (`%` vs `kg`) sur les masses corporelles.
- **Corrélation multi-fichiers** : rapprochement des identifiants (`MyID` / `PatientID` / `ID`) entre les exports patients, l'agenda (`CL_Planning`), la comptabilité (`MesFrais`, `MesHorsCA`, `MesCharges`) et les rations (`CL_TablePatient`).

## Installation et exécution des tests

Prérequis : Node.js >= 18.

```bash
npm install
npm test
```
