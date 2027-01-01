<?php
declare(strict_types=1);

/**
 * Réponse d'un club invité à une demande de collaboration.
 *   POST JSON : { id_activite, id_club, decision: "ACCEPTE" | "REFUSE", motif? }
 */
require_once __DIR__ . '/../src/workflow.php';
require_once __DIR__ . '/../src/json.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Méthode non autorisée.', 405);
}
$actor = require_login();
$body = read_json_body();
if (!verify_csrf($body['csrf'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
    json_error('Jeton CSRF invalide.', 403);
}
$idActivite = (int)($body['id_activite'] ?? 0);
$idClub = (int)($body['id_club'] ?? 0);
if ($idActivite <= 0 || $idClub <= 0) {
    json_error('Activité ou club invalide.', 400);
}
$res = repondreCollaboration($idActivite, $idClub, $actor, (string)($body['decision'] ?? ''), isset($body['motif']) ? (string)$body['motif'] : null);
if (!$res['ok']) {
    json_error($res['error'], 400);
}
json_ok($res);
