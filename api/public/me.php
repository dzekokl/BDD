<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/auth.php';
require_once __DIR__ . '/../src/json.php';

$actor = current_actor();
if (!$actor) {
    json_ok(['actor' => null, 'csrf' => csrf_token()]);
}

$pdo = db();
$clubs = $pdo->query('SELECT id_club, nom_club, sigle FROM Club ORDER BY nom_club')->fetchAll();
$salles = $pdo->query('SELECT id_salle, code, nom_salle, capacite, disponible FROM Salle ORDER BY nom_salle')->fetchAll();

json_ok([
    'actor'  => $actor,
    'csrf'   => csrf_token(),
    'clubs'  => $clubs,
    'salles' => $salles,
]);
