<?php
declare(strict_types=1);
// POST JSON : {action: joindre|modifier|quitter, ...}
//  joindre  : id_club, id_etudiant | cne (+nom, prenom, email, filiere, niveau), fonction?
//  modifier : id_adhesion, fonction        quitter : id_adhesion
// RVE, ou président / vice-président du club concerné.
require __DIR__ . '/../src/personnes.php';
$u = require_login();
$d = corps_poste();
$pdo = db();
$action = $d['action'] ?? '';
$actif = "(date_fin IS NULL OR date_fin >= CURDATE())";

try {
    $pdo->beginTransaction();
    if ($action === 'joindre') {
        $idc = (int)($d['id_club'] ?? 0);
        if (!peut_gerer_club($u, $idc)) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403); }
        $s = $pdo->prepare('SELECT COUNT(*) FROM Club WHERE id_club = ?'); $s->execute([$idc]);
        if (!(int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Club introuvable.'], 404); }
        $e = etudiant_ou_creer($pdo, $d);
        $s = $pdo->prepare("SELECT COUNT(*) FROM Adhesion WHERE id_club = ? AND id_etudiant = ? AND $actif"); $s->execute([$idc, $e['id_etudiant']]);
        if ((int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Cet étudiant est déjà membre du club.', 'field' => 'cne'], 409); }
        $f = trim((string)($d['fonction'] ?? '')) ?: 'Membre';
        // Départ puis retour le même jour : on rouvre la ligne du jour (clé unique étudiant + club + date)
        $s = $pdo->prepare('SELECT id_adhesion FROM Adhesion WHERE id_club = ? AND id_etudiant = ? AND date_adhesion = CURDATE()'); $s->execute([$idc, $e['id_etudiant']]);
        if ($rid = $s->fetchColumn()) $pdo->prepare('UPDATE Adhesion SET date_fin = NULL, fonction = ? WHERE id_adhesion = ?')->execute([mb_substr($f, 0, 50), $rid]);
        else $pdo->prepare('INSERT INTO Adhesion (id_etudiant, id_club, fonction, date_adhesion) VALUES (?,?,?,CURDATE())')->execute([$e['id_etudiant'], $idc, mb_substr($f, 0, 50)]);
        journaliser($u, 'club.member.add', (string)$idc, (string)$e['id_etudiant']);
        $pdo->commit();
        repondre(['ok' => true, 'cree' => $e['cree']]);
    }
    $ida = (int)($d['id_adhesion'] ?? 0);
    $s = $pdo->prepare('SELECT * FROM Adhesion WHERE id_adhesion = ?'); $s->execute([$ida]);
    $a = $s->fetch();
    if (!$a) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Adhésion introuvable.'], 404); }
    if (!peut_gerer_club($u, (int)$a['id_club'])) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403); }
    if ($action === 'modifier') {
        $pdo->prepare('UPDATE Adhesion SET fonction = ? WHERE id_adhesion = ?')->execute([mb_substr(trim((string)($d['fonction'] ?? '')) ?: 'Membre', 0, 50), $ida]);
        journaliser($u, 'club.member.update', (string)$ida);
        $pdo->commit();
        repondre(['ok' => true]);
    }
    if ($action === 'quitter') {
        if ($a['date_fin'] !== null && $a['date_fin'] < date('Y-m-d')) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Adhésion déjà terminée.'], 409); }
        $s = $pdo->prepare('SELECT COUNT(*) FROM Diriger_club WHERE id_club = ? AND id_etudiant = ? AND ' . SQL_DIRIGER_ACTIF); $s->execute([(int)$a['id_club'], (int)$a['id_etudiant']]);
        if ((int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Ce membre occupe un poste au bureau : mettez fin à son mandat d’abord.'], 409); }
        if ($a['date_adhesion'] > date('Y-m-d')) $pdo->prepare('DELETE FROM Adhesion WHERE id_adhesion = ?')->execute([$ida]);
        else $pdo->prepare('UPDATE Adhesion SET date_fin = DATE_SUB(CURDATE(), INTERVAL 1 DAY) WHERE id_adhesion = ?')->execute([$ida]);
        journaliser($u, 'club.member.remove', (string)$ida);
        $pdo->commit();
        repondre(['ok' => true]);
    }
    $pdo->rollBack();
    repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    repondre(['ok' => false, 'error' => message_trigger($e, 'Enregistrement impossible.'), 'field' => 'cne'], 409);
}
