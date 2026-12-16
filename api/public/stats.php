<?php
declare(strict_types=1);

/**
 * Indicateurs du tableau de bord (activités réalisées, participants, budgets, prix, documents).
 *   GET ?id_club=N&annee=2025-2026   (les deux filtres sont facultatifs)
 */

require_once __DIR__ . '/../src/indicateurs.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();
if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_error('Méthode non autorisée.', 405);
}

$idClub = isset($_GET['id_club']) && $_GET['id_club'] !== '' ? (int)$_GET['id_club'] : null;
$annee  = isset($_GET['annee']) && $_GET['annee'] !== '' ? (string)$_GET['annee'] : null;

try {
    $res = calculerIndicateurs($actor, $idClub, $annee);
} catch (InvalidArgumentException $e) {
    json_error($e->getMessage(), 400);
}
unset($res['ok']);
json_ok($res);
