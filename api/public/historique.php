<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/workflow.php';
require_once __DIR__ . '/../src/json.php';

require_once __DIR__ . '/../src/acces.php';

$actor = require_login();

$idActivite = (int)($_GET['id_activite'] ?? 0);
if ($idActivite <= 0) {
    json_error('Identifiant d\'activité requis.', 400);
}

if (!m6_peut_lire_activite($actor, $idActivite)) {
    json_error('Accès refusé à cette activité.', 403);
}

$res = getHistoriqueActivite($idActivite);
if (!$res['ok']) {
    json_error($res['error'], 404);
}

json_ok($res);
