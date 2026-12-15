<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/auth.php';
require_once __DIR__ . '/../src/json.php';

require_login();

$idDoc = (int)($_GET['id_document'] ?? 0);
if ($idDoc <= 0) {
    json_error('Identifiant de document invalide.', 400);
}

$st = db()->prepare('SELECT fichier, type FROM Document WHERE id_document = :id');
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

header('Content-Type: text/html; charset=utf-8');
header('Content-Disposition: inline; filename="' . $filename . '"');
readfile($path);
exit;
