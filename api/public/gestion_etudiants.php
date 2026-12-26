<?php
declare(strict_types=1);
// POST JSON : {action: creer|modifier|supprimer, id_etudiant?, cne, nom, prenom, email, telephone, filiere, niveau, sexe, date_naissance, cin}
// Réservé au RVE. Une fiche étudiante sans compte = Personne inactive (aucune connexion possible).
require __DIR__ . '/../src/salles_lib.php';
$u = require_role('RVE');
$d = corps_poste();
$pdo = db();
$action = $d['action'] ?? '';
$id = (int)($d['id_etudiant'] ?? 0);

$cur = null;
if ($action !== 'creer') {
    $st = $pdo->prepare('SELECT e.*, p.actif, p.email, p.id_personne AS pid FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE e.id_etudiant = ?');
    $st->execute([$id]);
    $cur = $st->fetch();
    if (!$cur) repondre(['ok' => false, 'error' => 'Étudiant introuvable.'], 404);
}
if ($action === 'supprimer') {
    if ((int)$cur['actif'] === 1) repondre(['ok' => false, 'error' => 'Cet étudiant possède un compte actif : désactivez-le d’abord.'], 409);
    foreach (["SELECT COUNT(*) FROM Diriger_club WHERE id_etudiant = ?", "SELECT COUNT(*) FROM Mandat_ADE WHERE id_etudiant = ?"] as $q) {
        $s = $pdo->prepare($q); $s->execute([$id]);
        if ((int)$s->fetchColumn()) repondre(['ok' => false, 'error' => 'Cet étudiant occupe ou a occupé un poste (bureau de club ou ADE) : suppression impossible.'], 409);
    }
    $pdo->prepare('DELETE FROM Personne WHERE id_personne = ?')->execute([(int)$cur['pid']]); // cascade → Etudiant, Adhesion
    journaliser($u, 'student.remove', (string)$id, (string)$cur['cne']);
    repondre(['ok' => true]);
}
if (!in_array($action, ['creer', 'modifier'], true)) repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);

$cne = strtoupper(trim((string)($d['cne'] ?? '')));
$nom = trim((string)($d['nom'] ?? '')); $prenom = trim((string)($d['prenom'] ?? ''));
$email = strtolower(trim((string)($d['email'] ?? '')));
if (!preg_match('/^[A-Z0-9]{8,12}$/', $cne)) repondre(['ok' => false, 'error' => 'CNE invalide (8 à 12 caractères, lettres et chiffres).', 'field' => 'cne'], 422);
if (mb_strlen($nom . $prenom) < 3 || $nom === '' || $prenom === '') repondre(['ok' => false, 'error' => 'Nom et prénom requis.', 'field' => 'name'], 422);
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) repondre(['ok' => false, 'error' => 'Adresse e-mail invalide.', 'field' => 'email'], 422);
$sexe = in_array($d['sexe'] ?? '', ['M', 'F'], true) ? $d['sexe'] : null;
$naiss = preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($d['date_naissance'] ?? '')) ? $d['date_naissance'] : null;
$cin = trim((string)($d['cin'] ?? '')) ?: null;
$tel = trim((string)($d['telephone'] ?? '')) ?: null;
$fil = trim((string)($d['filiere'] ?? '')) ?: null;
$niv = trim((string)($d['niveau'] ?? '')) ?: null;

try {
    $pdo->beginTransaction();
    if ($action === 'creer') {
        $pdo->prepare('INSERT INTO Personne (nom, prenom, sexe, date_naissance, cin, email, telephone, mot_de_passe_hash, actif, doit_changer_mdp) VALUES (?,?,?,?,?,?,?,?,0,1)')
            ->execute([$nom, $prenom, $sexe, $naiss, $cin, $email, $tel, password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT)]);
        $pid = (int)$pdo->lastInsertId();
        $an = (int)date('n') >= 9 ? date('Y') . '-' . ((int)date('Y') + 1) : ((int)date('Y') - 1) . '-' . date('Y');
        $pdo->prepare('INSERT INTO Etudiant (id_personne, cne, filiere, niveau, annee_universitaire) VALUES (?,?,?,?,?)')->execute([$pid, $cne, $fil, $niv, $an]);
        $newId = (int)$pdo->lastInsertId();
        journaliser($u, 'student.create', (string)$newId, $cne);
        $pdo->commit();
        repondre(['ok' => true, 'id_etudiant' => $newId]);
    }
    $pdo->prepare('UPDATE Personne SET nom=?, prenom=?, sexe=?, date_naissance=?, cin=?, email=?, telephone=? WHERE id_personne=?')->execute([$nom, $prenom, $sexe, $naiss, $cin, $email, $tel, (int)$cur['pid']]);
    $pdo->prepare('UPDATE Etudiant SET cne=?, filiere=?, niveau=? WHERE id_etudiant=?')->execute([$cne, $fil, $niv, $id]);
    journaliser($u, 'student.update', (string)$id, $cne);
    $pdo->commit();
    repondre(['ok' => true]);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    $m = $e->getMessage();
    $champ = str_contains($m, 'cne') ? 'CNE' : (str_contains($m, 'email') ? 'adresse e-mail' : (str_contains($m, 'cin') ? 'CIN' : 'valeur'));
    repondre(['ok' => false, 'error' => (str_contains($m, 'Duplicate') ? "Ce $champ est déjà utilisé." : 'Enregistrement impossible.')], 409);
}
