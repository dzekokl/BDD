<?php
declare(strict_types=1);
// POST JSON : {action: creer|modifier|supprimer, id_budget?, annee_universitaire, semestre, montant, date_debut, date_fin}
// Réservé au RVE (gestion de l'enveloppe de subventions ADE). Les décisions du circuit restent hors de son périmètre.
require __DIR__ . '/../src/salles_lib.php';
require_once __DIR__ . '/../src/workflow.php';
$u = require_role('RVE');
$d = corps_poste();
$pdo = db();
$action = $d['action'] ?? '';
$id = (int)($d['id_budget'] ?? 0);

if ($action === 'supprimer' || $action === 'modifier') {
    $st = $pdo->prepare('SELECT * FROM Budget_ADE WHERE id_budget = ?');
    $st->execute([$id]);
    $cur = $st->fetch();
    if (!$cur) repondre(['ok' => false, 'error' => 'Enveloppe introuvable.'], 404);
}
if ($action === 'supprimer') {
    if (subventionsEngagees($pdo, $cur['date_debut'], $cur['date_fin']) > 0) repondre(['ok' => false, 'error' => 'Des subventions ont déjà été accordées sur cette période.'], 409);
    if ((int)$pdo->query('SELECT COUNT(*) FROM Budget_ADE')->fetchColumn() <= 1) repondre(['ok' => false, 'error' => 'Il doit rester au moins une enveloppe.'], 409);
    $pdo->prepare('DELETE FROM Budget_ADE WHERE id_budget = ?')->execute([$id]);
    journaliser($u, 'budget.supprimer', (string)$id);
    repondre(['ok' => true]);
}
if (!in_array($action, ['creer', 'modifier'], true)) repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);

$annee = trim((string)($d['annee_universitaire'] ?? ''));
$sem = (string)($d['semestre'] ?? '');
$montant = (float)($d['montant'] ?? 0);
$du = (string)($d['date_debut'] ?? '');
$au = (string)($d['date_fin'] ?? '');
if (!preg_match('/^\d{4}-\d{4}$/', $annee)) repondre(['ok' => false, 'error' => 'Année universitaire invalide (format 2026-2027).'], 422);
if (!in_array($sem, ['S1', 'S2'], true)) repondre(['ok' => false, 'error' => 'Semestre invalide (S1 ou S2).'], 422);
if ($montant <= 0) repondre(['ok' => false, 'error' => 'Le montant doit être positif.'], 422);
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $du) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $au) || $au <= $du) repondre(['ok' => false, 'error' => 'Période invalide.'], 422);
$st = $pdo->prepare('SELECT COUNT(*) FROM Budget_ADE WHERE id_budget <> ? AND date_debut <= ? AND date_fin >= ?');
$st->execute([$id, $au, $du]);
if ((int)$st->fetchColumn()) repondre(['ok' => false, 'error' => 'Cette période chevauche une autre enveloppe.'], 409);

try {
    if ($action === 'creer') {
        $pdo->prepare('INSERT INTO Budget_ADE (annee_universitaire, semestre, montant, date_debut, date_fin) VALUES (?,?,?,?,?)')->execute([$annee, $sem, $montant, $du, $au]);
        journaliser($u, 'budget.creer', "$annee $sem", (string)$montant);
        repondre(['ok' => true, 'id_budget' => (int)$pdo->lastInsertId()]);
    }
    $engage = subventionsEngagees($pdo, $du, $au);
    if ($montant + 0.001 < $engage) repondre(['ok' => false, 'error' => sprintf('Le montant ne peut pas être inférieur aux subventions déjà accordées (%s MAD).', number_format($engage, 2, ',', ' '))], 409);
    $pdo->prepare('UPDATE Budget_ADE SET annee_universitaire=?, semestre=?, montant=?, date_debut=?, date_fin=? WHERE id_budget=?')->execute([$annee, $sem, $montant, $du, $au, $id]);
    journaliser($u, 'budget.modifier', (string)$id, "$annee $sem $montant");
    repondre(['ok' => true]);
} catch (PDOException $e) {
    repondre(['ok' => false, 'error' => 'Enregistrement impossible (période déjà définie pour ce semestre ?).'], 409);
}
