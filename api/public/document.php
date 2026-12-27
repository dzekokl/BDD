<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/auth.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();

$idDoc = (int)($_GET['id_document'] ?? 0);
if ($idDoc <= 0) {
    json_error('Identifiant de document invalide.', 400);
}

$st = db()->prepare('SELECT fichier, type, mime, id_activite FROM Document WHERE id_document = :id');
$st->execute([':id' => $idDoc]);
$doc = $st->fetch();
if (!$doc) {
    json_error('Document introuvable.', 404);
}

$storageDir = realpath(config()['storage_dir'] ?? (__DIR__ . '/../../storage/documents'));
$filename = basename((string)$doc['fichier']);
$path = $storageDir ? realpath($storageDir . '/' . $filename) : false;

if (!$path || !$storageDir || !str_starts_with($path, $storageDir) || !is_file($path)) {
    json_error('Fichier introuvable sur le serveur.', 404);
}

require_once __DIR__ . '/../src/acces.php';
if (!m6_peut_lire_activite($actor, (int)$doc['id_activite'])) {
    json_error('Accès refusé à cette activité.', 403);
}
header('X-Content-Type-Options: nosniff');
if (str_starts_with((string)$doc['type'], 'DEPOT_')) {
    // Pièce déposée : jamais affichée dans la page (téléchargement), nom d'origine après « __ ».
    $nom = str_contains($filename, '__') ? substr($filename, strpos($filename, '__') + 2) : $filename;
    header('Content-Type: ' . ($doc['mime'] ?: 'application/octet-stream'));
    header('Content-Disposition: attachment; filename="' . preg_replace('/[^A-Za-z0-9._-]/', '_', $nom) . '"');
    header("Content-Security-Policy: sandbox; default-src 'none'");
} else {
    header('Content-Type: text/html; charset=utf-8');
    header('Content-Disposition: inline; filename="' . $filename . '"');
}
readfile($path);
exit;
