<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

function start_session(): void
{
    if (session_status() === PHP_SESSION_ACTIVE) {
        return;
    }
    ini_set('session.use_strict_mode', '1');
    session_name(config()['session_name'] ?? 'n7sl_sid');
    session_set_cookie_params([
        'httponly' => true,
        'samesite' => 'Lax',
        'secure'   => !empty($_SERVER['HTTPS']),
    ]);
    session_start();
}

/**
 * Charge le profil complet d'une personne (Etudiant, Parrain, Personnel_administratif,
 * et postes actifs dans Diriger_club / clubs parrainés actifs dans Parrainer).
 */
function load_actor_by_personne_id(int $idPersonne): ?array
{
    $pdo = db();
    $st = $pdo->prepare(
        'SELECT p.id_personne, p.nom, p.prenom, p.email, p.actif, p.doit_changer_mdp, (p.photo IS NOT NULL) AS a_photo,
                e.id_etudiant, e.cne, e.filiere, e.niveau,
                pa.id_parrain, pa.grade, pa.departement,
                pe.id_personnel, pe.fonction, pe.role_workflow
           FROM Personne p
      LEFT JOIN Etudiant e ON e.id_personne = p.id_personne
      LEFT JOIN Parrain pa ON pa.id_personne = p.id_personne
      LEFT JOIN Personnel_administratif pe ON pe.id_personne = p.id_personne
          WHERE p.id_personne = :id'
    );
    $st->execute([':id' => $idPersonne]);
    $row = $st->fetch();
    if (!$row || !(int)$row['actif']) {
        return null;
    }

    $actor = [
        'id_compte' => (int)$row['id_personne'],
        'id_personne'   => (int)$row['id_personne'],
        'nom'           => $row['nom'],
        'prenom'        => $row['prenom'],
        'email'         => $row['email'],
        'doit_changer_mdp' => (int)$row['doit_changer_mdp'] === 1,
        'a_photo'       => (int)$row['a_photo'] === 1,
        'id_etudiant'   => $row['id_etudiant'] !== null ? (int)$row['id_etudiant'] : null,
        'id_parrain'    => $row['id_parrain'] !== null ? (int)$row['id_parrain'] : null,
        'id_personnel'  => $row['id_personnel'] !== null ? (int)$row['id_personnel'] : null,
        'role_workflow' => $row['role_workflow'],
        'roles'         => [],
        'clubs_diriges' => [],
        'clubs_parraines' => [],
    ];

    if ($actor['id_etudiant'] !== null) {
        $stDir = $pdo->prepare(
            "SELECT dc.id_club, dc.poste, c.sigle, c.nom_club
               FROM Diriger_club dc
               JOIN Club c ON c.id_club = dc.id_club
              WHERE dc.id_etudiant = :ide
                AND dc.date_debut_poste <= CURDATE()
                AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())
                AND dc.poste IN ('Président', 'Vice-président')"
        );
        $stDir->execute([':ide' => $actor['id_etudiant']]);
        $actor['clubs_diriges'] = $stDir->fetchAll();
        if (!empty($actor['clubs_diriges'])) {
            $actor['roles'][] = 'PRESIDENT_OU_VICE';
        }
    }

    if ($actor['id_parrain'] !== null) {
        $stPar = $pdo->prepare(
            'SELECT pr.id_club, c.sigle, c.nom_club
               FROM Parrainer pr
               JOIN Club c ON c.id_club = pr.id_club
              WHERE pr.id_parrain = :idp
                AND pr.date_debut_parrainage <= CURDATE()
                AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE())'
        );
        $stPar->execute([':idp' => $actor['id_parrain']]);
        $actor['clubs_parraines'] = $stPar->fetchAll();
        if (!empty($actor['clubs_parraines'])) {
            $actor['roles'][] = 'PARRAIN';
        }
    }

    if (!empty($actor['role_workflow'])) {
        $actor['roles'][] = $actor['role_workflow'];
    }

    $portals = ['PRESIDENT_OU_VICE'=>'club', 'PARRAIN'=>'parrain', 'ADE'=>'ade',
                'ADMINISTRATION'=>'vd', 'SG'=>'vd', 'RVE'=>'ve'];
    $actor['portal'] = $portals[$actor['roles'][0] ?? ''] ?? null;
    return $actor;
}

const LOGIN_MAX_ECHECS = 5;      // échecs depuis une même adresse IP sur un même compte avant verrouillage (pour cette adresse seulement)
const LOGIN_MAX_ECHECS_GLOBAL = 30; // échecs cumulés toutes adresses confondues avant verrouillage complet du compte
const LOGIN_VERROU_MIN = 15;     // durée du verrouillage (minutes)
const RL_FENETRE_MIN = 10;       // fenêtre du limiteur par adresse IP (minutes)
const RL_LOGIN_MAX = 20;         // échecs de connexion par IP dans la fenêtre

/** Adresse du client. X-Forwarded-For est volontairement ignoré (falsifiable sans proxy de confiance). */
function client_ip(): string
{
    return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 45);
}

/** Secondes à attendre si la limite est atteinte pour (ip, type), sinon 0. Purge les anciennes lignes. */
function rate_limit_attente(string $type, int $max, int $minutes): int
{
    $pdo = db();
    if (random_int(1, 20) === 1) {
        $pdo->exec('DELETE FROM Limite_connexion WHERE date_tentative < (NOW() - INTERVAL 1 DAY)');
    }
    $st = $pdo->prepare('SELECT COUNT(*) AS n, MIN(date_tentative) AS premiere FROM Limite_connexion
                          WHERE ip = :ip AND type = :t AND date_tentative > (NOW() - INTERVAL :m MINUTE)');
    $st->bindValue(':ip', client_ip()); $st->bindValue(':t', $type); $st->bindValue(':m', $minutes, PDO::PARAM_INT);
    $st->execute();
    $r = $st->fetch();
    if ((int)$r['n'] < $max) {
        return 0;
    }
    $st = $pdo->prepare('SELECT GREATEST(1, TIMESTAMPDIFF(SECOND, NOW(), :p + INTERVAL :m MINUTE)) FROM DUAL');
    $st->bindValue(':p', $r['premiere']); $st->bindValue(':m', $minutes, PDO::PARAM_INT);
    $st->execute();
    return (int)$st->fetchColumn();
}

function rate_limit_noter(string $type): void
{
    db()->prepare('INSERT INTO Limite_connexion (ip, type, date_tentative) VALUES (:ip, :t, NOW())')
        ->execute([':ip' => client_ip(), ':t' => $type]);
}

function journal_securite(?int $idPersonne, string $action, string $detail = ''): void
{
    db()->prepare('INSERT INTO Journal_audit (date_evenement, id_personne, action, cible, detail) VALUES (NOW(), :p, :a, :c, :d)')
        ->execute([':p' => $idPersonne, ':a' => $action, ':c' => client_ip(), ':d' => mb_substr($detail, 0, 255)]);
}

/** Règle commune de robustesse des mots de passe (null = valide). */
function mdp_probleme(string $pw): ?string
{
    if (strlen($pw) < 8 || !preg_match('/[a-z]/', $pw) || !preg_match('/[A-Z]/', $pw) || !preg_match('/[0-9]/', $pw)) {
        return '8 caractères minimum, avec une majuscule, une minuscule et un chiffre.';
    }
    if (strlen($pw) > 72) {
        return '72 caractères maximum.';
    }
    return null;
}

/**
 * Connexion avec verrouillage de compte et limitation par IP.
 * Renvoie ['actor' => [...]] ou ['error' => message, 'status' => code, 'retry' => secondes].
 */
function login_detail(string $email, string $password): array
{
    $pdo = db();
    $attente = rate_limit_attente('login', RL_LOGIN_MAX, RL_FENETRE_MIN);
    if ($attente > 0) {
        return ['error' => 'Trop de tentatives. Réessayez dans ' . max(1, (int)ceil($attente / 60)) . ' minute(s).', 'status' => 429, 'retry' => $attente];
    }

    $st = $pdo->prepare(
        'SELECT id_personne, mot_de_passe_hash, actif, tentatives_echec,
                GREATEST(0, TIMESTAMPDIFF(SECOND, NOW(), verrouille_jusqua)) AS verrou_restant
           FROM Personne WHERE email = :e'
    );
    $st->execute([':e' => trim($email)]);
    $u = $st->fetch();

    // Verrouillage par couple (compte, adresse IP) : un tiers ne peut pas bloquer l'accès du titulaire depuis une autre adresse.
    if ($u && ($w = rate_limit_attente('c' . $u['id_personne'], LOGIN_MAX_ECHECS, LOGIN_VERROU_MIN)) > 0) {
        return ['error' => 'Trop d\'essais incorrects depuis cet appareil. Réessayez dans ' . max(1, (int)ceil($w / 60)) . ' minute(s) ou réinitialisez votre mot de passe.',
                'status' => 423, 'retry' => $w];
    }
    if ($u && (int)$u['verrou_restant'] > 0) {
        return ['error' => 'Compte temporairement verrouillé après plusieurs échecs. Réessayez dans '
                . max(1, (int)ceil((int)$u['verrou_restant'] / 60)) . ' minute(s) ou réinitialisez votre mot de passe.',
                'status' => 423, 'retry' => (int)$u['verrou_restant']];
    }

    // password_verify est exécuté même si le compte n'existe pas (temps de réponse comparable)
    static $factice = null;
    if (!$u) {
        $factice ??= password_hash(bin2hex(random_bytes(8)), PASSWORD_DEFAULT);
    }
    $ok = password_verify($password, $u ? (string)$u['mot_de_passe_hash'] : $factice);
    if (!$u || !(int)$u['actif'] || !$ok) {
        rate_limit_noter('login');
        if ($u && (int)$u['actif']) {
            rate_limit_noter('c' . $u['id_personne']);
            $n = (int)$u['tentatives_echec'] + 1;
            if ($n >= LOGIN_MAX_ECHECS_GLOBAL) {
                $pdo->prepare('UPDATE Personne SET tentatives_echec = 0, verrouille_jusqua = NOW() + INTERVAL ' . LOGIN_VERROU_MIN . ' MINUTE WHERE id_personne = :i')
                    ->execute([':i' => $u['id_personne']]);
                journal_securite((int)$u['id_personne'], 'auth.verrouillage', $n . ' échecs consécutifs');
            } else {
                $pdo->prepare('UPDATE Personne SET tentatives_echec = :n WHERE id_personne = :i')
                    ->execute([':n' => $n, ':i' => $u['id_personne']]);
            }
        }
        return ['error' => 'Email ou mot de passe incorrect.', 'status' => 401, 'retry' => 0];
    }

    $actor = load_actor_by_personne_id((int)$u['id_personne']);
    if (empty($actor['portal'])) {
        rate_limit_noter('login');
        return ['error' => 'Email ou mot de passe incorrect.', 'status' => 401, 'retry' => 0];
    }

    start_session();
    session_regenerate_id(true);
    $_SESSION = ['uid' => $actor['id_personne'], 'id_personne' => $actor['id_personne'],
                 'id_compte' => $actor['id_compte'], 'roles' => $actor['roles']];

    $pdo->prepare('DELETE FROM Limite_connexion WHERE ip = :ip AND type = :t')->execute([':ip' => client_ip(), ':t' => 'c' . $actor['id_personne']]);
    $pdo->prepare('UPDATE Personne SET derniere_connexion = NOW(), tentatives_echec = 0, verrouille_jusqua = NULL WHERE id_personne = :i')
        ->execute([':i' => $actor['id_personne']]);

    return ['actor' => $actor];
}

/** Compatibilité : renvoie l'acteur ou null. */
function login(string $email, string $password): ?array
{
    $r = login_detail($email, $password);
    return $r['actor'] ?? null;
}

function logout(): void
{
    start_session();
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 3600, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}

function current_actor(): ?array
{
    start_session();
    if (empty($_SESSION['uid'])) {
        return null;
    }
    $actor = load_actor_by_personne_id((int)$_SESSION['uid']);
    if (empty($actor['portal'])) {
        logout();
        return null;
    }
    $_SESSION['roles'] = $actor['roles'];
    return $actor;
}

function require_login(): array
{
    $actor = current_actor();
    if (!$actor) {
        http_response_code(401);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Connexion requise.']);
        exit;
    }
    // Mot de passe temporaire : seules ces pages restent accessibles tant qu'il n'est pas changé
    if (!empty($actor['doit_changer_mdp'])
        && !in_array(basename((string)($_SERVER['SCRIPT_NAME'] ?? '')), ['mot_de_passe.php', 'logout.php', 'me.php', 'snapshot.php'], true)) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Vous devez d\'abord changer votre mot de passe temporaire.', 'doit_changer_mdp' => true]);
        exit;
    }
    return $actor;
}

function require_role(string ...$roles): array
{
    $actor = require_login();
    if (empty(array_intersect($roles, $actor['roles']))) {
        http_response_code(403);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.']);
        exit;
    }
    return $actor;
}

function csrf_token(): string
{
    start_session();
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function verify_csrf(?string $token): bool
{
    start_session();
    return is_string($token) && !empty($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $token);
}
