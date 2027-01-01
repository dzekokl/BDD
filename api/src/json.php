<?php
declare(strict_types=1);

require_once __DIR__ . '/db.php';

function json_ok(array $data = [], int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(array_merge(['ok' => true], $data), JSON_UNESCAPED_UNICODE);
    exit;
}

function json_error(string $message, int $status = 400, array $extra = []): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(array_merge(['ok' => false, 'error' => $message], $extra), JSON_UNESCAPED_UNICODE);
    exit;
}

function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return $_POST;
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : $_POST;
}

/** Valeur d'une directive php.ini de taille (« 8M », « 2G »…) en octets. */
function ini_octets(string $cle): int
{
    $v = trim((string)ini_get($cle));
    $n = (int)$v;
    return match (strtolower(substr($v, -1))) { 'g' => $n * 1073741824, 'm' => $n * 1048576, 'k' => $n * 1024, default => $n };
}

/** Refuse tout de suite un envoi plus gros que la limite du serveur (PHP vide alors $_POST et $_FILES : l'erreur serait trompeuse). */
function verifier_taille_envoi(): void
{
    $max = ini_octets('post_max_size');
    if ($max > 0 && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $max) {
        json_error('Fichier trop volumineux : la taille maximale acceptée par le serveur est de ' . max(1, intdiv($max, 1048576)) . ' Mo.', 413);
    }
}
