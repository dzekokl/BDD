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
$action     = (string)($body['action'] ?? '');

if ($idActivite <= 0) {
    json_error('Identifiant d\'activité invalide.', 400);
}

if ($action === 'deposer') {
    $res = enregistrerDepotPapier($idActivite, $actor);
} elseif ($action === 'receptionner') {
    $recu = !empty($body['recu']);
    $res = enregistrerReceptionPapier($idActivite, $actor, $recu);
} else {
    json_error('Action papier invalide (deposer ou receptionner).', 400);
}

if (!$res['ok']) {
    json_error($res['error'], 400);
}

json_ok($res);
