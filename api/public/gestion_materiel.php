<?php
declare(strict_types=1);
// Catalogue du matériel et de la logistique (liste de choix des clubs et de l'ADE).
// POST JSON : {action: creer|modifier|supprimer, id_materiel?, categorie: MATERIEL|LOGISTIQUE, designation, actif}
// Réservé à la Vice-Direction (ADMINISTRATION). Un élément déjà demandé est désactivé plutôt que supprimé.
require __DIR__ . '/../src/salles_lib.php';
$u = require_role('ADMINISTRATION', 'SG');
$d = corps_poste();
$pdo = db();
$act = (string)($d['action'] ?? '');

if ($act === 'creer' || $act === 'modifier') {
    $cat = strtoupper(trim((string)($d['categorie'] ?? '')));
    $des = trim((string)($d['designation'] ?? ''));
    if (!in_array($cat, ['MATERIEL', 'LOGISTIQUE'], true)) repondre(['ok' => false, 'error' => 'Catégorie invalide.', 'field' => 'categorie'], 422);
    if (mb_strlen($des) < 3 || mb_strlen($des) > 120) repondre(['ok' => false, 'error' => 'Désignation : de 3 à 120 caractères.', 'field' => 'designation'], 422);
    $actif = array_key_exists('actif', $d) ? ((int)(bool)$d['actif']) : 1;
    try {
        if ($act === 'creer') {
            $pdo->prepare('INSERT INTO Materiel (categorie, designation, actif) VALUES (?,?,?)')->execute([$cat, $des, $actif]);
            $id = (int)$pdo->lastInsertId();
            journaliser($u, 'catalogue.creer', (string)$id, "$cat $des");
            repondre(['ok' => true, 'id_materiel' => $id]);
        }
        $id = (int)($d['id_materiel'] ?? 0);
        $st = $pdo->prepare('UPDATE Materiel SET categorie = ?, designation = ?, actif = ? WHERE id_materiel = ?');
        $st->execute([$cat, $des, $actif, $id]);
        journaliser($u, 'catalogue.modifier', (string)$id, "$cat $des");
        repondre(['ok' => true]);
    } catch (PDOException $e) {
        repondre(['ok' => false, 'error' => 'Cette désignation existe déjà dans cette catégorie.', 'field' => 'designation'], 409);
    }
}
if ($act === 'supprimer') {
    $id = (int)($d['id_materiel'] ?? 0);
    $st = $pdo->prepare('SELECT COUNT(*) FROM Besoin_activite WHERE id_materiel = ?');
    $st->execute([$id]);
    if ((int)$st->fetchColumn() > 0) {
        $pdo->prepare('UPDATE Materiel SET actif = 0 WHERE id_materiel = ?')->execute([$id]);
        journaliser($u, 'catalogue.desactiver', (string)$id);
        repondre(['ok' => true, 'desactive' => true]);
    }
    $pdo->prepare('DELETE FROM Materiel WHERE id_materiel = ?')->execute([$id]);
    journaliser($u, 'catalogue.supprimer', (string)$id);
    repondre(['ok' => true]);
}
repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
