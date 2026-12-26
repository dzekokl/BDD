<?php
declare(strict_types=1);
// POST JSON : {action: creer|modifier, id_salle?, nom_salle, type, capacite, batiment, equipements, disponible}
// Réservé à l'ADMINISTRATION. Une salle ne devient pas indisponible tant qu'elle a des réservations à venir.
require __DIR__ . '/../src/salles_lib.php';
$u = require_role('ADMINISTRATION');
$d = corps_poste();
$pdo = db();

$nom = trim((string)($d['nom_salle'] ?? ''));
$cap = (int)($d['capacite'] ?? 0);
if (mb_strlen($nom) < 2) repondre(['ok' => false, 'error' => 'Nom de salle requis (2 caractères minimum).'], 422);
if ($cap < 1) repondre(['ok' => false, 'error' => 'Capacité : 1 minimum.'], 422);
$type = trim((string)($d['type'] ?? '')) ?: null;
$bat = trim((string)($d['batiment'] ?? '')) ?: null;
$eq = trim((string)($d['equipements'] ?? '')) ?: null;
$dispo = array_key_exists('disponible', $d) ? ((int)(bool)$d['disponible']) : 1;

try {
    if (($d['action'] ?? '') === 'creer') {
        $code = strtoupper(substr(preg_replace('/[^A-Za-z0-9]+/', '-', iconv('UTF-8', 'ASCII//TRANSLIT', $nom) ?: $nom), 0, 20));
        $code = trim($code, '-') ?: 'SALLE';
        $st = $pdo->prepare('SELECT COUNT(*) FROM Salle WHERE code = ?');
        $st->execute([$code]);
        if ((int)$st->fetchColumn() > 0) $code = substr($code, 0, 16) . '-' . random_int(100, 999);
        $pdo->prepare('INSERT INTO Salle (code, nom_salle, type, capacite, batiment, equipements, disponible) VALUES (?,?,?,?,?,?,?)')
            ->execute([$code, $nom, $type, $cap, $bat, $eq, $dispo]);
        journaliser($u, 'salle.creer', $code, $nom);
        repondre(['ok' => true, 'id_salle' => (int)$pdo->lastInsertId(), 'code' => $code]);
    }
    if (($d['action'] ?? '') === 'modifier') {
        $id = (int)($d['id_salle'] ?? 0);
        $st = $pdo->prepare('SELECT COUNT(*) FROM Salle WHERE id_salle = ?');
        $st->execute([$id]);
        if (!(int)$st->fetchColumn()) repondre(['ok' => false, 'error' => 'Salle introuvable.'], 404);
        if (!$dispo) {
            $st = $pdo->prepare("SELECT COUNT(*) FROM Reserver WHERE id_salle = ? AND date_reservation >= CURDATE() AND statut_reservation <> 'ANNULEE'");
            $st->execute([$id]);
            $n = (int)$st->fetchColumn();
            if ($n) repondre(['ok' => false, 'error' => "$n réservation(s) à venir : déplacez-les avant de rendre la salle indisponible."], 409);
        }
        $pdo->prepare('UPDATE Salle SET nom_salle=?, type=?, capacite=?, batiment=?, equipements=?, disponible=? WHERE id_salle=?')
            ->execute([$nom, $type, $cap, $bat, $eq, $dispo, $id]);
        journaliser($u, 'salle.modifier', (string)$id, $nom);
        repondre(['ok' => true]);
    }
} catch (PDOException $e) {
    repondre(['ok' => false, 'error' => 'Enregistrement impossible (nom ou code déjà utilisé ?).'], 409);
}
repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
