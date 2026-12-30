<?php
declare(strict_types=1);
// POST JSON : {action: creer|modifier|supprimer, id_club?, nom_club, sigle, domaine, description, email, statut?,
//              id_parrain_personne?, president_id_etudiant?}   — réservé au RVE.
// À la création, le président (étudiant du registre) reçoit un compte actif avec mot de passe provisoire (renvoyé une seule fois).
require __DIR__ . '/../src/salles_lib.php';
$u = require_login();
$estRve = in_array('RVE', $u['roles'] ?? [], true);
$d = corps_poste();
$pdo = db();
$action = $d['action'] ?? '';
$id = (int)($d['id_club'] ?? 0);

// Le bureau d'un club ne peut modifier que l'e-mail et la description de SON club.
if (!$estRve) {
    $mine = array_map(fn($c) => (int)$c['id_club'], $u['clubs_diriges'] ?? []);
    if ($action !== 'modifier' || !in_array($id, $mine, true)) repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403);
    $em = trim((string)($d['email'] ?? ''));
    if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) repondre(['ok' => false, 'error' => 'Adresse e-mail du club invalide.'], 422);
    $pdo->prepare('UPDATE Club SET email = ?, description = ? WHERE id_club = ?')->execute([$em ?: null, trim((string)($d['description'] ?? '')) ?: null, $id]);
    repondre(['ok' => true]);
}
if ($action !== 'creer') {
    $s = $pdo->prepare('SELECT * FROM Club WHERE id_club = ?'); $s->execute([$id]);
    $cur = $s->fetch();
    if (!$cur) repondre(['ok' => false, 'error' => 'Club introuvable.'], 404);
}
if ($action === 'supprimer') {
    $s = $pdo->prepare('SELECT COUNT(*) FROM Organiser WHERE id_club = ?');
    $s->execute([$id]); $n = (int)$s->fetchColumn();
    if ($n) repondre(['ok' => false, 'error' => 'Ce club a des activités : suspendez-le plutôt que de le supprimer.'], 409);
    $pdo->prepare('DELETE FROM Club WHERE id_club = ?')->execute([$id]);
    journaliser($u, 'club.remove', (string)$id, $cur['nom_club']);
    repondre(['ok' => true]);
}
if (!in_array($action, ['creer', 'modifier'], true)) repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);

$nom = trim((string)($d['nom_club'] ?? ''));
$sigle = strtoupper(trim((string)($d['sigle'] ?? '')));
$email = trim((string)($d['email'] ?? ''));
if (mb_strlen($nom) < 3) repondre(['ok' => false, 'error' => 'Nom du club trop court.', 'field' => 'name'], 422);
if ($sigle === '' || mb_strlen($sigle) > 20) repondre(['ok' => false, 'error' => 'Sigle requis (20 caractères maximum).', 'field' => 'short'], 422);
if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) repondre(['ok' => false, 'error' => 'Adresse e-mail du club invalide.', 'field' => 'email'], 422);
$domaine = trim((string)($d['domaine'] ?? '')) ?: null;
$desc = trim((string)($d['description'] ?? '')) ?: null;
$statut = in_array($d['statut'] ?? '', ['ACTIF', 'SUSPENDU'], true) ? $d['statut'] : ($action === 'modifier' ? $cur['statut'] : 'ACTIF');

try {
    $pdo->beginTransaction();
    if ($action === 'modifier') {
        $pdo->prepare('UPDATE Club SET nom_club=?, sigle=?, domaine=?, description=?, email=?, statut=? WHERE id_club=?')->execute([$nom, $sigle, $domaine, $desc, $email ?: null, $statut, $id]);
        journaliser($u, 'club.update', (string)$id, $nom);
        $pdo->commit();
        repondre(['ok' => true]);
    }
    $pres = (int)($d['president_id_etudiant'] ?? 0);
    if ($pres) {
        $s = $pdo->prepare('SELECT e.id_etudiant, e.id_personne, p.nom, p.prenom, p.email, p.actif FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE e.id_etudiant = ?');
        $s->execute([$pres]); $pe = $s->fetch();
        if (!$pe) repondre(['ok' => false, 'error' => 'Président introuvable dans le registre.', 'field' => 'presidentCne'], 404);
        if ((int)$pe['actif'] === 1) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Cet étudiant possède déjà un compte : une personne ne peut avoir qu’un seul rôle.', 'field' => 'presidentCne'], 409); }
    }
    $pdo->prepare('INSERT INTO Club (nom_club, sigle, domaine, description, date_creation, email, statut) VALUES (?,?,?,?,CURDATE(),?,?)')->execute([$nom, $sigle, $domaine, $desc, $email ?: null, 'ACTIF']);
    $idc = (int)$pdo->lastInsertId();
    $temp = null;
    if ($pres) {
        $temp = 'N7-' . strtoupper(bin2hex(random_bytes(4)));
        $pdo->prepare('UPDATE Personne SET actif = 1, doit_changer_mdp = 1, mot_de_passe_hash = ? WHERE id_personne = ?')->execute([password_hash($temp, PASSWORD_DEFAULT), (int)$pe['id_personne']]);
        $an = (int)date('n') >= 9 ? date('Y') . '-' . ((int)date('Y') + 1) : ((int)date('Y') - 1) . '-' . date('Y');
        $pdo->prepare("INSERT INTO Adhesion (id_etudiant, id_club, fonction, date_adhesion) VALUES (?,?, 'Président', CURDATE())")->execute([$pres, $idc]);
        $pdo->prepare("INSERT INTO Diriger_club (id_etudiant, id_club, poste, annee_poste_club, date_debut_poste) VALUES (?,?, 'Président', ?, CURDATE())")->execute([$pres, $idc, $an]);
    }
    $pp = (int)($d['id_parrain_personne'] ?? 0);
    if ($pp) {
        $s = $pdo->prepare('SELECT id_parrain FROM Parrain WHERE id_personne = ?'); $s->execute([$pp]);
        if ($ip = $s->fetchColumn()) $pdo->prepare('INSERT INTO Parrainer (id_parrain, id_club, date_debut_parrainage) VALUES (?,?,CURDATE())')->execute([(int)$ip, $idc]);
    }
    journaliser($u, 'club.create', (string)$idc, $nom);
    $pdo->commit();
    repondre(['ok' => true, 'id_club' => $idc, 'mot_de_passe_provisoire' => $temp]);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    repondre(['ok' => false, 'error' => str_contains($e->getMessage(), 'Duplicate') ? 'Un club porte déjà ce nom ou ce sigle.' : 'Enregistrement impossible : ' . $e->getMessage()], 409);
}
