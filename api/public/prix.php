<?php
declare(strict_types=1);
// POST JSON : {action: ajouter|supprimer, id_activite?, intitule, rang?, montant?, cne?, id_prix?}
// Président / vice-président d'un club organisateur, sur une activité acceptée ou clôturée.
require __DIR__ . '/../src/personnes.php';
require_once __DIR__ . '/../src/acces.php';
$u = require_login();
$d = corps_poste();
$pdo = db();
if (($d['action'] ?? '') === 'supprimer') {
    $s = $pdo->prepare('SELECT id_activite FROM Prix WHERE id_prix = ?'); $s->execute([(int)($d['id_prix'] ?? 0)]);
    $ida = (int)$s->fetchColumn();
    if (!$ida) repondre(['ok' => false, 'error' => 'Prix introuvable.'], 404);
    if (!m6_peut_ecrire_activite($u, $ida)) repondre(['ok' => false, 'error' => 'Action réservée au bureau du club organisateur.'], 403);
    $sa = $pdo->prepare('SELECT statut FROM Activite WHERE id_activite = ?'); $sa->execute([$ida]);
    if ($sa->fetchColumn() === 'CLOTUREE') repondre(['ok' => false, 'error' => 'Le bilan est clôturé : les prix ne peuvent plus être modifiés.'], 409);
    $pdo->prepare('DELETE FROM Prix WHERE id_prix = ?')->execute([(int)$d['id_prix']]);
    repondre(['ok' => true]);
}
if (($d['action'] ?? '') !== 'ajouter') repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
$ida = (int)($d['id_activite'] ?? 0);
if (!m6_peut_ecrire_activite($u, $ida)) repondre(['ok' => false, 'error' => 'Action réservée au bureau du club organisateur.'], 403);
$s = $pdo->prepare('SELECT statut FROM Activite WHERE id_activite = ?'); $s->execute([$ida]);
$st0 = $s->fetchColumn();
if ($st0 === 'CLOTUREE') repondre(['ok' => false, 'error' => 'Le bilan est clôturé : les prix ne peuvent plus être modifiés.'], 409);
if ($st0 !== 'ACCEPTEE') repondre(['ok' => false, 'error' => 'Seules les activités acceptées peuvent recevoir un prix.'], 409);
$titre = trim((string)($d['intitule'] ?? ''));
if (mb_strlen($titre) < 3) repondre(['ok' => false, 'error' => 'Intitulé du prix requis.', 'field' => 'title'], 422);
$rang = ($d['rang'] ?? '') === '' || $d['rang'] === null ? null : (int)$d['rang'];
if ($rang !== null && $rang < 1) repondre(['ok' => false, 'error' => 'Rang : 1 minimum.', 'field' => 'rank'], 422);
$montant = ($d['montant'] ?? '') === '' || $d['montant'] === null ? null : (float)$d['montant'];
if ($montant !== null && $montant < 0) repondre(['ok' => false, 'error' => 'Montant invalide.', 'field' => 'amount'], 422);
$ide = null; $nom = null;
if (!empty($d['cne'])) {
    $s = $pdo->prepare('SELECT e.id_etudiant, CONCAT(p.prenom, \' \', p.nom) FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE e.cne = ?');
    $s->execute([strtoupper(trim((string)$d['cne']))]); $r = $s->fetch(PDO::FETCH_NUM);
    if (!$r) repondre(['ok' => false, 'error' => 'Lauréat introuvable dans le registre étudiant (CNE inconnu).', 'field' => 'cne'], 404);
    [$ide, $nom] = $r;
}
$pdo->prepare('INSERT INTO Prix (id_activite, intitule, rang, laureat, id_etudiant, montant, description) VALUES (?,?,?,?,?,?,?)')->execute([$ida, mb_substr($titre, 0, 150), $rang, $nom, $ide, $montant, trim((string)($d['description'] ?? '')) === '' ? null : mb_substr(trim((string)$d['description']), 0, 300)]);
journaliser($u, 'prize.add', (string)$ida, $titre);
repondre(['ok' => true, 'id_prix' => (int)$pdo->lastInsertId()]);
