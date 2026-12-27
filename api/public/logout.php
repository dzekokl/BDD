<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/auth.php';
require_once __DIR__ . '/../src/json.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Méthode non autorisée.', 405);
}

// Protégé contre le CSRF (une page tierce ne peut pas déconnecter l'utilisateur).
// Sans session ouverte il n'y a rien à protéger : l'opération reste idempotente.
start_session();
if (!empty($_SESSION['uid'])) {
    $body = read_json_body();
    if (!verify_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($body['csrf'] ?? null))) {
        json_error('Jeton CSRF invalide.', 403);
    }
}
logout();
json_ok();
