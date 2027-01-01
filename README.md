# N7SL — Gestion des activités parauniversitaires (ENSET Mohammedia)

**N7SL** (*ENSET Students Life*) est une application web qui gère, de bout en bout et sans papier, la vie des clubs étudiants de l'ENSET : de la demande d'une activité par un club jusqu'au bilan, aux archives et aux rapports de la Responsable de la Vie Estudiantine.

## À quoi sert l'application ?

- **Les clubs** déposent leurs demandes d'activité (salle, budget, matériel, logistique, collaboration avec d'autres clubs), suivent chaque étape, saisissent présences, prix, photos et bilan.
- **Les marraines / parrains, l'ADE, la Vice-Direction, la Responsable VE et le Secrétariat général** valident à tour de rôle (avec motif obligatoire en cas de refus) ; chaque décision est datée et tracée.
- **Le public** consulte l'agenda (liste ou calendrier) et la fiche de chaque événement, avec le bilan et les prix après clôture.
- **La Direction** dispose d'archives filtrables, d'indicateurs et d'exports PDF / Excel / CSV (rapport global, par club, rapport logistique du SG).

### Les espaces (un par rôle)

| Page | Rôle | Fonctions principales |
|---|---|---|
| `club.html` | Président / vice-président de club | Demandes, invitations de collaboration, bureau, bilans & présences, rapport du club |
| `parrain.html` | Marraine / parrain | Avis sur les demandes de ses clubs, suivi |
| `ade.html` | Bureau de l'ADE | Vérification, subvention, confirmation du matériel, événements ADE |
| `direction.html` | Vice-Direction et Secrétariat général | Accord du matériel, affectation des salles ; visa logistique (SG) |
| `vie-etudiante.html` | Responsable de la Vie Estudiantine | Dernier mot sur les dossiers, archives, rapports, comptes, budget ADE, journal d'audit |
| `public.html`, `evenement.html`, `index.html` | Public | Agenda, fiche d'événement, présentation |

### Circuit de validation

`Club → Marraine/Parrain(s) → ADE → Vice-Direction → Responsable VE → (SG si logistique) → Activité acceptée → Bilan → Clôture`

Si plusieurs clubs collaborent (2 à 6), chaque club invité accepte l'invitation et **son** parrain valide avant le passage à l'ADE. Un événement organisé par l'ADE saute le parrain et la vérification ADE. Une fois clôturée, l'activité est **verrouillée** (seule la Responsable VE peut rouvrir le bilan, avec motif).

### Technique

- **Front** : application monopage en JavaScript natif (pas de framework, pas de build obligatoire), Tailwind CSS précompilé (`css/tailwind.css` est versionné), affichage adaptatif (barre de navigation mobile, tableaux en fiches).
- **Back** : PHP 8.0+ (8.2 recommandé), PDO, MariaDB / MySQL 8 (utilisateur SQL à droits limités), sessions + jeton CSRF, verrouillage de connexion, journal d'audit.
- **Documents** : gabarit A4 (demande, autorisation, affiche, bilan) généré par le serveur ; PDF, Excel et CSV des rapports générés dans le navigateur.

## Lancer l'application en local

### Prérequis

- **PHP 8.0 ou plus** (8.2 recommandé) avec les extensions `pdo_mysql`, `mbstring` (déjà incluses dans XAMPP).
- **MySQL 8 ou MariaDB 10.5+** démarré (sous Windows : XAMPP → bouton *Start* de MySQL).
- Node.js n'est **pas** nécessaire (seulement pour recompiler le CSS : `npm install && npm run build:css`).

### Démarrage en une commande

**Windows (XAMPP)** — double-cliquez sur `start.bat`, ou dans PowerShell :

```powershell
.\start.bat
```

**Linux / macOS**

```sh
./start.sh
```

Au premier lancement, le script installe la base (`php install.php`), crée l'utilisateur SQL `n7sl_app` avec un mot de passe aléatoire, écrit `api/config/config.php`, puis démarre le serveur et ouvre **http://127.0.0.1:8080/auth.html**. Aux lancements suivants, il démarre seulement le serveur.

Variantes :

```sh
php install.php                 # (par défaut) base vide de départ : club N7GD et 6 comptes, sans changement de mot de passe imposé
php install.php --demo          # jeu de démonstration avec activités d'exemple (comptes y.bennani, s.elamrani…)
php install.php --root-pass=MOTDEPASSE --port=3307   # si le compte root de MySQL a un mot de passe / un autre port
php install.php --socket=/run/mysqld/mysqld.sock     # Linux : root authentifié par socket
php -S 127.0.0.1:8080 router.php                      # démarrer le serveur seul
```

> Le serveur doit toujours être lancé avec `router.php` (contrôle d'accès aux pages et aux fichiers privés) ; ne servez pas la racine du dépôt comme un site statique.

### Installation manuelle (si vous préférez)

1. Importer `api/sql/schema.sql` (démonstration) ou `api/sql/production.sql` (base vide) en UTF-8 : `mysql -u root -p --default-character-set=utf8mb4 < api/sql/schema.sql`. **Cela efface la base `n7sl`.**
2. Créer un utilisateur limité : `CREATE USER 'n7sl_app'@'127.0.0.1' IDENTIFIED BY '…'; GRANT SELECT, INSERT, UPDATE, DELETE ON n7sl.* TO 'n7sl_app'@'127.0.0.1';`
3. Copier `api/config/config.example.php` vers `api/config/config.php` et renseigner le mot de passe (ce fichier est ignoré par Git).
4. `php -S 127.0.0.1:8080 router.php` puis ouvrir `/auth.html`.

### Comptes de démonstration

Mot de passe commun : **`Demo@2026`** (boutons d'accès rapide sur la page de connexion). Domaine : `@enset-media.ac.ma`.

| Jeu de démonstration (`schema.sql`) | Base de production (`production.sql`) | Rôle |
|---|---|---|
| `y.bennani` | `president.n7gd` | Président du club (Club Robotique / Club N7GD) |
| `s.elamrani` | `parrain.n7gd` | Marraine / parrain |
| `ade` | `ade` | Bureau de l'ADE |
| `admin` | `admin` | Vice-Direction |
| `sg` | `sg` | Secrétariat général |
| `rve` | `rve` | Responsable de la Vie Estudiantine |

Ces comptes n'imposent pas de changement de mot de passe (audit et tests) ; pour l'imposer en usage réel : `UPDATE Personne SET doit_changer_mdp = 1;`. **Les boutons d'accès rapide de la page de connexion correspondent aux comptes N7GD** : si vous avez installé le jeu de démonstration (`--demo`), saisissez à la main `y.bennani@enset-media.ac.ma` ; si un compte N7GD est refusé, c'est que la base installée est celle de démonstration → relancez `php install.php`.

### Problèmes fréquents

| Message / symptôme | Solution |
|---|---|
| « Connexion à MySQL impossible » | Démarrer MySQL ; si `root` a un mot de passe : `--root-pass=…` ; autre port : `--port=…` |
| « L'extension PHP pdo_mysql est absente » | XAMPP : dans `php.ini`, décommenter `extension=pdo_mysql` |
| `php` n'est pas reconnu | Windows : `$env:Path += ";C:\xampp\php;C:\xampp\mysql\bin"` ; ou utiliser `start.bat` |
| Page d'erreur 503 « Service indisponible » | MySQL est arrêté ou `api/config/config.php` est incorrect |
| Le port 8080 est occupé | `php -S 127.0.0.1:8081 router.php` (ou `PORT=8081 ./start.sh`) |
| Tout réinitialiser | `php install.php` (efface et recharge la base) |
| Sous Apache (XAMPP `htdocs`) | Adapter le chemin de `/erreur.html` dans `.htaccess` si l'application est dans un sous-dossier |

### Lancer les tests

Serveur et base de démonstration en place (`php install.php --demo`), dans un autre terminal :

```sh
php api/tests/test_workflow.php    # circuit, collaboration, validations, confidentialité
php api/tests/test_auth.php  &&  php api/tests/test_salles.php  &&  php api/tests/test_membre6.php  &&  php api/tests/test_catalogue.php
```

Les tests navigateur (`api/tests/browser/*.py`, Playwright) se lancent avec `sh api/tests/browser/run_all.sh` (Linux/macOS) ou `run_all.ps1` (Windows) ; chaque scénario réimporte la base de démonstration.

## Structure du dépôt

```
index.html, auth.html, public.html, evenement.html   pages publiques et connexion
club.html, parrain.html, ade.html, direction.html, vie-etudiante.html   espaces par rôle
erreur.html            page d'erreur (400 à 503)
router.php             routeur du serveur PHP (accès, pages d'erreur) — indispensable
install.php, start.bat, start.sh    installation et démarrage locaux
js/                    application (api.js, store.js, core-ui.js, views/*.js, report.js, export.js)
css/                   tokens, composants, tailwind.css précompilé
api/public/*.php       points d'entrée de l'API (JSON)
api/src/*.php          logique métier (workflow, validation, documents, bilan, notifications…)
api/sql/               structure, données de démo, production, migrations
api/tests/             tests PHP et scénarios navigateur
storage/               fichiers déposés (ignoré par Git)
```

## Mise en production

1. `php install.php` (ou importer `api/sql/production.sql`), puis `php -S` derrière Apache/Nginx (PHP-FPM) avec HTTPS.
2. Dans `api/config/config.php` : `bilan_avant_fin_autorise => false`, `debug => false`, `mail.base_url` réel (et `mail.mode => 'mail'` si un SMTP est configuré).
3. Bloquer l'accès web à `api/config`, `api/sql`, `storage` (le `.htaccess` fourni le fait sous Apache) et sauvegarder la base et `storage/` régulièrement.
4. Les clubs, parrains et bureaux sont ensuite créés depuis l'espace de la Responsable VE (*Clubs, ADE & Parrains*, *Comptes & Rôles*) ; le budget de l'ADE se saisit dans *Budget ADE*.

---

# Documentation technique détaillée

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
- **Mise en production** : `api/sql/production.sql` (généré par `sh api/sql/build_schema.sh` = structure + `03_production_data.sql`) ne contient AUCUNE donnée de démonstration : six comptes (président du club N7GD `president.n7gd@…`, parrain `parrain.n7gd@…`, `ade@`, `rve@`, `admin@` = Vice-Direction, `sg@`), le club N7GD, six salles et le catalogue matériel/logistique. Mot de passe `Demo@2026`, sans changement imposé (comptes de démonstration pour audit et tests ; `UPDATE Personne SET doit_changer_mdp = 1;` pour l'imposer). Import : `mysql -u root -p --default-character-set=utf8mb4 < api/sql/production.sql` (efface les données existantes). Le budget de l'ADE est à saisir dans l'application. `schema.sql` reste le jeu de démonstration utilisé par les tests (comptes `y.bennani@…`, etc.). Penser à `mail.mode`, `bilan_avant_fin_autorise=false` et aux réglages de `config.php`.
