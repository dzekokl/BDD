<?php
declare(strict_types=1);
/**
 * Tests catalogue matériel, besoins et séries de salles.
 * Prérequis : schema.sql importé, config.php créé, serveur lancé : php -S 127.0.0.1:8319 router.php
 * ATTENTION : le test MODIFIE la base. Réimporter schema.sql avant de le relancer.
 */
if (PHP_SAPI !== 'cli') exit;
require_once __DIR__ . '/../src/db.php';

final class Client
{
    private $h;
    public string $csrf = '';
    public function __construct()
    {
        $this->h = curl_init();
        curl_setopt_array($this->h, [CURLOPT_COOKIEFILE => '', CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 10]);
    }
    public function call(string $path, ?array $body = null, bool $csrf = true): array
    {
        curl_setopt($this->h, CURLOPT_URL, 'http://127.0.0.1:8319/api/public/' . $path);
        if ($body !== null) {
            curl_setopt($this->h, CURLOPT_POST, true);
            curl_setopt($this->h, CURLOPT_POSTFIELDS, json_encode($body));
            curl_setopt($this->h, CURLOPT_HTTPHEADER, array_merge(['Content-Type: application/json'], $csrf ? ['X-CSRF-Token: ' . $this->csrf] : []));
        } else {
            curl_setopt($this->h, CURLOPT_HTTPGET, true);
            curl_setopt($this->h, CURLOPT_HTTPHEADER, []);
        }
        $raw = curl_exec($this->h);
        return [curl_getinfo($this->h, CURLINFO_RESPONSE_CODE), json_decode((string)$raw, true) ?? []];
    }
    public static function login(string $user): self
    {
        $c = new self();
        [, $r] = $c->call('login.php', ['email' => $user . '@enset-media.ac.ma', 'password' => 'Demo@2026'], false);
        $c->csrf = $r['csrf'] ?? ($c->call('me.php')[1]['csrf'] ?? '');
        return $c;
    }
}
function check(bool $ok, string $label, $detail = null): void
{
    if ($ok) { echo "[PASS] $label\n"; return; }
    echo "[FAIL] $label\n" . ($detail !== null ? json_encode($detail, JSON_UNESCAPED_UNICODE) . "\n" : '');
    exit(1);
}


$adm = Client::login('admin');
$ade = Client::login('ade');
$club = Client::login('y.bennani');

echo "=== Catalogue ===\n";
[$c, $r] = $adm->call('gestion_materiel.php', ['action' => 'creer', 'categorie' => 'MATERIEL', 'designation' => 'Test rallonge', 'actif' => true]);
check($c === 200 || $c === 201, 'Création d’un élément du catalogue', $r);
[$c] = $club->call('gestion_materiel.php', ['action' => 'creer', 'categorie' => 'MATERIEL', 'designation' => 'Interdit']);
check($c === 403, 'Un club ne gère pas le catalogue');
[$c, $r] = $adm->call('gestion_materiel.php', ['action' => 'creer', 'categorie' => 'MATERIEL', 'designation' => 'Test rallonge']);
check($c >= 400, 'Doublon refusé', $r);

echo "=== Série de salles ===\n";
$serie = ['action' => 'creer_serie', 'prefixe' => 'Salle T', 'de' => 1, 'a' => 20, 'capacite' => 30, 'type' => 'Cours'];
[$c, $r] = $adm->call('gestion_salles.php', $serie);
check($c === 200 || $c === 201, '20 salles créées d’un coup', $r);
$n = (int)db()->query("SELECT COUNT(*) FROM Salle WHERE nom_salle LIKE 'Salle T %' AND capacite = 30")->fetchColumn();
check($n === 20, 'Les 20 salles ont la même capacité', $n);
[$c, $r] = $adm->call('gestion_salles.php', $serie);
check(($c === 200 || $c === 201) && $n === (int)db()->query("SELECT COUNT(*) FROM Salle WHERE nom_salle LIKE 'Salle T %'")->fetchColumn(), 'Relancer la série ne crée pas de doublon', $r);
[$c] = $ade->call('gestion_salles.php', $serie);
check($c === 403, 'Seule l’Administration crée une série');
[$c] = $adm->call('gestion_salles.php', ['a' => 500] + $serie);
check($c === 422, 'Plage trop grande refusée');

echo "=== Besoins d'une activité ===\n";
$n = (int)db()->query("SELECT COUNT(*) FROM Besoin_activite WHERE id_activite = 2")->fetchColumn();
check($n >= 1, 'Les besoins de la démo sont en base', $n);
[$c, $r] = $adm->call('snapshot.php');
check($c === 200 && !empty($r['snapshot']['catalogue']), 'Le snapshot expose le catalogue', array_keys($r));
echo "=== Dernier mot de la Responsable VE ===\n";
$ve = Client::login('rve');
$ids = db()->query('SELECT id_materiel FROM Besoin_activite WHERE id_activite = 5 ORDER BY id_materiel')->fetchAll(PDO::FETCH_COLUMN);
[$c, $r] = $ve->call('changer_statut.php', ['id_activite' => 5, 'decision' => 'ACCEPTE', 'besoins' => [['id_materiel' => (int)$ids[0], 'approuve' => false]]]);
check($c === 200, 'La Responsable VE valide en écartant un élément', $r);
$v = db()->query('SELECT id_materiel, approuve_ve FROM Besoin_activite WHERE id_activite = 5 ORDER BY id_materiel')->fetchAll(PDO::FETCH_KEY_PAIR);
check((int)$v[$ids[0]] === 0 && (int)$v[$ids[1]] === 1, 'Élément écarté = 0, les autres restent accordés', $v);
echo "\nTous les tests du catalogue ont réussi !\n";
