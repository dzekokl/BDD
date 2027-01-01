<?php
/**
 * Installation locale en une commande (aucun client mysql requis).
 *
 *   php install.php                 base VIDE de départ (club N7GD + 6 comptes, mot de passe à changer)   [défaut]
 *   php install.php --demo          jeu de DÉMONSTRATION (comptes y.bennani@…, activités d'exemple)
 *
 * Options : --root-user=root --root-pass= --host=127.0.0.1 --port=3306 --socket=/chemin/mysqld.sock (Linux) --yes (sans question)
 * Ce script : vérifie PHP, importe la base `n7sl` (ATTENTION : efface les données existantes),
 * crée l'utilisateur SQL limité `n7sl_app`, écrit api/config/config.php, prépare storage/.
 */
declare(strict_types=1);
if (PHP_VERSION_ID < 80000) { fwrite(STDERR, "PHP 8.0 ou plus recent est requis (version actuelle : " . PHP_VERSION . ").\n"); exit(1); }
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$opt = [];
foreach (array_slice($argv, 1) as $a) {
    if (preg_match('/^--([a-z-]+)(?:=(.*))?$/', $a, $m)) { $opt[$m[1]] = $m[2] ?? '1'; }
}
$root = __DIR__;
$prod = !isset($opt['demo']);   // défaut = base de production (comptes N7GD, aucune donnée d'exemple)
$host = $opt['host'] ?? '127.0.0.1';
$port = (int)($opt['port'] ?? 3306);
$ru   = $opt['root-user'] ?? 'root';
$rp   = $opt['root-pass'] ?? '';
$yes  = isset($opt['yes']);
function say(string $s): void { echo $s . PHP_EOL; }
function fail(string $s) { fwrite(STDERR, "\n✗ $s\n"); exit(1); }

say("== Installation N7SL ==");
if (PHP_VERSION_ID < 80000) { fail('PHP 8.0 ou plus récent est requis (version actuelle : ' . PHP_VERSION . ').'); }
foreach (['pdo_mysql', 'mbstring', 'json'] as $ext) {
    if (!extension_loaded($ext)) { fail("L'extension PHP « $ext » est absente. Avec XAMPP : décommentez extension=$ext dans php.ini."); }
}
say('✓ PHP ' . PHP_VERSION);

$sqlFile = $root . '/api/sql/' . ($prod ? 'production.sql' : 'schema.sql');
if (!is_file($sqlFile)) { fail("Fichier SQL introuvable : $sqlFile"); }
if (!$yes && stream_isatty(STDIN)) {
    say("\nCette opération EFFACE la base « n7sl » si elle existe (" . ($prod ? 'base vide de production N7GD' : 'données de démonstration') . ').');
    echo 'Continuer ? [o/N] ';
    $r = strtolower(trim((string)fgets(STDIN)));
    if (!in_array($r, ['o', 'oui', 'y', 'yes'], true)) { say('Annulé.'); exit(0); }
}

try {
    $dsn = isset($opt['socket']) ? 'mysql:unix_socket=' . $opt['socket'] . ';charset=utf8mb4' : "mysql:host=$host;port=$port;charset=utf8mb4";
    $pdo = new PDO($dsn, $ru, $rp, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::MYSQL_ATTR_MULTI_STATEMENTS => false]);
} catch (PDOException $e) {
    fail("Connexion à MySQL impossible ($host:$port, utilisateur $ru).\n  → Démarrez MySQL (XAMPP : bouton Start de « MySQL ») ou précisez --root-pass=... --port=...\n  Détail : " . $e->getMessage());
}
say("✓ MySQL joignable ($host:$port)");

/** exécute un script SQL en gérant DELIMITER (déclencheurs) */
function run_sql(PDO $pdo, string $file): int {
    $delim = ';'; $buf = ''; $n = 0;
    foreach (preg_split('/\R/u', (string)file_get_contents($file)) as $line) {
        if (preg_match('/^\s*DELIMITER\s+(\S+)\s*$/i', $line, $m)) { $delim = $m[1]; continue; }
        if ($buf === '' && (trim($line) === '' || str_starts_with(ltrim($line), '--'))) { continue; }
        $buf .= $line . "\n";
        $t = rtrim($buf);
        if (str_ends_with($t, $delim)) {
            $stmt = trim(substr($t, 0, -strlen($delim)));
            if ($stmt !== '') { $pdo->exec($stmt); $n++; }
            $buf = '';
        }
    }
    if (trim($buf) !== '') { $pdo->exec($buf); $n++; }
    return $n;
}
try {
    $n = run_sql($pdo, $sqlFile);
} catch (PDOException $e) {
    fail('Import SQL interrompu : ' . $e->getMessage());
}
say("✓ Base « n7sl » importée ($n instructions, " . ($prod ? 'production' : 'démonstration') . ')');

// utilisateur SQL limité + mot de passe aléatoire
$cfgFile = $root . '/api/config/config.php';
$pass = bin2hex(random_bytes(12));
if (is_file($cfgFile)) {
    $old = (require $cfgFile)['db'] ?? [];
    if (!empty($old['pass']) && $old['pass'] !== 'CHANGER_MOI' && ($old['user'] ?? '') === 'n7sl_app') { $pass = (string)$old['pass']; }
}
$q = static fn (string $v): string => $pdo->quote($v);
foreach (['127.0.0.1', 'localhost'] as $h) {
    $pdo->exec('CREATE USER IF NOT EXISTS ' . $q('n7sl_app') . '@' . $q($h) . ' IDENTIFIED BY ' . $q($pass));
    $pdo->exec('ALTER USER ' . $q('n7sl_app') . '@' . $q($h) . ' IDENTIFIED BY ' . $q($pass));
    $pdo->exec('GRANT SELECT, INSERT, UPDATE, DELETE ON n7sl.* TO ' . $q('n7sl_app') . '@' . $q($h));
}
$pdo->exec('FLUSH PRIVILEGES');
say('✓ Utilisateur SQL « n7sl_app » (droits limités)');

// config.php à partir de l'exemple
$cfg = (string)file_get_contents($root . '/api/config/config.example.php');
$cfg = str_replace(["'host'    => '127.0.0.1'", "'port'    => 3306", "'CHANGER_MOI'"], ["'host'    => " . var_export($host, true), "'port'    => $port", var_export($pass, true)], $cfg);
$cfg = str_replace("'base_url' => 'http://localhost:8080'", "'base_url' => 'http://127.0.0.1:8080'", $cfg);
if ($prod) { $cfg = preg_replace("/'bilan_avant_fin_autorise' => true,[^\n]*/", "'bilan_avant_fin_autorise' => false,", $cfg); }
if (!is_dir(dirname($cfgFile))) { mkdir(dirname($cfgFile), 0775, true); }
file_put_contents($cfgFile, $cfg);
say('✓ api/config/config.php écrit');

foreach (['storage', 'storage/documents', 'storage/photos'] as $d) {
    if (!is_dir("$root/$d")) { mkdir("$root/$d", 0775, true); }
}
say('✓ Dossiers storage/ prêts');

say("\n== Terminé ==");
say('Lancer le site :   php -S 127.0.0.1:8080 router.php     (ou start.bat / ./start.sh)');
say('Puis ouvrir :      http://127.0.0.1:8080/auth.html');
if ($prod) {
    say('Comptes : president.n7gd@, parrain.n7gd@, ade@, rve@, admin@, sg@ (@enset-media.ac.ma) — mot de passe Demo@2026, à changer à la première connexion.');
} else {
    say('Comptes de démo : y.bennani@, s.elamrani@, ade@, rve@, admin@, sg@ (@enset-media.ac.ma) — mot de passe Demo@2026.');
}
