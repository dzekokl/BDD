<?php
declare(strict_types=1);

/**
 * Bilan d'une activité.
 *   GET  ?id_activite=N   -> bilan, photos, prix, présences, documents, droit de modification
 *   POST (JSON + csrf)    -> enregistre ou corrige le bilan ; "cloturer": true clôture l'activité
 */

require_once __DIR__ . '/../src/bilan.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $id = (int)($_GET['id_activite'] ?? 0);
    if ($id <= 0) {
        json_error('Identifiant d\'activité invalide.', 400);
    }
    $res = getBilanActivite($id, $actor);
    if (!$res['ok']) {
        json_error($res['error'], $res['status'] ?? 400);
    }
    unset($res['ok']);
    json_ok($res);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    if (!verify_csrf($body['csrf'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        json_error('Jeton CSRF invalide.', 403);
    }
    if (($body['action'] ?? '') === 'rouvrir') {
        $res = rouvrirBilan((int)($body['id_activite'] ?? 0), $actor, (string)($body['motif'] ?? ''));
        if (!$res['ok']) {
            json_error($res['error'], 400);
        }
        json_ok($res);
    }
    $res = enregistrerBilan($body, $actor);
    if (!$res['ok']) {
        $extra = isset($res['errors']) ? ['errors' => $res['errors']] : [];
        json_error($res['error'], 400, $extra);
    }
    json_ok($res);
}

json_error('Méthode non autorisée.', 405);
