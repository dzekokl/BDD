<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/auth.php';
require_once __DIR__ . '/../src/json.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Méthode non autorisée.', 405);
}

$body = read_json_body();
$email = trim((string)($body['email'] ?? ''));
$password = (string)($body['password'] ?? '');

if ($email === '' || $password === '') {
    json_error('Email et mot de passe requis.', 400);
}

$res = login_detail($email, $password);
if (!isset($res['actor'])) {
    if (!empty($res['retry'])) {
        header('Retry-After: ' . (int)$res['retry']);
    }
    json_error($res['error'], $res['status']);
}

json_ok([
    'actor' => $res['actor'],
    'csrf'  => csrf_token(),
]);
