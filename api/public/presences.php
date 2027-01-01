<?php
declare(strict_types=1);
// POST JSON : {action: pointer|retirer, id_activite, ...}
//  pointer : lignes [{cne|id_etudiant, present}]  → {pointes, inconnus:[{ligne, cne}]}
//  retirer : id_etudiant
// Réservé au président / vice-président d'un club organisateur, une fois l'activité commencée.
require __DIR__ . '/../src/personnes.php';
require_once __DIR__ . '/../src/acces.php';
$u = require_login();
$d = corps_poste();
$pdo = db();
$ida = (int)($d['id_activite'] ?? 0);
if (!m6_peut_ecrire_activite($u, $ida)) repondre(['ok' => false, 'error' => 'Action réservée au bureau du club organisateur.'], 403);
$s = $pdo->prepare('SELECT statut, date_debut FROM Activite WHERE id_activite = ?'); $s->execute([$ida]);
$act = $s->fetch();
if (!$act || !in_array($act['statut'], ['ACCEPTEE', 'CLOTUREE'], true)) repondre(['ok' => false, 'error' => 'Activité non éligible.'], 409);
if ($act['statut'] === 'CLOTUREE') repondre(['ok' => false, 'error' => 'Le bilan est clôturé : les présences ne peuvent plus être modifiées. Demandez à la Responsable de la Vie Estudiantine de le rouvrir si une correction est nécessaire.'], 409);
if ($act['date_debut'] > date('Y-m-d')) repondre(['ok' => false, 'error' => 'Le pointage se fait à partir du jour de l’activité.'], 409);

if (($d['action'] ?? '') === 'retirer') {
    $pdo->prepare('DELETE FROM Participer WHERE id_activite = ? AND id_etudiant = ?')->execute([$ida, (int)($d['id_etudiant'] ?? 0)]);
    repondre(['ok' => true]);
}
if (($d['action'] ?? '') !== 'pointer') repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);

$lignes = is_array($d['lignes'] ?? null) ? $d['lignes'] : [];
if (count($lignes) > 2000) repondre(['ok' => false, 'error' => '2000 lignes maximum par envoi.'], 422);
$byCne = $pdo->prepare('SELECT id_etudiant FROM Etudiant WHERE cne = ?');
$byEmail = $pdo->prepare('SELECT e.id_etudiant FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE p.email = ?');
$byId = $pdo->prepare('SELECT id_etudiant FROM Etudiant WHERE id_etudiant = ?');
$up = $pdo->prepare('INSERT INTO Participer (id_activite, id_etudiant, present, date_pointage) VALUES (?,?,?,NOW()) ON DUPLICATE KEY UPDATE present = VALUES(present), date_pointage = NOW()');
$ok = 0; $inconnus = [];
$pdo->beginTransaction();
foreach ($lignes as $i => $l) {
    $ide = null;
    if (!empty($l['id_etudiant'])) { $byId->execute([(int)$l['id_etudiant']]); $ide = $byId->fetchColumn(); }
    elseif (!empty($l['cne'])) { $byCne->execute([strtoupper(trim((string)$l['cne']))]); $ide = $byCne->fetchColumn(); }
    elseif (!empty($l['email'])) { $byEmail->execute([strtolower(trim((string)$l['email']))]); $ide = $byEmail->fetchColumn(); }
    if (!$ide) { $inconnus[] = ['ligne' => $i + 1, 'cne' => (string)($l['cne'] ?? ''), 'email' => (string)($l['email'] ?? '')]; continue; }
    $up->execute([$ida, (int)$ide, (int)(array_key_exists('present', $l) ? (bool)$l['present'] : true)]);
    $ok++;
}
journaliser($u, 'attendance.import', (string)$ida, "$ok ligne(s)");
$pdo->commit();
repondre(['ok' => true, 'pointes' => $ok, 'inconnus' => $inconnus]);
