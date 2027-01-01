<?php
declare(strict_types=1);
// POST JSON : {action: creer|creer_serie|modifier|bloquer|debloquer, id_salle?, nom_salle, type, capacite, batiment, equipements, disponible}
// Réservé à l'ADMINISTRATION. Une salle ne devient pas indisponible tant qu'elle a des réservations à venir.
require __DIR__ . '/../src/salles_lib.php';
$u = require_role('ADMINISTRATION');
$d = corps_poste();
$pdo = db();

// --- Blocage de créneaux (examens, maintenance…) ---
$act0 = (string)($d['action'] ?? '');
if ($act0 === 'bloquer') {
    $ids = (int)($d['id_salle'] ?? 0); $date = (string)($d['date'] ?? '');
    $hd = substr((string)($d['heure_debut'] ?? ''), 0, 5); $hf = substr((string)($d['heure_fin'] ?? ''), 0, 5);
    $motif = trim((string)($d['motif'] ?? ''));
    $st = $pdo->prepare('SELECT nom_salle FROM Salle WHERE id_salle = ?'); $st->execute([$ids]);
    $nomSalle = $st->fetchColumn();
    if ($nomSalle === false) repondre(['ok' => false, 'error' => 'Salle inconnue.'], 404);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || $date < date('Y-m-d')) repondre(['ok' => false, 'error' => 'La date ne peut pas être dans le passé.', 'field' => 'date'], 422);
    if (!preg_match('/^\d{2}:\d{2}$/', $hd) || !preg_match('/^\d{2}:\d{2}$/', $hf) || $hf <= $hd) repondre(['ok' => false, 'error' => 'La fin doit être après le début.', 'field' => 'end'], 422);
    if (mb_strlen($motif) < 5) repondre(['ok' => false, 'error' => 'Motif requis (5 caractères minimum).', 'field' => 'reason'], 422);
    $pdo->beginTransaction();
    $pdo->prepare('SELECT id_salle FROM Salle WHERE id_salle = ? FOR UPDATE')->execute([$ids]);
    if ($m = salle_bloquee($pdo, $ids, $date, $hd, $hf)) { $pdo->rollBack(); repondre(['ok' => false, 'error' => "Ce créneau chevauche déjà un blocage ($m)."], 409); }
    $st = $pdo->prepare("SELECT a.titre FROM Reserver r JOIN Activite a ON a.id_activite = r.id_activite WHERE r.id_salle = ? AND r.date_reservation = ? AND r.statut_reservation = 'CONFIRMEE' AND r.heure_debut_res < ? AND r.heure_fin_res > ? LIMIT 1");
    $st->execute([$ids, $date, $hf, $hd]);
    if ($t = $st->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => "Ce créneau chevauche l'activité confirmée « $t »."], 409); }
    $pdo->prepare('INSERT INTO Creneau_bloque (id_salle, date_blocage, heure_debut, heure_fin, motif, id_personne) VALUES (?,?,?,?,?,?)')
        ->execute([$ids, $date, $hd, $hf, mb_substr($motif, 0, 120), $u['id_personne']]);
    $idB = (int)$pdo->lastInsertId();
    journaliser($u, 'salle.bloquer', (string)$ids, "$date $hd-$hf $motif");
    $pdo->commit();
    repondre(['ok' => true, 'id_blocage' => $idB]);
}
if ($act0 === 'debloquer') {
    $idb = (int)($d['id_blocage'] ?? 0);
    $st = $pdo->prepare('DELETE FROM Creneau_bloque WHERE id_blocage = ?'); $st->execute([$idb]);
    if (!$st->rowCount()) repondre(['ok' => false, 'error' => 'Blocage introuvable.'], 404);
    journaliser($u, 'salle.debloquer', (string)$idb);
    repondre(['ok' => true]);
}

// --- Création en série : « Salle 1 » à « Salle 20 », même capacité, seul le numéro change ---
if ($act0 === 'creer_serie') {
    $pref = trim((string)($d['prefixe'] ?? ''));
    $de = (int)($d['de'] ?? 0); $a = (int)($d['a'] ?? 0); $cap = (int)($d['capacite'] ?? 0);
    if (mb_strlen($pref) < 2 || mb_strlen($pref) > 60) repondre(['ok' => false, 'error' => 'Préfixe requis (2 à 60 caractères), ex. « Salle ».', 'field' => 'prefixe'], 422);
    if ($de < 1 || $a < $de) repondre(['ok' => false, 'error' => 'Plage invalide : « de » doit être ≥ 1 et « à » ≥ « de ».', 'field' => 'a'], 422);
    if ($a - $de + 1 > 100) repondre(['ok' => false, 'error' => '100 salles maximum par série.', 'field' => 'a'], 422);
    if ($cap < 1 || $cap > 2000) repondre(['ok' => false, 'error' => 'Capacité : de 1 à 2000.', 'field' => 'capacity'], 422);
    $type = trim((string)($d['type'] ?? '')) ?: null; $bat = trim((string)($d['batiment'] ?? '')) ?: null; $eq = trim((string)($d['equipements'] ?? '')) ?: null;
    $dispo = array_key_exists('disponible', $d) ? ((int)(bool)$d['disponible']) : 1;
    $racine = strtoupper(trim(preg_replace('/[^A-Za-z0-9]+/', '-', iconv('UTF-8', 'ASCII//TRANSLIT', $pref) ?: $pref), '-')) ?: 'SALLE';
    $racine = substr($racine, 0, 12);
    $pdo->beginTransaction();
    $cree = 0; $ignorees = [];
    $ex = $pdo->prepare('SELECT COUNT(*) FROM Salle WHERE nom_salle = ? OR code = ?');
    $ins = $pdo->prepare('INSERT INTO Salle (code, nom_salle, type, capacite, batiment, equipements, disponible) VALUES (?,?,?,?,?,?,?)');
    for ($n = $de; $n <= $a; $n++) {
        $nomN = "$pref $n"; $codeN = "$racine-$n";
        $ex->execute([$nomN, $codeN]);
        if ((int)$ex->fetchColumn()) { $ignorees[] = $nomN; continue; }
        $ins->execute([$codeN, $nomN, $type, $cap, $bat, $eq, $dispo]);
        $cree++;
    }
    journaliser($u, 'salle.creer_serie', "$pref $de-$a", "$cree créée(s), capacité $cap");
    $pdo->commit();
    repondre(['ok' => true, 'creees' => $cree, 'ignorees' => $ignorees]);
}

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
