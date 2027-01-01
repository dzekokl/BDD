<?php
declare(strict_types=1);
// POST JSON : {action: creer|modifier|reinitialiser|supprimer|profil, ...}   - comptes de connexion (RVE).
//  type : PARRAIN | ADE | ADMINISTRATION | SG | RVE | CLUB
//  creer     : nom, prenom, email, telephone, type, [PARRAIN: grade, departement, bureau, id_club]
//              [personnel: fonction, service, bureau, telephone_interne] [CLUB: id_etudiant, id_club - étudiant déjà président / vice-président]
//  modifier  : id_personne + mêmes champs + actif (suspension)     reinitialiser / supprimer : id_personne
//  profil    : (tout utilisateur) telephone - met à jour son propre numéro
require __DIR__ . '/../src/personnes.php';
$u = require_login();
$d = corps_poste();
$pdo = db();
$action = $d['action'] ?? '';
$moi = (int)$u['id_personne'];

if ($action === 'profil') {
    $pdo->prepare('UPDATE Personne SET telephone = ? WHERE id_personne = ?')->execute([trim((string)($d['telephone'] ?? '')) ?: null, $moi]);
    repondre(['ok' => true]);
}
if (!est_rve($u)) repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403);

const TYPES = ['PARRAIN', 'ADE', 'ADMINISTRATION', 'SG', 'RVE', 'CLUB'];

function profil_de(PDO $pdo, int $idp): ?array {
    $s = $pdo->prepare('SELECT p.*, e.id_etudiant, pa.id_parrain, pe.id_personnel, pe.role_workflow
                          FROM Personne p LEFT JOIN Etudiant e ON e.id_personne = p.id_personne
                          LEFT JOIN Parrain pa ON pa.id_personne = p.id_personne
                          LEFT JOIN Personnel_administratif pe ON pe.id_personne = p.id_personne WHERE p.id_personne = ?');
    $s->execute([$idp]);
    $r = $s->fetch();
    if (!$r) return null;
    $r['type'] = $r['id_parrain'] ? 'PARRAIN' : ($r['id_personnel'] ? $r['role_workflow'] : 'CLUB');
    return $r;
}
function nb_rve_actifs(PDO $pdo): int {
    return (int)$pdo->query("SELECT COUNT(*) FROM Personnel_administratif pe JOIN Personne p ON p.id_personne = pe.id_personne WHERE pe.role_workflow = 'RVE' AND p.actif = 1")->fetchColumn();
}
function affecter_parrainage(PDO $pdo, int $idParrain, int $idClub): void {
    $pdo->prepare('UPDATE Parrainer SET date_fin_parrainage = DATE_SUB(CURDATE(), INTERVAL 1 DAY) WHERE id_parrain = ? AND id_club <> ? AND (date_fin_parrainage IS NULL OR date_fin_parrainage >= CURDATE())')->execute([$idParrain, $idClub]);
    if ($idClub <= 0) return;
    $s = $pdo->prepare('SELECT COUNT(*) FROM Parrainer WHERE id_parrain = ? AND id_club = ? AND (date_fin_parrainage IS NULL OR date_fin_parrainage >= CURDATE())');
    $s->execute([$idParrain, $idClub]);
    if (!(int)$s->fetchColumn()) {
        $pdo->prepare('INSERT INTO Parrainer (id_parrain, id_club, date_debut_parrainage) VALUES (?,?,CURDATE()) ON DUPLICATE KEY UPDATE date_fin_parrainage = NULL')->execute([$idParrain, $idClub]);
    }
}
function champs_identite(array $d): array {
    $nom = trim((string)($d['nom'] ?? '')); $prenom = trim((string)($d['prenom'] ?? '')); $email = strtolower(trim((string)($d['email'] ?? '')));
    if ($nom === '' || $prenom === '' || mb_strlen($nom . $prenom) < 3) repondre(['ok' => false, 'error' => 'Nom et prénom requis.', 'field' => 'name'], 422);
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) repondre(['ok' => false, 'error' => 'Adresse e-mail invalide.', 'field' => 'email'], 422);
    return [$nom, $prenom, $email, trim((string)($d['telephone'] ?? '')) ?: null];
}
$cut = fn($k, $n) => mb_substr(trim((string)($GLOBALS['d'][$k] ?? '')), 0, $n) ?: null;

try {
    $pdo->beginTransaction();

    if ($action === 'creer') {
        $type = (string)($d['type'] ?? '');
        if (!in_array($type, TYPES, true)) repondre(['ok' => false, 'error' => 'Rôle inconnu.'], 422);
        $temp = mdp_provisoire();
        $hash = password_hash($temp, PASSWORD_DEFAULT);
        if ($type === 'CLUB') {
            $ide = (int)($d['id_etudiant'] ?? 0); $idc = (int)($d['id_club'] ?? 0);
            $s = $pdo->prepare('SELECT e.id_personne, p.actif FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE e.id_etudiant = ?'); $s->execute([$ide]);
            $e = $s->fetch();
            if (!$e) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'CNE inconnu : créez d’abord l’étudiant dans le registre.', 'field' => 'cne'], 404); }
            if ((int)$e['actif'] === 1) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Cet étudiant possède déjà un compte.', 'field' => 'cne'], 409); }
            $s = $pdo->prepare("SELECT COUNT(*) FROM Diriger_club WHERE id_etudiant = ? AND id_club = ? AND poste IN ('Président','Vice-président') AND " . SQL_DIRIGER_ACTIF); $s->execute([$ide, $idc]);
            if (!(int)$s->fetchColumn()) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Seul le président ou le vice-président en poste d’un club peut avoir un compte : ajoutez d’abord l’étudiant au bureau avec ce poste.', 'field' => 'clubId'], 409); }
            $pdo->prepare('UPDATE Personne SET actif = 1, doit_changer_mdp = 1, mot_de_passe_hash = ? WHERE id_personne = ?')->execute([$hash, (int)$e['id_personne']]);
            $idp = (int)$e['id_personne'];
        } else {
            [$nom, $prenom, $email, $tel] = champs_identite($d);
            $pdo->prepare('INSERT INTO Personne (nom, prenom, email, telephone, mot_de_passe_hash, actif, doit_changer_mdp) VALUES (?,?,?,?,?,1,1)')->execute([$nom, $prenom, $email, $tel, $hash]);
            $idp = (int)$pdo->lastInsertId();
            if ($type === 'PARRAIN') {
                $pdo->prepare('INSERT INTO Parrain (id_personne, grade, departement, bureau) VALUES (?,?,?,?)')->execute([$idp, $cut('grade', 50), $cut('departement', 100), $cut('bureau', 20)]);
                if ((int)($d['id_club'] ?? 0) > 0) affecter_parrainage($pdo, (int)$pdo->lastInsertId(), (int)$d['id_club']);
            } else {
                $pdo->prepare('INSERT INTO Personnel_administratif (id_personne, fonction, service, bureau, telephone_interne, role_workflow) VALUES (?,?,?,?,?,?)')
                    ->execute([$idp, $cut('fonction', 100), $cut('service', 100), $cut('bureau', 20), $cut('telephone_interne', 20), $type]);
            }
        }
        journaliser($u, 'user.create', (string)$idp, $type);
        $pdo->commit();
        repondre(['ok' => true, 'id_personne' => $idp, 'mot_de_passe_provisoire' => $temp]);
    }

    $idp = (int)($d['id_personne'] ?? 0);
    $cur = profil_de($pdo, $idp);
    if (!$cur) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Compte introuvable.'], 404); }

    if ($action === 'reinitialiser') {
        $temp = mdp_provisoire();
        $pdo->prepare('UPDATE Personne SET mot_de_passe_hash = ?, doit_changer_mdp = 1, tentatives_echec = 0, verrouille_jusqua = NULL WHERE id_personne = ?')->execute([password_hash($temp, PASSWORD_DEFAULT), $idp]);
        journaliser($u, 'user.resetPassword', (string)$idp);
        $pdo->commit();
        repondre(['ok' => true, 'mot_de_passe_provisoire' => $temp]);
    }

    if ($action === 'supprimer') {
        if ($idp === $moi) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Vous ne pouvez pas supprimer votre propre compte.'], 409); }
        if ($cur['type'] === 'RVE' && (int)$cur['actif'] === 1 && nb_rve_actifs($pdo) <= 1) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Il doit rester au moins un administrateur actif.'], 409); }
        if ($cur['type'] === 'CLUB') { // fiche étudiante conservée : on retire seulement l'accès
            $pdo->prepare('UPDATE Personne SET actif = 0 WHERE id_personne = ?')->execute([$idp]);
            journaliser($u, 'user.disable', (string)$idp);
            $pdo->commit();
            repondre(['ok' => true]);
        }
        try { $pdo->prepare('DELETE FROM Personne WHERE id_personne = ?')->execute([$idp]); }
        catch (PDOException $e) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Ce compte a un historique (décisions, notifications) : suspendez-le plutôt que de le supprimer.'], 409); }
        journaliser($u, 'user.remove', (string)$idp, $cur['email']);
        $pdo->commit();
        repondre(['ok' => true]);
    }

    if ($action === 'modifier') {
        $actifNew = array_key_exists('actif', $d) ? (int)(bool)$d['actif'] : (int)$cur['actif'];
        if ($idp === $moi && !$actifNew) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Vous ne pouvez pas suspendre votre propre compte.'], 409); }
        if ($cur['type'] === 'RVE' && !$actifNew && (int)$cur['actif'] === 1 && nb_rve_actifs($pdo) <= 1) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Il doit rester au moins un administrateur actif.'], 409); }
        $type = (string)($d['type'] ?? $cur['type']);
        $staff = ['ADE', 'ADMINISTRATION', 'SG', 'RVE'];
        if ($type !== $cur['type'] && !(in_array($type, $staff, true) && in_array($cur['type'], $staff, true))) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Le type de compte ne peut pas être changé (supprimez et recréez le compte).'], 409); }
        if ($idp === $moi && $type !== $cur['type']) { $pdo->rollBack(); repondre(['ok' => false, 'error' => 'Vous ne pouvez pas modifier votre propre rôle.'], 409); }
        if ($cur['type'] === 'CLUB') { $nom = $cur['nom']; $prenom = $cur['prenom']; $email = $cur['email']; $tel = array_key_exists('telephone', $d) ? (trim((string)$d['telephone']) ?: null) : $cur['telephone']; }
        else [$nom, $prenom, $email, $tel] = champs_identite($d);
        $pdo->prepare('UPDATE Personne SET nom=?, prenom=?, email=?, telephone=?, actif=? WHERE id_personne=?')->execute([$nom, $prenom, $email, $tel, $actifNew, $idp]);
        if ($cur['type'] === 'PARRAIN') {
            $pdo->prepare('UPDATE Parrain SET grade=?, departement=?, bureau=? WHERE id_parrain=?')->execute([$cut('grade', 50), $cut('departement', 100), $cut('bureau', 20), (int)$cur['id_parrain']]);
            if (array_key_exists('id_club', $d)) affecter_parrainage($pdo, (int)$cur['id_parrain'], (int)$d['id_club']);
        } elseif ($cur['type'] !== 'CLUB') {
            $pdo->prepare('UPDATE Personnel_administratif SET fonction=?, service=?, bureau=?, telephone_interne=?, role_workflow=? WHERE id_personnel=?')
                ->execute([$cut('fonction', 100), $cut('service', 100), $cut('bureau', 20), $cut('telephone_interne', 20), $type, (int)$cur['id_personnel']]);
        }
        journaliser($u, 'user.update', (string)$idp, $type);
        $pdo->commit();
        repondre(['ok' => true]);
    }
    $pdo->rollBack();
    repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
} catch (PDOException $e) {
    if ($pdo->inTransaction()) $pdo->rollBack();
    repondre(['ok' => false, 'error' => str_contains($e->getMessage(), 'Duplicate') ? 'Un compte existe déjà avec cette adresse e-mail.' : message_trigger($e, 'Enregistrement impossible.'), 'field' => 'email'], 409);
}
