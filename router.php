<?php
// Serveur de développement : php -S 127.0.0.1:8080 router.php
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
if ($path === '/') $path = '/index.html';
if (preg_match('~^/(?:api/public/[a-z_]+\.php|(?:assets|css|js)/[a-zA-Z0-9_./-]+)$~D', $path)
    && !str_contains($path, '..') && is_file(__DIR__ . $path)) {
    return false;
}
$pages = ['/club.html'=>'club', '/ade.html'=>'ade', '/parrain.html'=>'parrain',
          '/vie-etudiante.html'=>'ve', '/direction.html'=>'vd', '/historique.html'=>'all'];
header('Cache-Control: no-store');

/** Page d'erreur personnalisée (HTML pour un navigateur, JSON pour un appel d'API). */
function page_erreur(int $code)
{
    http_response_code($code);
    $api = str_starts_with((string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH), '/api/')
        || !str_contains((string)($_SERVER['HTTP_ACCEPT'] ?? ''), 'text/html');
    if ($api) {
        header('Content-Type: application/json; charset=utf-8');
        $m = [403 => 'Accès refusé.', 404 => 'Ressource introuvable.', 500 => 'Erreur du serveur.', 503 => 'Service momentanément indisponible.'];
        echo json_encode(['ok' => false, 'error' => $m[$code] ?? 'Erreur.', 'code' => $code], JSON_UNESCAPED_UNICODE);
    } else {
        header('Content-Type: text/html; charset=utf-8');
        echo preg_replace('/<head>/i', '<head><meta name="n7-code" content="' . $code . '">', (string)file_get_contents(__DIR__ . '/erreur.html'), 1);
    }
    exit;
}

if (in_array($path, ['/index.html','/auth.html','/public.html','/evenement.html','/erreur.html'], true)) {
    readfile(__DIR__ . $path);
    exit;
}
if (!isset($pages[$path])) {
    page_erreur(404);
}
try {
require_once __DIR__ . '/api/src/snapshot.php';
$actor = current_actor();
if (!$actor) {
    header('Location: auth.html?next=' . rawurlencode(substr($path, 1)));
    exit;
}
if ($pages[$path] !== 'all' && $pages[$path] !== $actor['portal']) {
    page_erreur(403);
}
$profile = json_encode($actor, JSON_HEX_TAG | JSON_THROW_ON_ERROR);
$snapshot = json_encode(build_snapshot($actor), JSON_HEX_TAG | JSON_THROW_ON_ERROR | JSON_PARTIAL_OUTPUT_ON_ERROR);
echo str_replace('</head>', '<script>window.n7Actor=' . $profile . ';window.n7Snapshot=' . $snapshot . ';</script></head>',
                 file_get_contents(__DIR__ . $path));
} catch (Throwable $e) {
    error_log('[N7SL] ' . $e->getMessage());
    page_erreur($e instanceof PDOException || str_contains($e->getMessage(), 'Base de données') ? 503 : 500);
}
