# Connexion PHP / base de données (PDO)

Guide pour créer la couche d'accès à la base qui remplacera `js/store.js`. PHP sans framework, PDO, requêtes préparées uniquement.
Les noms de tables et de colonnes ci-dessous suivent le MCD v5.1 : **adaptez-les au script SQL réel** de l'équipe avant de coder.

## 1. Arborescence proposée

```
api/
  config/
    config.example.php     # modèle versionné
    config.php             # vrais identifiants (NON versionné)
  src/
    db.php                 # connexion PDO partagée
    auth.php               # session, require_login(), require_role()
    json.php               # helpers de réponse JSON
  public/
    login.php, logout.php, me.php
.gitignore                 # contient api/config/config.php
```

Seul le dossier `api/public/` doit être exposé par le serveur web.

## 2. Configuration

`api/config/config.example.php` (à copier en `config.php`) :

```php
<?php
return [
  'db' => [
    'host'    => '127.0.0.1',
    'port'    => 3306,
    'name'    => 'n7sl',
    'user'    => 'n7sl_app',
    'pass'    => 'CHANGER_MOI',
    'charset' => 'utf8mb4',
  ],
  'session_name' => 'n7sl_sid',
  'debug'        => false,   // true seulement en local
];
```

Créez un compte MySQL dédié avec les droits minimaux (SELECT, INSERT, UPDATE, DELETE sur la base `n7sl`), jamais `root`.

## 3. Connexion PDO partagée — `api/src/db.php`

```php
<?php
declare(strict_types=1);

function config(): array {
  static $c = null;
  return $c ??= require __DIR__ . '/../config/config.php';
}

function db(): PDO {
  static $pdo = null;
  if ($pdo) return $pdo;
  $d = config()['db'];
  $dsn = "mysql:host={$d['host']};port={$d['port']};dbname={$d['name']};charset={$d['charset']}";
  try {
    $pdo = new PDO($dsn, $d['user'], $d['pass'], [
      PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
      PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
      PDO::ATTR_EMULATE_PREPARES   => false,   // vraies requêtes préparées
    ]);
  } catch (PDOException $e) {
    http_response_code(500);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'Base de données indisponible.']);
    if (config()['debug']) error_log($e->getMessage());
    exit;
  }
  return $pdo;
}
```

Règles : une seule connexion par requête (`db()`), jamais de concaténation de variables dans le SQL, jamais d'affichage du message d'erreur PDO au client.

## 4. Test de la connexion

`api/public/ping.php` (à supprimer avant la soutenance) :

```php
<?php
require __DIR__ . '/../src/db.php';
$n = db()->query('SELECT COUNT(*) AS n FROM personne')->fetch()['n'];
header('Content-Type: application/json');
echo json_encode(['ok' => true, 'personnes' => (int)$n]);
```

Test d'une lecture préparée (compte fictif) :

```php
$st = db()->prepare('SELECT id_personne, email FROM personne WHERE email = :e');
$st->execute([':e' => 's.elamrani@enset-media.ac.ma']);
var_dump($st->fetch());
```

## 5. Session et contrôle d'accès — `api/src/auth.php`

```php
<?php
declare(strict_types=1);
require_once __DIR__ . '/db.php';

function start_session(): void {
  if (session_status() === PHP_SESSION_ACTIVE) return;
  session_name(config()['session_name']);
  session_set_cookie_params([
    'httponly' => true, 'samesite' => 'Lax',
    'secure'   => !empty($_SERVER['HTTPS']),
  ]);
  session_start();
}

function login(string $email, string $password): ?array {
  $st = db()->prepare(
    'SELECT p.id_personne, p.email, p.mot_de_passe_hash, p.actif, r.code_role
       FROM personne p JOIN role r ON r.id_role = p.id_role
      WHERE p.email = :e');
  $st->execute([':e' => trim($email)]);
  $u = $st->fetch();
  if (!$u || !$u['actif'] || !password_verify($password, $u['mot_de_passe_hash'])) return null;

  start_session();
  session_regenerate_id(true);                       // contre la fixation de session
  $_SESSION['uid']  = (int)$u['id_personne'];
  $_SESSION['role'] = $u['code_role'];
  db()->prepare('UPDATE personne SET derniere_connexion = NOW() WHERE id_personne = :i')
      ->execute([':i' => $u['id_personne']]);
  return ['id' => $_SESSION['uid'], 'role' => $_SESSION['role']];
}

function logout(): void {
  start_session();
  $_SESSION = [];
  if (ini_get('session.use_cookies')) {
    $p = session_get_cookie_params();
    setcookie(session_name(), '', time() - 3600, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
  }
  session_destroy();
}

function require_login(): array {
  start_session();
  if (empty($_SESSION['uid'])) {
    http_response_code(401);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'Connexion requise.']);
    exit;
  }
  return ['id' => $_SESSION['uid'], 'role' => $_SESSION['role']];
}

function require_role(string ...$roles): array {
  $u = require_login();
  if (!in_array($u['role'], $roles, true)) {
    http_response_code(403);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok' => false, 'error' => 'Action non autorisée.']);
    exit;
  }
  return $u;
}
```

Codes de rôle utilisés par l'application : `club`, `parrain`, `ade`, `ve`, `vd`, `sg`.
Vérifier ensuite, dans chaque module, que l'utilisateur est bien concerné par **ce** club ou **cette** activité (le rôle seul ne suffit pas).

## 6. Mots de passe

- Création : `password_hash($mdp, PASSWORD_DEFAULT)`.
- Vérification : `password_verify()` uniquement.
- Le jeu de données fictif doit contenir de vrais hachages PHP (le hachage de démonstration du front n'est pas réutilisable). Mot de passe de démonstration du front : `Demo@2026`.

## 7. Transactions (statuts, réservations)

```php
$pdo = db();
$pdo->beginTransaction();
try {
  // 1. SELECT ... FOR UPDATE sur la ligne concernée
  // 2. contrôles métier
  // 3. UPDATE / INSERT (décision datée + historique + notification)
  $pdo->commit();
} catch (Throwable $e) {
  $pdo->rollBack();
  throw $e;
}
```

À utiliser pour le changement de statut d'une activité et la confirmation d'une réservation (verrouiller la ligne de la salle avant de tester le chevauchement : `début_A < fin_B ET début_B < fin_A`).

## 8. Checklist de sécurité

- Requêtes préparées partout, `ATTR_EMULATE_PREPARES = false`.
- `config.php` hors dépôt git et hors du dossier public.
- Échapper toute sortie HTML avec `htmlspecialchars($s, ENT_QUOTES, 'UTF-8')`.
- Jeton CSRF sur chaque formulaire qui modifie des données.
- Messages de connexion génériques (« Email ou mot de passe incorrect »).
- Vérifier type et taille des fichiers envoyés ; les stocker hors du dossier public.

## 9. Ordre de mise en place

1. Importer le script SQL et le jeu de données fictif.
2. Créer `config.php`, `db.php`, tester avec `ping.php`.
3. Écrire `auth.php`, puis `login.php`, `logout.php`, `me.php`.
4. Fournir aux autres membres `db.php`, `require_login()`, `require_role()` et une page protégée d'exemple.

## 10. Test de démonstration

Un compte actif ouvre son accueil. Un compte inactif est refusé. Après déconnexion, rouvrir une page protégée renvoie à la connexion.

Correspondance avec le front actuel : `N7SL.auth.login / logout / current` ↔ `login.php / logout.php / me.php` ; les règles métier à reprendre sont décrites dans `README_SCHEMA2.md`.
