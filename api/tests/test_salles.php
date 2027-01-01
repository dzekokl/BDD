<?php
declare(strict_types=1);
/**
 * Tests du module salles et réservations.
 * Prérequis : schema.sql importé, config.php créé, serveur lancé : php -S 127.0.0.1:8080 router.php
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
        curl_setopt($this->h, CURLOPT_URL, 'http://127.0.0.1:8080/api/public/' . $path);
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

$jour = (new DateTime('+14 days'))->format('Y-m-d');
$pres = Client::login('s.elidrissi');   // vice-présidente club Info & IA (activité 4)
$autre = Client::login('y.bennani');    // président d'un autre club
$ade = Client::login('ade');
$adm = Client::login('admin');
$ve = Client::login('rve');

echo "=== Lecture ===\n";
[$c, $r] = $ade->call('salles.php');
check($c === 200 && count($r['salles']) >= 6, 'L’ADE voit le catalogue des salles', $r);
[$c, $r] = $ade->call('reservations.php');
check($c === 200 && isset($r['reservations']), 'L’ADE voit le calendrier', $r);

echo "=== Demandes ===\n";
$demande = ['id_activite' => 4, 'id_salle' => 2, 'date' => $jour, 'debut' => '14:00', 'fin' => '16:00'];
[$c, $r] = $pres->call('reserver.php', $demande);
check($c === 201, 'Le club demande une salle', $r);
[$c] = $pres->call('reserver.php', $demande);
check($c === 409, 'Une demande identique est refusée');
[$c] = $autre->call('reserver.php', $demande);
check($c === 403, 'Un autre club ne peut pas demander pour cette activité');
[$c] = $pres->call('reserver.php', ['id_salle' => 6] + $demande);
check($c === 422, 'Une salle indisponible est refusée');
[$c] = $pres->call('reserver.php', ['debut' => '16:00', 'fin' => '15:00'] + $demande);
check($c === 422, 'Des heures inversées sont refusées');
[$c, $r] = $ade->call('reserver.php', ['debut' => '09:00', 'fin' => '10:00'] + $demande);
check($c === 201, 'L’ADE peut demander une salle comme un club', $r);
[$c] = $pres->call('reserver.php', ['debut' => '15:00', 'fin' => '17:00'] + $demande);
check($c === 201, 'Une 2e demande chevauchante reste en attente');

echo "=== Droits de décision ===\n";
$cle = ['id_activite' => 4, 'id_salle' => 2, 'date' => $jour];
foreach ([['pres', $pres], ['rve', $ve]] as [$nom, $cl]) {
    [$c] = $cl->call('decider_reservation.php', $cle + ['debut' => '14:00', 'action' => 'confirmer']);
    check($c === 403, "$nom ne peut pas décider");
}
[$c] = $ade->call('decider_reservation.php', $cle + ['debut' => '14:00', 'action' => 'confirmer']);
check($c === 403, 'L’ADE ne peut pas confirmer une salle');
[$c, $r] = $ade->call('decider_reservation.php', $cle + ['debut' => '14:00', 'action' => 'refuser']);
check($c === 403, 'L’ADE ne peut pas refuser une salle libre', $r);
[$c] = $ade->call('decider_reservation.php', $cle + ['debut' => '14:00', 'action' => 'affecter', 'id_salle_nouvelle' => 3]);
check($c === 403, 'L’ADE ne peut pas affecter une salle');

echo "=== Confirmation par l’Administration ===\n";
[$c, $r] = $adm->call('decider_reservation.php', $cle + ['debut' => '14:00', 'action' => 'confirmer']);
check($c === 200 && $r['statut'] === 'CONFIRMEE', 'L’Administration confirme', $r);
[$c] = $adm->call('decider_reservation.php', $cle + ['debut' => '15:00', 'action' => 'confirmer']);
check($c === 409, 'Chevauchement avec une réservation confirmée refusé');
[$c] = $adm->call('decider_reservation.php', $cle + ['debut' => '14:00', 'action' => 'confirmer']);
check($c === 409, 'Une demande déjà traitée est refusée');

echo "=== Refus par l’ADE : seulement si la salle est déjà prise ===\n";
// Une AUTRE activité (10) déjà approuvée occupe la salle 2 de 15h à 17h ce jour-là
db()->prepare("INSERT INTO Reserver (id_activite, id_salle, date_reservation, heure_debut_res, heure_fin_res, statut_reservation)
               VALUES (10, 2, ?, '15:00', '17:00', 'CONFIRMEE')")->execute([$jour]);
[$c, $r] = $ade->call('decider_reservation.php', $cle + ['debut' => '15:00', 'action' => 'refuser']);
check($c === 200 && $r['statut'] === 'ANNULEE', 'L’ADE refuse une demande dont la salle est prise par une activité approuvée', $r);
[$c, $r] = $ade->call('decider_reservation.php', $cle + ['debut' => '09:00', 'action' => 'refuser']);
check($c === 403, 'L’ADE ne peut pas refuser la demande de 9h (salle libre)', $r);

echo "=== Affecter ou suggérer une autre salle ===\n";
$cle3 = ['id_activite' => 4, 'id_salle' => 2, 'date' => $jour, 'debut' => '09:00'];
[$c, $r] = $adm->call('decider_reservation.php', $cle3 + ['action' => 'suggerer', 'id_salle_nouvelle' => 2]);
check($c === 422, 'Suggérer la même salle est refusé');
[$c, $r] = $adm->call('decider_reservation.php', $cle3 + ['action' => 'suggerer', 'id_salle_nouvelle' => 6]);
check($c === 422, 'Suggérer une salle indisponible est refusé', $r);
[$c, $r] = $adm->call('decider_reservation.php', $cle3 + ['action' => 'suggerer', 'id_salle_nouvelle' => 3]);
check($c === 422, 'Suggérer une salle trop petite est refusé (effectif 150)', $r);
[$c, $r] = $adm->call('decider_reservation.php', $cle3 + ['action' => 'suggerer', 'id_salle_nouvelle' => 5, 'message' => 'Plus grande']);
check($c === 200 && $r['suggestion'] === 'AMPHI-B', 'L’Administration suggère une autre salle', $r);
$nb = (int)db()->query("SELECT COUNT(*) FROM Notification n JOIN Personne p ON p.id_personne = n.id_personne
                         WHERE p.email = 's.elidrissi@enset-media.ac.ma' AND n.id_activite = 4 AND n.message LIKE 'Salle suggérée%'")->fetchColumn();
check($nb === 1, 'Le club est notifié de la suggestion');
[$c, $r] = $adm->call('decider_reservation.php', $cle3 + ['action' => 'affecter', 'id_salle_nouvelle' => 5, 'confirmer' => true]);
check($c === 200 && $r['statut'] === 'CONFIRMEE' && $r['id_salle'] === 5, 'L’Administration affecte et confirme une autre salle', $r);
$salle = (int)db()->query("SELECT id_salle FROM Reserver WHERE id_activite = 4 AND date_reservation = '$jour' AND heure_debut_res = '09:00:00'")->fetchColumn();
check($salle === 5, 'La réservation pointe bien vers la nouvelle salle');

echo "=== Relance après annulation ===\n";
[$c] = $pres->call('reserver.php', ['debut' => '15:00', 'fin' => '17:00'] + $demande);
check($c === 201, 'Une demande annulée peut être relancée');
[$c, $r] = $pres->call('reserver.php', ['debut' => '10:00', 'fin' => '11:00'] + $demande, false);
check($c === 403, 'Sans jeton CSRF, la demande est refusée');

echo "\nTous les tests du module salles sont passés.\n";
