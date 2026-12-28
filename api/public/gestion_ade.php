<?php
declare(strict_types=1);
// POST JSON : {action: ajouter|modifier|terminer, ...}
//  ajouter  : id_etudiant | cne (+nom, prenom, email, filiere, niveau pour créer la fiche), poste, annee_universitaire?
//  modifier : id_mandat_ade, poste, annee_universitaire?      terminer : id_mandat_ade
// Réservé au RVE et au personnel ADE. Un étudiant membre d'un club ne peut pas entrer à l'ADE (trigger SQL).
require __DIR__ . '/../src/personnes.php';
$u = require_role('RVE', 'ADE');
$d = corps_poste();
$pdo = db();
$action = $d['action'] ?? '';
$actif = "(date_fin IS NULL OR date_fin >= CURDATE())";

try {
    $pdo->beginTransaction();
    if ($action === 'ajouter') {
        $poste = poste_valide($d['poste'] ?? '');
        $an = preg_match('/^\d{4}-\d{4}$/', (string)($d['annee_universitaire'] ?? '')) ? $d['annee_universitaire'] : annee_universitaire();
        $e = etudiant_ou_creer($pdo, $d);
        $s = $pdo->prepare("SELECT COUNT(*) FROM Mandat_ADE WHERE id_etudiant = ? AND $actif"); $s->execute([$e['id_etudiant']]);
        if ((int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Cette personne fait déjà partie du bureau ADE.'], 409); }
        if (in_array($poste, POSTES_UNIQUES, true)) {
            $s = $pdo->prepare("SELECT COUNT(*) FROM Mandat_ADE WHERE poste = ? AND $actif"); $s->execute([$poste]);
            if ((int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => "Le poste « $poste » est déjà occupé.", 'field' => 'poste'], 409); }
        }
        // (id_etudiant, année) est unique : un mandat terminé la même année est rouvert
        $s = $pdo->prepare('SELECT id_mandat_ade FROM Mandat_ADE WHERE id_etudiant = ? AND annee_universitaire = ?'); $s->execute([$e['id_etudiant'], $an]);
        if ($old = $s->fetchColumn()) {
            $pdo->prepare('UPDATE Mandat_ADE SET poste = ?, date_fin = NULL WHERE id_mandat_ade = ?')->execute([$poste, (int)$old]);
            $idm = (int)$old;
        } else {
            $pdo->prepare('INSERT INTO Mandat_ADE (id_etudiant, poste, annee_universitaire, date_debut) VALUES (?,?,?,CURDATE())')->execute([$e['id_etudiant'], $poste, $an]);
            $idm = (int)$pdo->lastInsertId();
        }
        journaliser($u, 'ade.add', (string)$idm, $poste);
        $pdo->commit();
        repondre(['ok' => true, 'id_mandat_ade' => $idm]);
    }
    $idm = (int)($d['id_mandat_ade'] ?? 0);
    $s = $pdo->prepare('SELECT * FROM Mandat_ADE WHERE id_mandat_ade = ?'); $s->execute([$idm]);
    $m = $s->fetch();
    if (!$m) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Membre introuvable.'], 404); }
    if ($action === 'modifier') {
        $poste = poste_valide($d['poste'] ?? $m['poste']);
        if (in_array($poste, POSTES_UNIQUES, true)) {
            $s = $pdo->prepare("SELECT COUNT(*) FROM Mandat_ADE WHERE poste = ? AND id_mandat_ade <> ? AND $actif"); $s->execute([$poste, $idm]);
            if ((int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => "Le poste « $poste » est déjà occupé.", 'field' => 'poste'], 409); }
        }
        $pdo->prepare('UPDATE Mandat_ADE SET poste = ? WHERE id_mandat_ade = ?')->execute([$poste, $idm]);
        journaliser($u, 'ade.update', (string)$idm, $poste);
        $pdo->commit();
        repondre(['ok' => true]);
    }
    if ($action === 'terminer') {
        if ($m['date_debut'] > date('Y-m-d')) $pdo->prepare('DELETE FROM Mandat_ADE WHERE id_mandat_ade = ?')->execute([$idm]); // daté dans le futur : jamais effectif (un mandat commencé aujourd'hui est conservé)
        else $pdo->prepare('UPDATE Mandat_ADE SET date_fin = DATE_SUB(CURDATE(), INTERVAL 1 DAY) WHERE id_mandat_ade = ?')->execute([$idm]);
        journaliser($u, 'ade.remove', (string)$idm);
        $pdo->commit();
        repondre(['ok' => true]);
    }
    $pdo->rollBack();
    repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    repondre(['ok' => false, 'error' => message_trigger($e, 'Enregistrement impossible.'), 'field' => 'cne'], 409);
}
