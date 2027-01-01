<?php
declare(strict_types=1);

function config(): array
{
    static $c = null;
    if ($c === null) {
        $path = __DIR__ . '/../config/config.php';
        if (!file_exists($path)) {
            $path = __DIR__ . '/../config/config.example.php';
        }
        $c = require $path;
    }
    return $c;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $d = config()['db'];
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=%s',
        $d['host'],
        $d['port'],
        $d['name'],
        $d['charset']
    );

    try {
        $pdo = new PDO($dsn, $d['user'], $d['pass'], [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ]);
    } catch (PDOException $e) {
        if (config()['debug']) {
            error_log('[N7SL DB] ' . $e->getMessage());
        }
        if (PHP_SAPI === 'cli') {
            throw new RuntimeException('Base de données indisponible : ' . $e->getMessage(), 0, $e);
        }
        http_response_code(503);
        $path = (string)parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH);
        if (!str_contains($path, '/api/') && str_contains((string)($_SERVER['HTTP_ACCEPT'] ?? ''), 'text/html') && is_file(__DIR__ . '/../../erreur.html')) {
            header('Content-Type: text/html; charset=utf-8');
            readfile(__DIR__ . '/../../erreur.html');
            exit;
        }
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Le service est momentanément indisponible (base de données injoignable). Réessayez dans quelques minutes.', 'code' => 503], JSON_UNESCAPED_UNICODE);
        exit;
    }

    return $pdo;
}

/**
 * Message affichable à l'utilisateur pour une exception. Les erreurs métier (RuntimeException) gardent leur texte ;
 * les erreurs SQL sont journalisées côté serveur et remplacées par une phrase claire : jamais de nom de table ou de contrainte.
 */
function erreur_publique(Throwable $e): string
{
    if (!($e instanceof PDOException)) {
        return $e->getMessage();
    }
    error_log('[N7SL SQL] ' . $e->getMessage());
    $m = $e->getMessage();
    if (str_contains($m, 'Data too long')) {
        return 'Un des champs dépasse la longueur autorisée : raccourcissez le texte saisi.';
    }
    if (str_contains($m, 'Out of range') || str_contains($m, 'Numeric value') || str_contains($m, 'Incorrect decimal')) {
        return 'Une valeur numérique est hors des limites autorisées.';
    }
    if (str_contains($m, 'Incorrect date') || str_contains($m, 'Incorrect time') || str_contains($m, 'Incorrect datetime')) {
        return 'Une date ou une heure saisie est invalide.';
    }
    if (str_contains($m, 'Duplicate entry')) {
        return 'Cet enregistrement existe déjà.';
    }
    if (str_contains($m, 'foreign key')) {
        return 'Un élément sélectionné (club, salle, activité…) n\'existe plus ou est encore utilisé ailleurs.';
    }
    if (str_contains($m, 'Check constraint') || str_contains($m, 'chk_')) {
        return 'Les valeurs saisies ne respectent pas les règles (dates, horaires ou montants).';
    }
    if (str_contains($m, 'Deadlock') || str_contains($m, 'Lock wait timeout')) {
        return 'Le serveur est occupé : réessayez dans un instant.';
    }
    return 'Une erreur technique est survenue. Réessayez ; si elle persiste, contactez l\'administrateur.';
}


// Toute erreur imprévue d'un endpoint JSON devient une réponse propre (jamais de trace PHP ni de message SQL à l'écran).
if (PHP_SAPI !== 'cli') set_exception_handler(static function (Throwable $e): void {
    error_log('[N7SL] ' . get_class($e) . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine());
    if (!headers_sent()) {
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
    }
    echo json_encode(['ok' => false, 'error' => 'Une erreur inattendue est survenue. Réessayez dans un instant ; si elle persiste, prévenez l\'administrateur.', 'code' => 500], JSON_UNESCAPED_UNICODE);
});
