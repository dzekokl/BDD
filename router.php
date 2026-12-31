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
if (in_array($path, ['/index.html','/auth.html','/public.html','/evenement.html'], true)) {
    readfile(__DIR__ . $path);
    exit;
}
if (!isset($pages[$path])) {
    http_response_code(404);
    exit;
}
require_once __DIR__ . '/api/src/snapshot.php';
$actor = current_actor();
if (!$actor) {
    header('Location: auth.html?next=' . rawurlencode(substr($path, 1)));
    exit;
}
if ($pages[$path] !== 'all' && $pages[$path] !== $actor['portal']) {
    http_response_code(403);
    exit('Accès interdit pour ce rôle.');
}
$profile = json_encode($actor, JSON_HEX_TAG | JSON_THROW_ON_ERROR);
$snapshot = json_encode(build_snapshot($actor), JSON_HEX_TAG | JSON_THROW_ON_ERROR | JSON_PARTIAL_OUTPUT_ON_ERROR);
echo str_replace('</head>', '<script>window.n7Actor=' . $profile . ';window.n7Snapshot=' . $snapshot . ';</script></head>',
                 file_get_contents(__DIR__ . $path));
