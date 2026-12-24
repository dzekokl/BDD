<?php
declare(strict_types=1);

/**
 * Pages imprimables, affichées directement dans le navigateur (le bouton Imprimer est masqué à l'impression).
 *   print.php?type=demande&id_activite=N
 *   print.php?type=affiche&id_activite=N
 *   print.php?type=bilan&id_activite=N
 * Rien n'est enregistré ici : pour conserver une version, utiliser documents.php (POST).
 */

require_once __DIR__ . '/../src/documents.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();
$id = (int)($_GET['id_activite'] ?? 0);
$type = (string)($_GET['type'] ?? '');

if ($id <= 0) {
    json_error('Identifiant d\'activité invalide.', 400);
}
if (!m6_peut_lire_activite($actor, $id)) {
    json_error('Accès refusé à cette activité.', 403);
}
$d = m6_donnees_activite($id);
if (!$d) {
    json_error('Activité introuvable.', 404);
}

$html = match ($type) {
    'demande' => m6_html_demande($d),
    'affiche' => m6_html_affiche($d),
    'bilan'   => m6_html_bilan($d),
    default   => null,
};
if ($html === null) {
    json_error($type === 'bilan' ? 'Aucun bilan enregistré pour cette activité.' : 'Type invalide (demande, affiche ou bilan).', 404);
}

header('Content-Type: text/html; charset=utf-8');
header('X-Content-Type-Options: nosniff');
echo $html;
