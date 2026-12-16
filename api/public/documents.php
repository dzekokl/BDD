<?php
declare(strict_types=1);

/**
 * Documents d'une activité (toutes les versions).
 *   GET  ?id_activite=N                               -> liste des documents et versions
 *   POST (JSON + csrf) {id_activite, type: AFFICHE|BILAN} -> génère et conserve une NOUVELLE version
 * Pour ouvrir un fichier : document.php?id_document=N (existant).
 */

require_once __DIR__ . '/../src/documents.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $id = (int)($_GET['id_activite'] ?? 0);
    if ($id <= 0) {
        json_error('Identifiant d\'activité invalide.', 400);
    }
    if (!m6_peut_lire_activite($actor, $id)) {
        json_error('Accès refusé à cette activité.', 403);
    }
    json_ok(['documents' => listerDocumentsActivite($id)]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    if (!verify_csrf($body['csrf'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        json_error('Jeton CSRF invalide.', 403);
    }
    $res = genererDocument((int)($body['id_activite'] ?? 0), $actor, (string)($body['type'] ?? ''));
    if (!$res['ok']) {
        json_error($res['error'], 400);
    }
    json_ok($res, 201);
}

json_error('Méthode non autorisée.', 405);
