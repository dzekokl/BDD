<?php
declare(strict_types=1);
// POST JSON : {action: ajouter|terminer, id_club, ...}
//  ajouter  : id_etudiant | cne (+nom, prenom, email, filiere, niveau), poste
//  terminer : id_etudiant     (le mandat est conservé dans l'historique, la personne reste adhérente)
// RVE, ou président / vice-président du club concerné.
require __DIR__ . '/../src/personnes.php';
$u = require_login();
$d = corps_poste();
$pdo = db();
$idc = (int)($d['id_club'] ?? 0);
if (!peut_gerer_club($u, $idc)) repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403);
$s = $pdo->prepare('SELECT COUNT(*) FROM Club WHERE id_club = ?'); $s->execute([$idc]);
if (!(int)$s->fetchColumn()) repondre(['ok' => false, 'error' => 'Club introuvable.'], 404);
$actif = SQL_DIRIGER_ACTIF;

try {
    $pdo->beginTransaction();
    if (($d['action'] ?? '') === 'ajouter') {
        $poste = poste_valide($d['poste'] ?? '');
        $s = $pdo->prepare("SELECT COUNT(*) FROM Diriger_club WHERE id_club = ? AND $actif"); $s->execute([$idc]);
        if ((int)$s->fetchColumn() >= BUREAU_MAX) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Le bureau est complet (' . BUREAU_MAX . '/' . BUREAU_MAX . '). Retirez un membre avant d’en ajouter un autre.'], 409); }
        $e = etudiant_ou_creer($pdo, $d);
        $s = $pdo->prepare("SELECT COUNT(*) FROM Diriger_club WHERE id_club = ? AND id_etudiant = ? AND $actif"); $s->execute([$idc, $e['id_etudiant']]);
        if ((int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Cette personne fait déjà partie du bureau.', 'field' => 'cne'], 409); }
        if (in_array($poste, POSTES_UNIQUES, true)) {
            $s = $pdo->prepare("SELECT COUNT(*) FROM Diriger_club WHERE id_club = ? AND poste = ? AND $actif"); $s->execute([$idc, $poste]);
            if ((int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => "Le poste « $poste » est déjà occupé.", 'field' => 'poste'], 409); }
        }
        $an = annee_universitaire();
        // clé (étudiant, club, année) : un mandat terminé la même année est rouvert
        $s = $pdo->prepare('SELECT 1 FROM Diriger_club WHERE id_etudiant = ? AND id_club = ? AND annee_poste_club = ?'); $s->execute([$e['id_etudiant'], $idc, $an]);
        if ($s->fetchColumn()) $pdo->prepare('UPDATE Diriger_club SET poste = ?, date_debut_poste = CURDATE(), date_fin_poste = NULL WHERE id_etudiant = ? AND id_club = ? AND annee_poste_club = ?')->execute([$poste, $e['id_etudiant'], $idc, $an]);
        else $pdo->prepare('INSERT INTO Diriger_club (id_etudiant, id_club, poste, annee_poste_club, date_debut_poste) VALUES (?,?,?,?,CURDATE())')->execute([$e['id_etudiant'], $idc, $poste, $an]);
        // adhésion : créée si absente, fonction = poste
        $s = $pdo->prepare('SELECT id_adhesion FROM Adhesion WHERE id_etudiant = ? AND id_club = ? AND (date_fin IS NULL OR date_fin >= CURDATE())'); $s->execute([$e['id_etudiant'], $idc]);
        if ($ida = $s->fetchColumn()) $pdo->prepare('UPDATE Adhesion SET fonction = ? WHERE id_adhesion = ?')->execute([$poste, (int)$ida]);
        else $pdo->prepare('INSERT INTO Adhesion (id_etudiant, id_club, fonction, date_adhesion) VALUES (?,?,?,CURDATE())')->execute([$e['id_etudiant'], $idc, $poste]);
        journaliser($u, 'club.bureau.add', (string)$idc, "{$e['id_etudiant']} $poste");
        $pdo->commit();
        repondre(['ok' => true]);
    }
    if (($d['action'] ?? '') === 'terminer') {
        $ide = (int)($d['id_etudiant'] ?? 0);
        $s = $pdo->prepare("SELECT d.annee_poste_club, d.poste, p.actif FROM Diriger_club d JOIN Etudiant e ON e.id_etudiant = d.id_etudiant JOIN Personne p ON p.id_personne = e.id_personne WHERE d.id_club = ? AND d.id_etudiant = ? AND $actif");
        $s->execute([$idc, $ide]); $r = $s->fetch();
        if (!$r) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Membre introuvable.'], 404); }
        if (in_array($r['poste'], ['Président', 'Vice-président'], true)) {
            $s = $pdo->prepare("SELECT COUNT(*) FROM Diriger_club WHERE id_club = ? AND id_etudiant <> ? AND poste IN ('Président','Vice-président') AND $actif"); $s->execute([$idc, $ide]);
            if (!(int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Le club doit garder un président ou un vice-président en poste.'], 409); }
        }
        $pdo->prepare('UPDATE Diriger_club SET date_fin_poste = DATE_SUB(CURDATE(), INTERVAL 1 DAY) WHERE id_club = ? AND id_etudiant = ? AND annee_poste_club = ?')->execute([$idc, $ide, $r['annee_poste_club']]);
        $pdo->prepare("UPDATE Adhesion SET fonction = 'Membre' WHERE id_club = ? AND id_etudiant = ? AND (date_fin IS NULL OR date_fin >= CURDATE())")->execute([$idc, $ide]);
        journaliser($u, 'club.bureau.remove', (string)$idc, (string)$ide);
        $pdo->commit();
        repondre(['ok' => true]);
    }
    $pdo->rollBack();
    repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    repondre(['ok' => false, 'error' => message_trigger($e, 'Enregistrement impossible.'), 'field' => 'cne'], 409);
}
