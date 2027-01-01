<?php
declare(strict_types=1);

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
$decision   = (string)($body['decision'] ?? '');
$motif      = isset($body['motif']) ? (string)$body['motif'] : null;
$idClub     = isset($body['id_club']) && $body['id_club'] !== '' ? (int)$body['id_club'] : null;

if ($idActivite <= 0) {
    json_error('Identifiant d\'activité invalide.', 400);
}

$res = changerStatut($idActivite, $actor, $decision, $motif, $idClub, [
    'subvention' => $body['subvention'] ?? 0,
    'materiel'   => $body['materiel'] ?? '',
    'besoins'    => is_array($body['besoins'] ?? null) ? $body['besoins'] : null,
]);
if (!$res['ok']) {
    json_error($res['error'], 400);
}

json_ok($res);
