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
        'SELECT p.id_personne, p.nom, p.prenom, p.email, p.actif,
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

function login(string $email, string $password): ?array
{
    $st = db()->prepare(
        'SELECT id_personne, mot_de_passe_hash, actif
           FROM Personne
          WHERE email = :e'
    );
    $st->execute([':e' => trim($email)]);
    $u = $st->fetch();
    if (!$u || !(int)$u['actif'] || !password_verify($password, $u['mot_de_passe_hash'])) {
        return null;
    }

    $actor = load_actor_by_personne_id((int)$u['id_personne']);
    if (empty($actor['portal'])) {
        return null;
    }

    start_session();
    session_regenerate_id(true);
    $_SESSION = ['uid' => $actor['id_personne'], 'id_personne' => $actor['id_personne'],
                 'id_compte' => $actor['id_compte'], 'roles' => $actor['roles']];

    db()->prepare('UPDATE Personne SET derniere_connexion = NOW() WHERE id_personne = :i')
        ->execute([':i' => $actor['id_personne']]);

    return $actor;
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
