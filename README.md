# BDD — Connexion et droits d’accès

## Démarrage local

1. Utiliser PHP 8.2 avec pdo_mysql et curl. Dans une instance MySQL ou MariaDB de test vide, importer en UTF-8, dans l’ordre, `api/sql/01_structure.sql` (tables, règles, données de référence) puis `api/sql/02_demo_data.sql` (jeu de démonstration, mots de passe hachés ; peut être relancé pour remettre la démo à zéro). `api/sql/schema.sql` regroupe les deux en un seul fichier (généré par `api/sql/build_schema.sh`). Attention, la structure supprime les tables existantes de n7sl.
2. Copier api/config/config.example.php vers api/config/config.php et renseigner le port et les identifiants d’un utilisateur limité à SELECT, INSERT, UPDATE et DELETE sur n7sl. Ne jamais publier ce fichier.
3. À la racine, lancer `php -S 127.0.0.1:8319 router.php`. Le routeur est indispensable au contrôle des pages HTML et au filtrage des fichiers privés. Ne pas exposer la racine via un serveur statique.
4. Ouvrir [la connexion](http://127.0.0.1:8319/auth.html). Les boutons remplissent des comptes de démonstration uniquement. Mot de passe de test commun `Demo@2026`. Ne pas utiliser ces données en production.

| Compte @enset-media.ac.ma | Rôle | Espace après connexion |
|---|---|---|
| y.bennani | Président de club (PRESIDENT_OU_VICE) | club.html |
| s.elamrani | Marraine / parrain (PARRAIN) | parrain.html |
| ade | Bureau ADE | ade.html |
| rve | Responsable de la Vie Estudiantine (RVE) : boîte d'activités | vie-etudiante.html |
| admin | Vice-Direction Vie Étudiante, Entrepreneuriat et Inclusion (code ADMINISTRATION) | direction.html |
| sg | Secrétariat général | direction.html |

Le site s'ouvre sur une **page d'accueil** (`index.html` : présentation, parcours d'une activité, prochaines activités, connexion). Il n'y a plus de page « Portails » : après connexion, chacun arrive directement dans l'espace de son rôle.

## Pages publiques et agenda

- `public.html` : agenda public avec bascule **Liste / Calendrier** (grille mensuelle, navigation par mois, filtres et recherche partagés), onglets « À venir » et « Réalisés » en vue liste ; chaque carte ou pastille renvoie à la fiche de l'événement.
- `evenement.html?ref=ACT-AAAA-NNN` : fiche publique d'un événement accepté ou clôturé (description, objectifs, intervenants, lieu, clubs, ajout à l'agenda `.ics`, et après clôture : bilan et prix décernés). API : `api/public/evenement_public.php`. Jamais exposés : budget, subvention, logistique, motifs de refus, présences nominatives, montants des prix.
- Vue « Agenda global » dans les espaces club et parrain (toutes les activités acceptées, filtre par club, onglet « Réalisées »).

## Circuit de validation d'une activité

Tout le circuit est numérique ; chaque décision est une ligne datée de `Validation`.

1. **Club** : le bureau propose l'activité (salle souhaitée, affiche, budget).
2. **Marraine / parrain** : avis (refus avec motif).
3. **ADE** : informée, vérifie les ressources, accorde subvention et matériel.
4. **Vice-Direction Vie Étudiante, Entrepreneuriat et Inclusion** (« responsable administratif ») : accorde chaque élément de matériel demandé et confirme ou affecte la salle (`EN_ATTENTE_ADMINISTRATION`).
5. **Responsable de la Vie Estudiantine** : ne voit que les dossiers déjà acceptés par la Vice-Direction (`EN_ATTENTE_RESPONSABLE`) ; elle a le dernier mot : elle accepte ou refuse avec motif, et n'envoie le dossier au SG que si la logistique est requise.
6. **Secrétariat général** : visa seulement si la logistique est requise (`EN_ATTENTE_SG`).

Un événement organisé par l'ADE saute les étapes 2 et 3 et part directement à la Vice-Direction. Le code de rôle SQL `ADMINISTRATION` désigne la Vice-Direction (nom conservé pour ne pas casser le schéma). Étape `CONTROLE_RESPONSABLE` (id 6, ordre 5) ; statuts `EN_ATTENTE_RESPONSABLE` et `REFUSEE_RESPONSABLE`.

## Intégration des modules

Le schéma regroupe compte et personne dans Personne. id_compte reprend id_personne. Les rôles sont recalculés à chaque requête à partir des mandats, parrainages et fonctions administratives. Le premier rôle détermine le portail. Les comptes sans rôle disponible sont refusés.

Exemple pour une action dans api/public qui exige le rôle de parrain

```php
<?php
require_once __DIR__ . '/../src/auth.php';
$actor = require_role('PARRAIN');
$pdo = db();
$personne = $actor['id_personne'];
// Vérifier aussi que le club du dossier appartient à $actor['clubs_parraines'].
// Pour une écriture, vérifier le jeton CSRF avant de modifier les données.
```

Utiliser require_login() pour toute personne connectée. Les API renvoient 401 sans session et 403 pour un rôle interdit. Le formulaire utilise login.php et la déconnexion utilise logout.php en POST. me.php restitue le profil et le jeton CSRF.

Les vues métier locales du prototype, dont la réinitialisation du mot de passe, restent indépendantes de MySQL. Le guide README_PHP_DB.md est une proposition antérieure au schéma actuel.

## Tests

Avec le serveur lancé et la base de démonstration, exécuter dans un autre terminal

```sh
php api/tests/test_auth.php
php api/tests/test_workflow.php
```

Le premier test vérifie les refus, les cinq profils, la date de connexion et la fermeture de session. Le second modifie les dossiers de test.

## Sécurité des comptes

- **Verrouillage** : 5 mots de passe erronés d'affilée verrouillent le compte 15 minutes (les mots de passe corrects sont refusés pendant ce temps ; une réinitialisation par lien ou par le RVE lève le verrou).
- **Limitation par adresse IP** : 20 échecs de connexion par 10 minutes, 5 demandes de réinitialisation par 15 minutes. Le serveur ignore `X-Forwarded-For` ; derrière un reverse proxy, adapter `client_ip()` dans `api/src/auth.php`.
- **Mot de passe oublié** : lien à usage unique valable 30 minutes (seul le hash SHA-256 du jeton est stocké). Dans `config.php`, `mail.mode = 'log'` écrit le lien dans `storage/mails.log` (développement) ; `'mail'` utilise la fonction `mail()` de PHP (SMTP à configurer). Renseigner `mail.base_url` avec l'adresse publique du site.
- **Mot de passe temporaire** (compte créé ou réinitialisé par le RVE) : toute l'API, sauf changement de mot de passe, déconnexion, `me.php` et `snapshot.php`, répond 403 tant qu'il n'est pas changé.
- **Déconnexion** protégée par le jeton CSRF.
- Les événements sensibles (verrouillage, changement, demande et réinitialisation) sont écrits dans `Journal_audit`.


## Calendrier public, blocage de créneaux, CSS local, CI

- **Agenda public** : `api/public/calendrier_public.php` (GET, sans connexion) ne renvoie que les activités ACCEPTEE non terminées, sans budget, e-mail ni logistique. `public.html` l'affiche.
- **Blocage de créneaux** (Vice-Direction) : table `Creneau_bloque`, actions `bloquer` / `debloquer` de `gestion_salles.php`. Un créneau bloqué refuse toute confirmation, affectation ou acceptation finale sur la salle.
- **Jeu de démonstration** : `api/sql/02_demo_data.sql` (mots de passe bcrypt, relançable pour réinitialiser). Après modification de l'un des deux fichiers SQL, lancer `sh api/sql/build_schema.sh` pour régénérer `schema.sql`. Les boutons d'accès rapide de `auth.html` restent actifs.
- **CSS et polices en local** : plus aucun CDN. `css/tailwind.css` est versionné ; pour le régénérer : `npm ci && npm run build:css`. Polices et icônes dans `assets/fonts/` (licence OFL).
- **Courriels** : le mode `log` suffit (aucun SMTP requis). Les liens de réinitialisation sont écrits dans `storage/mails.log` ; en pratique, le RVE peut réinitialiser un mot de passe.
- **CI** : `.github/workflows/ci.yml` (lint PHP, cohérence de `schema.sql`, 4 suites PHP, scénarios Playwright, build CSS reproductible).

## Démonstration automatisée

`api/tests/demo/demo.py` pilote la vraie application, pas à pas, pour une présentation : le président du GDG crée une activité, la marraine, l'ADE, la Vice-Direction (matériel, salle confirmée) et la Responsable de la Vie Estudiantine la valident, elle apparaît au calendrier public, puis une insertion SQL qui viole une règle est refusée par un trigger. Un bandeau explique chaque étape et un panneau affiche la base en direct. Prérequis : serveur lancé, base chargée avec `schema.sql` puis `04_clubs_enset.sql` (à recharger avant chaque passage), `pip install playwright && playwright install chromium`.

```
python3 api/tests/demo/demo.py                  # fenêtre visible, rythme de présentation (~100 s)
python3 api/tests/demo/demo.py --record demo/   # enregistre aussi une vidéo de secours
python3 api/tests/demo/demo.py --fast           # vérification rapide, sans pauses
```

## Jeu de test complémentaire : clubs de l'ENSET Mohammedia

`api/sql/04_clubs_enset.sql` s'exécute après `schema.sql` (ou après 01 + 02) et **ajoute** des données sans rien effacer : 7 clubs (GDG on Campus, ENSPEC, Mechatronics Club, Enactus, Rotaract, ENSET Podcast, Club Sportif), 7 parrains, 7 bureaux de 5 membres, 50 étudiants aux noms marocains (fictifs), les adhésions et 12 activités couvrant tous les états du circuit. Il est relançable (il retire d'abord ses propres lignes : identifiants ≥ 101 / ≥ 201). Comptes : `prenom.nom@enset-media.ac.ma`, mot de passe `Demo@2026` (ex. `abdelilah.benhaddou@…` parrain, `youssef.belhou@…` président du GDG).

```
mysql -u root -p --default-character-set=utf8mb4 < api/sql/04_clubs_enset.sql
```

Les clubs sont inspirés de clubs réels ; « Club Sportif ENSET » est générique, à renommer. Les suites de tests supposent le jeu de démo seul (un test compte les activités clôturées) : les lancer sur `schema.sql` sans ce script.

## Documents officiels (gabarit commun)

- **Documents générés par le serveur** (demande, autorisation, affiche, bilan) : `api/src/doc_layout.php`. Gabarit A4 avec en-tête à trois logos (ENSET à gauche, club(s) organisateur(s) au centre, ADE à droite), bandeau de titre avec référence et date d'émission, sections numérotées, cadres de visa/signature et pied de page. Les logos sont intégrés au fichier (data: URI) : le document conservé reste identique avec le temps. Le logo ADE téléversé dans le profil de l'ADE remplace le logo par défaut ; un club sans logo reçoit un monogramme (son sigle).
- **PDF générés dans le navigateur** (`js/export.js`) : tous les exports PDF (activités validées, bilans, présences, documents) reprennent le même en-tête. `N.export.trombinoscope()` produit les trombinoscopes : marraine(s)/parrain(s) centrés sur une ligne, puis le bureau en grille de 4 sur cartes avec photo, nom, poste, filière, CNE et e-mail (monogramme si pas de photo). Boutons : bureau du club (portail club), fiche club et bureau ADE (portail RVE).
- **Logos** : `assets/img/logo-enset.png` et `assets/img/logo-ade.png` (défauts). Logo du club : téléversé dans « Profil du club » (`profil.php`, action `logo_club`, réservé au RVE et au président / vice-président du club).
- **Photos de profil** : visibles par la personne, le RVE, l'ADE, l'Administration et les responsables (président, vice-président, parrain) d'un club dont la personne fait partie.
- **Catalogue matériel / logistique** : tables `Materiel` et `Besoin_activite` (29 tables au total). Les clubs et l’ADE choisissent leurs besoins dans le catalogue avec une quantité ; à l’étape de visa, l’ADE coche les éléments retenus et peut réduire les quantités. Le Secrétariat Général et l’Administration gèrent le catalogue (`api/public/gestion_materiel.php`, écran « Logistique & Achats »).
- **Séries de salles** : `gestion_salles.php`, action `creer_serie` (préfixe, numéros de début et de fin, capacité commune ; 100 salles maximum, les noms existants sont ignorés).
- **Documents** : l’imprimé d’activité et le compte rendu suivent les modèles fournis (tableaux Matériel / Logistique, organisateurs, chapitres, liste de présence, retour en images, logos ENSET, ADE et club).
- **Session sur les pages publiques** : `js/session-badge.js` remplace « Se connecter » par la photo et le nom de la personne connectée. Détail d’activité personnalisé : vue `activite-detail` ; agenda global en liste ou calendrier (`js/cal-grid.js`).
- **Bureau de club** : plus de plafond de 7 membres (les postes uniques restent uniques).
- Tests : `php api/tests/test_catalogue.php` (serveur lancé) en plus des autres suites.
- **Archives & rapports (RVE)** : vue d'ensemble de tous les dossiers hors brouillons (sa boîte d'activités reste limitée aux dossiers acceptés par la Vice-Direction). Filtres par mandat (année universitaire), mois, club et issue (acceptées, réalisées, bilan attendu, en cours, refusées), conservés dans l'adresse ; indicateurs (taux d'acceptation, participants, budget prévu/réel, subvention ADE), graphiques, synthèse par club, accès au dossier et au bilan. Exports qui suivent les filtres : rapport PDF mensuel / annuel / global (vignettes d'indicateurs, graphiques, tableaux), classeur Excel (synthèse, par mois, par club, activités, refus, bilans, un onglet par club) et CSV détaillé. Un rapport PDF ou Excel par club est téléchargeable depuis la synthèse par club ; le président du club a la même page pour son club (« Rapport du club », `js/views/club-report-views.js`). La logique commune est dans `js/report.js`.
- **Secrétariat général** : sa seule file est « Logistique & achats » (visa des dossiers à logistique, catalogue) ; « Bilans & Rapports » est remplacé pour lui par le **Rapport logistique** (`js/views/logistique-report-views.js`) : éléments demandés/accordés, décisions du SG, par mois et par club, exports PDF / Excel / CSV.
- **Chaîne d’accord du matériel** : le club choisit dans le catalogue, l’ADE confirme chaque élément (et peut réduire la quantité), puis la Responsable de la Vie Estudiantine a le dernier mot sur chaque élément à l’étape de contrôle (`Besoin_activite.approuve_admin`). Le Secrétariat général n’intervient que pour la logistique (transport, accueil…). Les imprimés indiquent les éléments non retenus.
- **Filières** : liste officielle ENSET (cycle ingénieur, master, licence d’éducation) dans `js/store.js` (`FILIERE_LIST`).
- **Collaboration entre clubs** (2 à 6 clubs) : chaque club invité reçoit une invitation (notification + carte « Invitations à collaborer » dans « Mon club »). En acceptant, l'activité apparaît dans son club et passe par **son** parrain ; en refusant (motif), le club est retiré de l'organisation. Le dossier n'arrive à l'ADE que lorsque toutes les invitations sont traitées et que le parrain de chaque club participant a accepté. Table `Organiser` : `reponse` (ACCEPTEE / EN_ATTENTE / REFUSEE), `date_reponse`, `motif_reponse` ; API `api/public/collaboration.php`. **Migration à appliquer** sur une base existante : `api/sql/migrations/20270101_collaboration_clubs.sql` (ou réimporter `schema.sql`).
- **Confidentialité** : un étudiant n'est visible en détail (CNE, e-mail, téléphone…) que par les membres de ses propres clubs ; pour les autres clubs co-organisateurs, seuls les noms sont transmis.
- **Validation des formulaires** (`api/src/validation.php`) : dates réelles et cohérentes, durées, effectifs, budgets, textes bornés, salles (existence, capacité, horaires 07:00–22:00, conflits). Dans le formulaire de demande, les salles réservées ou bloquées sont signalées et le système propose les créneaux libres les plus proches et les salles libres.
- **Bilan verrouillé** : une fois l'activité clôturée, le bilan, les présences, les prix et les photos ne sont plus modifiables ; seule la Responsable VE peut le rouvrir (motif obligatoire, tracé dans le journal d'audit).
- **Pages et messages d'erreur** : `erreur.html` (400, 401, 403, 404, 405, 413, 429, 500, 502, 503) servie par `router.php` ; sous Apache/XAMPP `.htaccess` redirige les erreurs vers cette page (adapter le chemin `/erreur.html` si l'application est dans un sous-dossier, par ex. `/BDD/erreur.html`). Les erreurs de base de données sont traduites en messages clairs, jamais de détail technique côté client.
- **Connexion** : verrou de 5 échecs par compte *et* par adresse IP (un tiers ne peut plus bloquer un compte à distance).
- **Mise en page adaptative** : les tableaux passent en boutons-icônes (info-bulle conservée) quand la place manque, puis en fiches « libellé : valeur » sur petit écran ; aucun débordement horizontal de 375 à 1366 px (test `api/tests/browser/responsive.py`).
- **Production** : mettre `bilan_avant_fin_autorise` à `false` dans `api/config/config.php` (la valeur `true` de l'exemple sert aux démonstrations).
