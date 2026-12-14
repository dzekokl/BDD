# Schema 2 — alignement sur le MCD v5.1

Le front reflète désormais le MCD (`MCD_Activites_v5_1.cdm`). `store.js` reste la seule couche de données ; l'API PHP la remplacera.

## Entités côté app
- **Etudiant** (registre, CNE unique, email unique) — pages « Registre des étudiants » / fiche étudiant (portail Vie Étudiante).
- **Adhesion** (club ↔ étudiant, fonction, dates), **Mandat_club** (bureau ≤ 7, postes uniques, historique), **Mandat_ADE** (historique).
- **Participer** (présences nominatives, import par CNE), **Prix**, **Document** (versionné ; autorisation générée à la validation).
- **Budget_ADE** (enveloppe par semestre), **Salle** (bâtiment, équipements, disponibilité), **Journal_audit**, **Profil ADE**.
- Activité : date de fin (multi-jours → une réservation par jour), objectifs, public, intervenants.
- Bilan : `resume` obligatoire, `difficultes` (remplace « recommandations »).
- Club : plus de `filiere` ; email et logo ajoutés.

## Règles appliquées (à reprendre en PHP / SQL)
- Un étudiant ne peut pas être à la fois dans un club (adhésion ou bureau) et à l'ADE.
- Un compte club/ADE doit être lié à un étudiant de même email ; un seul compte par étudiant.
- Un rôle par personne ; email, CNE, code salle, code rôle uniques.
- Présences : activités validées/archivées du club, date ≤ aujourd'hui.

## Tests
`node tests/store_v2.test.js` (108) et `python3 tests/t_*.py` (serveur statique sur :8765).

Limites : tout est côté navigateur (localStorage/IndexedDB), hachage de démonstration, aucun email envoyé.
