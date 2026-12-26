<?php
// POST JSON : {id_activite, id_salle, date, debut, action: "confirmer" | "refuser"}
require __DIR__ . '/../src/salles_lib.php';
require_role('ADE');
$d = corps_poste();

$action = $d['action'] ?? '';
if (!in_array($action, ['confirmer', 'refuser'], true)) repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
$cle = [(int)($d['id_activite'] ?? 0), (int)($d['id_salle'] ?? 0), (string)($d['date'] ?? ''), (string)($d['debut'] ?? '')];
$ou = 'id_activite = ? AND id_salle = ? AND date_reservation = ? AND heure_debut_res = ?';
$statut = $action === 'confirmer' ? 'CONFIRMEE' : 'ANNULEE';

$pdo = db();
$pdo->beginTransaction();
try {
    // Verrou sur la salle : deux confirmations simultanées passent l'une après l'autre
    $pdo->prepare('SELECT id_salle FROM Salle WHERE id_salle = ? FOR UPDATE')->execute([$cle[1]]);
    $st = $pdo->prepare("SELECT * FROM Reserver WHERE $ou AND statut_reservation = 'EN_ATTENTE' FOR UPDATE");
    $st->execute($cle);
    $r = $st->fetch();
    $erreur = $r ? null : 'Demande introuvable ou déjà traitée.';

    if (!$erreur && $statut === 'CONFIRMEE') {
        $st = $pdo->prepare("SELECT 1 FROM Reserver WHERE id_salle = ? AND date_reservation = ?
                               AND statut_reservation = 'CONFIRMEE'
                               AND heure_debut_res < ? AND heure_fin_res > ? LIMIT 1 FOR UPDATE");
        $st->execute([$r['id_salle'], $r['date_reservation'], $r['heure_fin_res'], $r['heure_debut_res']]);
        if ($st->fetchColumn()) $erreur = 'La salle est déjà prise sur ce créneau.';
    }
    if (!$erreur && $statut === 'CONFIRMEE') {
        $st = $pdo->prepare('SELECT disponible FROM Salle WHERE id_salle = ?');
        $st->execute([$r['id_salle']]);
        if (!$st->fetchColumn()) $erreur = 'Salle indisponible.';
    }
    if (!$erreur) {
        $pdo->prepare("UPDATE Reserver SET statut_reservation = ? WHERE $ou")->execute([$statut, ...$cle]);
    }
    $pdo->commit();
} catch (Throwable $ex) {
    $pdo->rollBack();
    throw $ex;
}
if ($erreur) repondre(['ok' => false, 'error' => $erreur], 409);
repondre(['ok' => true, 'statut' => $statut]);
