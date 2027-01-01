<?php
declare(strict_types=1);
require_once __DIR__ . '/auth.php';   // authentification : db(), require_login(), require_role()

// POST JSON avec le jeton CSRF de l'équipe
function corps_poste(): array {
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') repondre(['ok' => false, 'error' => 'POST attendu.'], 405);
    if (!verify_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) repondre(['ok' => false, 'error' => 'Jeton CSRF invalide.'], 403);
    $d = json_decode((string)file_get_contents('php://input'), true);
    return is_array($d) ? $d : [];
}

// Trace une action de gestion dans Journal_audit
function journaliser(array $u, string $action, string $cible, string $detail = ''): void {
    db()->prepare('INSERT INTO Journal_audit (date_evenement, id_personne, action, cible, detail) VALUES (NOW(), ?, ?, ?, ?)')
        ->execute([(int)$u['id_personne'], $action, $cible, mb_substr($detail, 0, 255)]);
}

// L'activité est-elle organisée par un club que la personne préside ?
function dirige_activite(array $u, int $idActivite): bool {
    $st = db()->prepare('SELECT id_club FROM Organiser WHERE id_activite = ? AND reponse = \'ACCEPTEE\'');
    $st->execute([$idActivite]);
    return (bool)array_intersect(array_column($u['clubs_diriges'], 'id_club'), $st->fetchAll(PDO::FETCH_COLUMN));
}

function repondre(array $data, int $code = 200): void {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

// Liste filtrée. Exemple : reservations(['id_activite' => 10, 'statut' => 'CONFIRMEE'])
function reservations(array $f = []): array {
    $sql = 'SELECT r.id_activite, r.id_salle, r.date_reservation, r.heure_debut_res, r.heure_fin_res,
                   r.statut_reservation, s.code, s.nom_salle, a.titre
              FROM Reserver r
              JOIN Salle s ON s.id_salle = r.id_salle
              JOIN Activite a ON a.id_activite = r.id_activite
             WHERE 1 = 1';
    $filtres = [
        'id_activite' => 'r.id_activite = ?',
        'id_salle'    => 'r.id_salle = ?',
        'du'          => 'r.date_reservation >= ?',
        'au'          => 'r.date_reservation <= ?',
        'statut'      => 'r.statut_reservation = ?',
    ];
    $p = [];
    foreach ($filtres as $cle => $condition) {
        if (!empty($f[$cle]) && is_scalar($f[$cle])) { $sql .= " AND $condition"; $p[] = $f[$cle]; }
    }
    $st = db()->prepare($sql . ' ORDER BY r.date_reservation, r.heure_debut_res');
    $st->execute($p);
    return $st->fetchAll();
}


/** Un créneau bloqué par l'Administration recouvre-t-il [de, a[ ? Renvoie son motif, sinon null. */
function salle_bloquee(PDO $pdo, int $salle, string $date, string $de, string $a): ?string
{
    $st = $pdo->prepare('SELECT motif FROM Creneau_bloque WHERE id_salle = ? AND date_blocage = ? AND heure_debut < ? AND heure_fin > ? LIMIT 1');
    $st->execute([$salle, $date, $a, $de]);
    $m = $st->fetchColumn();
    return $m === false ? null : (string)$m;
}
