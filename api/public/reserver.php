<?php
// POST JSON : {id_activite, id_salle, date, debut, fin}
require __DIR__ . '/../src/salles_lib.php';
$u = require_role('PRESIDENT_OU_VICE', 'ADE');
$d = corps_poste();

$idA = (int)($d['id_activite'] ?? 0);
$idS = (int)($d['id_salle'] ?? 0);
$date = (string)($d['date'] ?? '');
$debut = (string)($d['debut'] ?? '');
$fin = (string)($d['fin'] ?? '');
$refus = fn(string $m, int $c = 422) => repondre(['ok' => false, 'error' => $m], $c);

$jour = DateTime::createFromFormat('Y-m-d', $date);
$heure = '/^([01]\d|2[0-3]):[0-5]\d$/';
if (!$jour || $jour->format('Y-m-d') !== $date) $refus('Date invalide.');
if (!preg_match($heure, $debut) || !preg_match($heure, $fin) || $fin <= $debut) $refus('L’heure de fin doit suivre l’heure de début.');
if (!in_array('ADE', $u['roles'], true) && !dirige_activite($u, $idA)) $refus('Cette activité n’est pas celle de votre club.', 403);

$st = db()->prepare("SELECT 1 FROM Activite WHERE id_activite = ? AND ? BETWEEN date_debut AND date_fin
                        AND ? >= CURDATE() AND statut NOT LIKE 'REFUSEE%' AND statut <> 'CLOTUREE'");
$st->execute([$idA, $date, $date]);
if (!$st->fetchColumn()) $refus('Activité fermée, ou date hors de ses dates ou passée.');

$st = db()->prepare('SELECT 1 FROM Salle WHERE id_salle = ? AND disponible = 1');
$st->execute([$idS]);
if (!$st->fetchColumn()) $refus('Salle indisponible.');

try {
    db()->prepare('INSERT INTO Reserver (id_activite, id_salle, date_reservation, heure_debut_res, heure_fin_res)
                   VALUES (?, ?, ?, ?, ?)')->execute([$idA, $idS, $date, $debut, $fin]);
} catch (PDOException $ex) {
    if ($ex->getCode() !== '23000') throw $ex;
    // Même clé : on ne relance que si l'ancienne demande était annulée
    $st = db()->prepare("UPDATE Reserver SET statut_reservation = 'EN_ATTENTE', heure_fin_res = ?
                          WHERE id_activite = ? AND id_salle = ? AND date_reservation = ?
                            AND heure_debut_res = ? AND statut_reservation = 'ANNULEE'");
    $st->execute([$fin, $idA, $idS, $date, $debut]);
    if (!$st->rowCount()) $refus('Cette demande existe déjà.', 409);
}
repondre(['ok' => true, 'statut' => 'EN_ATTENTE'], 201);
