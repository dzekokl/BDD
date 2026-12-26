<?php
// GET salles.php[?id_activite=3]
require __DIR__ . '/../src/salles_lib.php';
$u = require_login();

$effectif = null;
if (!empty($_GET['id_activite'])) {
    $st = db()->prepare('SELECT nb_participants_prevus FROM Activite WHERE id_activite = ?');
    $st->execute([(int)$_GET['id_activite']]);
    $v = $st->fetchColumn();
    $effectif = ($v === false || $v === null) ? null : (int)$v;
}
$salles = db()->query('SELECT id_salle, code, nom_salle, type, capacite, batiment, equipements, disponible
                         FROM Salle ORDER BY code')->fetchAll();
$activites = db()->query("SELECT id_activite, titre, date_debut, date_fin, nb_participants_prevus FROM Activite
    WHERE statut NOT LIKE 'REFUSEE%' AND statut <> 'CLOTUREE' AND date_fin >= CURDATE() ORDER BY date_debut")->fetchAll();
if (!in_array('ADE', $u['roles'], true)) {
    $activites = array_values(array_filter($activites, fn($a) => dirige_activite($u, (int)$a['id_activite'])));
}
repondre(['ok' => true, 'effectif_prevu' => $effectif, 'salles' => $salles, 'activites' => $activites]);
