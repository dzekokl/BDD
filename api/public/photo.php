<?php
declare(strict_types=1);

/**
 * Photos du bilan.
 *   GET  ?id_photo=N                          -> affiche l'image (si l'acteur a accès à l'activité)
 *   POST multipart : id_activite, photo, legende, csrf   -> ajoute une photo
 *   POST : action=supprimer, id_photo, csrf              -> supprime une photo
 */

require_once __DIR__ . '/../src/bilan.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $r = cheminPhoto((int)($_GET['id_photo'] ?? 0), $actor);
    if (!$r['ok']) {
        json_error($r['error'], $r['status']);
    }
    header('Content-Type: ' . $r['mime']);
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=3600');
    readfile($r['path']);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    verifier_taille_envoi();
    $body = read_json_body();
    if (!verify_csrf($body['csrf'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        json_error('Jeton CSRF invalide.', 403);
    }

    if (($body['action'] ?? '') === 'supprimer') {
        $res = supprimerPhoto((int)($body['id_photo'] ?? 0), $actor);
    } else {
        $f = $_FILES['photo'] ?? null;
        if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) {
            json_error('Aucune photo reçue ou envoi interrompu (limite : 5 Mo).', 400);
        }
        $res = ajouterPhoto((int)($body['id_activite'] ?? 0), $actor, $f['tmp_name'], $body['legende'] ?? null, true);
    }
    if (!$res['ok']) {
        json_error($res['error'], 400);
    }
    json_ok($res, 201);
}

json_error('Méthode non autorisée.', 405);
