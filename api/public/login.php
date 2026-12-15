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

$actor = login($email, $password);
if (!$actor) {
    json_error('Email ou mot de passe incorrect.', 401);
}

json_ok([
    'actor' => $actor,
    'csrf'  => csrf_token(),
]);
