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
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['ok' => false, 'error' => 'Base de données indisponible.']);
        exit;
    }

    return $pdo;
}
