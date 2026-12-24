# Module 6 : Documents, bilan et statistiques

Backend PHP (PDO, requêtes préparées) pour : pages imprimables, conservation des documents avec versions,
bilan d'activité (photos, prix), clôture, archives et indicateurs du tableau de bord.
Tables utilisées (déjà dans `api/sql/schema.sql`) : `Document`, `Bilan`, `Prix`, `Photo`, `Activite`, `Organiser`, `Club`, `Reserver`, `Salle`.
**Aucune table à ajouter.**

## 1. Fichiers ajoutés

| Fichier | Rôle |
|---|---|
| `api/src/acces.php` | Droits : qui peut lire / écrire quelle activité, clubs visibles, année universitaire |
| `api/src/documents.php` | Pages HTML imprimables (demande, affiche, bilan) + enregistrement des versions dans `Document` |
| `api/src/bilan.php` | Saisie / correction du bilan, prix, photos, clôture de l'activité |
| `api/src/indicateurs.php` | Archives et indicateurs du tableau de bord |
| `api/public/bilan.php` | `GET` lire un bilan, `POST` enregistrer / corriger / clôturer |
| `api/public/photo.php` | `GET` afficher une photo, `POST` ajouter ou supprimer |
| `api/public/documents.php` | `GET` liste des versions, `POST` générer et conserver l'affiche ou le rapport de bilan |
| `api/public/print.php` | Pages imprimables à ouvrir dans le navigateur |
| `api/public/archives.php` | `GET` dossiers clôturés (filtres club / année) |
| `api/public/stats.php` | `GET` chiffres du tableau de bord |
| `api/tests/test_membre6.php` | 54 tests automatiques |

Modifié : `api/config/config.example.php` (3 options ajoutées) et `.gitignore` (dossier `storage/`).

## 2. Mise en route

1. Importer `api/sql/schema.sql` (script unique avec les données de démonstration).
2. Copier `api/config/config.example.php` en `api/config/config.php` (non versionné) et renseigner la base.
3. Options du module 6 dans `config.php` :
   - `photos_dir` : dossier des photos (hors dossier public).
   - `bilan_avant_fin_autorise` : `true` = on peut saisir le bilan avant la date de fin (utile pour la démonstration) ; `false` = seulement après l'activité. Si la clé est absente, la valeur par défaut est `false`.
   - `bilan_photo_obligatoire` : `true` = au moins une photo exigée avant de clôturer.
4. Test : `php api/tests/test_membre6.php` (le test modifie la base : réimporter `schema.sql` avant de le relancer).

## 3. Les endpoints (réponses JSON `{ "ok": true, ... }` ou `{ "ok": false, "error": "..." }`)

Tous exigent une connexion. Les `POST` exigent le jeton CSRF (champ `csrf` ou en-tête `X-CSRF-Token`), obtenu par `me.php` ou `login.php`.

**Lire un bilan** : `GET bilan.php?id_activite=10`
→ `activite`, `bilan` (ou `null`), `photos[]` (avec `url`), `prix[]`, `presences`, `documents[]`, `peut_modifier`.

**Enregistrer / corriger le bilan** : `POST bilan.php` (JSON)
```json
{ "csrf": "...", "id_activite": 10, "resume": "Atelier réussi...", "points_forts": "...",
  "difficultes": "...", "nb_participants_reel": 24, "nb_invites": 2, "budget_reel": 480.5,
  "prix": [ { "intitule": "Meilleur projet", "rang": 1, "laureat": "Équipe A", "montant": 300 } ],
  "cloturer": true }
```
En cas d'erreur de saisie : `{ "ok": false, "errors": { "resume": "...", "budget_reel": "..." } }` (messages à afficher près des champs).
Chaque enregistrement conserve aussi une nouvelle version du rapport de bilan (`Document`, type `BILAN`).

**Photos** : `POST photo.php` en `multipart/form-data` avec `csrf`, `id_activite`, `legende`, `photo` (JPEG, PNG ou WebP, 5 Mo max). Suppression : `POST` JSON `{ "action": "supprimer", "id_photo": 3, "csrf": "..." }`. Affichage : `<img src="api/public/photo.php?id_photo=3">`.

**Documents** : `GET documents.php?id_activite=10` (toutes les versions, `derniere_version` = true pour la plus récente) ; `POST documents.php` `{ "id_activite": 10, "type": "AFFICHE" }` crée une NOUVELLE version, l'ancienne reste consultable via `document.php?id_document=N`.

**Impression** : ouvrir `print.php?type=demande|affiche|bilan&id_activite=10` ; le bouton « Imprimer » et les éléments de navigation sont masqués par la feuille de style d'impression.

**Archives** : `GET archives.php?id_club=2&annee=2026-2027` → `archives[]`, `annees[]`, `clubs[]` (valeurs pour remplir les filtres).

**Tableau de bord** : `GET stats.php` (filtres facultatifs `id_club`, `annee`) → `totaux`, `par_club[]`, `par_annee[]`.

## 4. Règles métier

- **Qui peut quoi** : le bilan, les photos et l'affiche sont réservés au président ou vice-président d'un club organisateur. La lecture est ouverte au personnel (ADE, responsable, RVE, SG), aux parrains et aux dirigeants des clubs concernés. Les archives et chiffres sont limités aux clubs de l'acteur (sauf le personnel).
- **Bilan** : un seul par activité ; le corriger met à jour la même ligne. Il exige une activité `ACCEPTEE` (ou déjà `CLOTUREE`).
- **Clôture** : `ACCEPTEE` → `CLOTUREE`, tracée dans `Validation` (comme `changerStatut`) et notifiée au responsable et au RVE. Une double clôture ne crée qu'une seule trace. *Note pour le membre 4 : `changerStatut()` ne gère pas ce dernier passage ; il est fait par `m6_cloturer_dans_transaction()` dans `api/src/bilan.php`, sur le même modèle (transaction, ligne verrouillée, trace dans `Validation`).*
- **Versions** : numéro calculé par (activité, type) sous verrou ; la contrainte `uq_document_version` protège aussi.
- **Activité « réalisée »** : clôturée, ou acceptée dont la date de fin est passée.
- **Pas de doublon dans les totaux** : les documents, photos et clubs ne sont jamais joints aux activités pour compter ; on utilise des sous-requêtes et `COUNT(DISTINCT ...)`.
- **Prix** : table `Prix` (saisis avec le bilan) ; le tableau de bord donne leur nombre et leur montant total. Budgets : `Activite.budget_prevu`, `Bilan.budget_reel`, `Activite.subvention_accordee`.
- **Sécurité** : requêtes préparées, CSRF, sorties HTML échappées, photos vérifiées sur leur contenu, stockées hors du dossier public et servies après contrôle des droits.

## 5. Correspondance avec le front (pour le câblage)

| Écran / fonction du front (`js/store.js`, `js/views/`) | Endpoint |
|---|---|
| `N7SL.requests.submitBilan` (`depot-bilan-photos`) | `POST bilan.php` + `POST photo.php` |
| `bilans-presences` (liste et gestion) | `GET bilan.php`, `GET documents.php` |
| `historique-archives`, `details-bilan-activite` | `GET archives.php`, `GET bilan.php` |
| `N7SL.stats` (tableau de bord) | `GET stats.php` |
| Bouton « Imprimer fiche » / affiche | `print.php?type=...` ou `POST documents.php` |

Non couvert par ce module : le pointage nominatif des présences (table `Participer`, import CSV) ; seuls les totaux déjà présents en base sont affichés.

## 6. Scénario de démonstration (module 6)

1. Se connecter avec `s.elidrissi@enset-media.ac.ma` (vice-présidente du club Info & IA), mot de passe `Demo@2026`.
2. Ouvrir l'affiche de l'atelier (activité 10) : `print.php?type=affiche&id_activite=10`, puis la conserver (`POST documents.php`) : version 1 ; la régénérer : version 2, la première reste consultable.
3. Saisir le bilan : 24 participants réels, budget réel, résumé, puis clôturer.
4. Se connecter comme RVE (`rve@enset-media.ac.ma`) : retrouver l'atelier dans les archives (`archives.php`) ; il n'est compté qu'une fois dans `stats.php`.
