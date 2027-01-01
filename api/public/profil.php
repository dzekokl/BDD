<?php
declare(strict_types=1);
// Profil personnel, préférences, photo de profil, fiche de l'ADE.
//  GET  ?photo=<id_personne>   -> photo de profil          GET ?logo=1 -> logo de l'ADE      GET ?logo_club=<id_club> -> logo d'un club
//  POST JSON : {action: profil|preferences|photo_retirer|ade|logo_retirer|logo_club_retirer, ...}
//  POST multipart : action=photo (fichier « image »), action=logo (RVE ou personnel ADE) ou action=logo_club + id_club (RVE ou président / vice-président du club)
//   profil      : prenom, nom, telephone, sexe (M|F|''), date_naissance, cin  [+ grade, departement, bureau | fonction, service, bureau, telephone_interne selon le compte]
//   preferences : emailNotif, digest (booléens)
//   ade         : nom, sigle, annee_mandat, email, description (RVE ou personnel ADE)
require __DIR__ . '/../src/personnes.php';
require_once __DIR__ . '/../src/bilan.php';
$u = require_login();
$pdo = db();
$moi = (int)$u['id_personne'];

const IMG_MIMES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];

function peut_gerer_ade(array $u): bool { return est_rve($u) || in_array('ADE', $u['roles'] ?? [], true); }

function peut_voir_photo(PDO $pdo, array $u, int $idCible): bool {
    if (est_rve($u) || array_intersect(['ADE', 'ADMINISTRATION', 'SG'], $u['roles'] ?? [])) return true;
    $mesClubs = array_map('intval', array_merge(array_column($u['clubs_diriges'] ?? [], 'id_club'), array_column($u['clubs_parraines'] ?? [], 'id_club')));
    if (!$mesClubs) return false;
    $in = implode(',', $mesClubs);
    $st = $pdo->prepare("SELECT 1 FROM Etudiant e JOIN Diriger_club dc ON dc.id_etudiant = e.id_etudiant
                          WHERE e.id_personne = :p AND dc.id_club IN ($in) AND " . SQL_DIRIGER_ACTIF . "
                         UNION SELECT 1 FROM Parrain pa JOIN Parrainer pr ON pr.id_parrain = pa.id_parrain
                          WHERE pa.id_personne = :p2 AND pr.id_club IN ($in)
                            AND pr.date_debut_parrainage <= CURDATE() AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE()) LIMIT 1");
    $st->execute([':p' => $idCible, ':p2' => $idCible]);
    return (bool)$st->fetchColumn();
}

function envoyer_image(?string $fichier): never {
    $dir = realpath(m6_photos_dir());
    $path = $fichier && $dir ? realpath($dir . '/' . basename($fichier)) : false;
    if (!$path || !str_starts_with($path, $dir) || !is_file($path)) { http_response_code(404); header('Content-Type: application/json'); echo '{"ok":false,"error":"Image introuvable."}'; exit; }
    header('Content-Type: ' . (string)(new finfo(FILEINFO_MIME_TYPE))->file($path));
    header('X-Content-Type-Options: nosniff'); header('Cache-Control: private, no-cache');
    readfile($path); exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['logo'])) {
        envoyer_image($pdo->query('SELECT logo FROM Profil_ADE WHERE id = 1')->fetchColumn() ?: null);
    }
    if (isset($_GET['logo_club'])) {
        $s = $pdo->prepare('SELECT logo FROM Club WHERE id_club = ?'); $s->execute([(int)$_GET['logo_club']]);
        envoyer_image($s->fetchColumn() ?: null);
    }
    $id = (int)($_GET['photo'] ?? 0);
    // Une photo n'est montrée qu'à son propriétaire, au RVE / ADE / Administration, ou aux responsables d'un club dont la personne fait partie (bureau ou parrain)
    if ($id <= 0 || ($id !== $moi && !peut_voir_photo($pdo, $u, $id))) repondre(['ok' => false, 'error' => 'Accès refusé.'], 403);
    $s = $pdo->prepare('SELECT photo FROM Personne WHERE id_personne = ?'); $s->execute([$id]);
    envoyer_image($s->fetchColumn() ?: null);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') repondre(['ok' => false, 'error' => 'Méthode non autorisée.'], 405);
if (!verify_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) repondre(['ok' => false, 'error' => 'Jeton CSRF invalide.'], 403);
$d = $_POST ?: (json_decode((string)file_get_contents('php://input'), true) ?: []);
$action = (string)($d['action'] ?? '');

/** Enregistre l'image téléversée et renvoie le chemin relatif (ou répond par une erreur). */
function enregistrer_image(string $prefixe): string {
    $f = $_FILES['image'] ?? null;
    if (!$f || ($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK || !is_uploaded_file($f['tmp_name'])) repondre(['ok' => false, 'error' => 'Aucune image reçue (5 Mo maximum).'], 400);
    if ((int)$f['size'] <= 0 || (int)$f['size'] > 5 * 1024 * 1024) repondre(['ok' => false, 'error' => 'Image de 5 Mo maximum.'], 400);
    $mime = (string)(new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    if (!isset(IMG_MIMES[$mime])) repondre(['ok' => false, 'error' => 'Format non accepté (JPEG, PNG ou WebP).'], 400);
    $dir = m6_photos_dir();
    if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) repondre(['ok' => false, 'error' => 'Stockage indisponible.'], 500);
    $nom = $prefixe . '_' . bin2hex(random_bytes(8)) . '.' . IMG_MIMES[$mime];
    if (!move_uploaded_file($f['tmp_name'], $dir . '/' . $nom)) repondre(['ok' => false, 'error' => 'Échec de l\'enregistrement.'], 500);
    return 'storage/photos/' . $nom;
}
function supprimer_image(?string $chemin): void {
    if (!$chemin) return;
    $dir = realpath(m6_photos_dir()); $p = $dir ? realpath($dir . '/' . basename($chemin)) : false;
    if ($p && str_starts_with($p, $dir) && is_file($p)) @unlink($p);
}

switch ($action) {
    case 'profil':
        $prenom = trim((string)($d['prenom'] ?? '')); $nom = trim((string)($d['nom'] ?? ''));
        if (mb_strlen($prenom) < 2) repondre(['ok' => false, 'error' => 'Prénom : 2 caractères minimum.', 'field' => 'firstName'], 422);
        if (mb_strlen($nom) < 2) repondre(['ok' => false, 'error' => 'Nom : 2 caractères minimum.', 'field' => 'lastName'], 422);
        $sexe = strtoupper(trim((string)($d['sexe'] ?? '')));
        if ($sexe !== '' && !in_array($sexe, ['M', 'F'], true)) repondre(['ok' => false, 'error' => 'Sexe invalide.', 'field' => 'sexe'], 422);
        $naiss = trim((string)($d['date_naissance'] ?? ''));
        if ($naiss !== '' && (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $naiss) || $naiss > date('Y-m-d'))) repondre(['ok' => false, 'error' => 'Date de naissance invalide.', 'field' => 'birthDate'], 422);
        $cin = strtoupper(trim((string)($d['cin'] ?? '')));
        if (mb_strlen($cin) > 10) repondre(['ok' => false, 'error' => 'CIN : 10 caractères maximum.', 'field' => 'cin'], 422);
        try {
            $pdo->beginTransaction();
            $pdo->prepare('UPDATE Personne SET prenom=?, nom=?, telephone=?, sexe=?, date_naissance=?, cin=? WHERE id_personne=?')
                ->execute([mb_substr($prenom, 0, 50), mb_substr($nom, 0, 100), trim((string)($d['telephone'] ?? '')) ?: null, $sexe ?: null, $naiss ?: null, $cin ?: null, $moi]);
            if (!empty($u['id_parrain']) && array_key_exists('grade', $d)) {
                $pdo->prepare('UPDATE Parrain SET grade=?, departement=?, bureau=? WHERE id_personne=?')
                    ->execute([trim((string)$d['grade']) ?: null, trim((string)($d['departement'] ?? '')) ?: null, trim((string)($d['bureau'] ?? '')) ?: null, $moi]);
            }
            if (!empty($u['id_personnel']) && array_key_exists('service', $d)) {
                // La fonction est fixée par le RVE (elle accompagne le rôle) ; le reste est modifiable
                $pdo->prepare('UPDATE Personnel_administratif SET service=?, bureau=?, telephone_interne=? WHERE id_personne=?')
                    ->execute([trim((string)$d['service']) ?: null, trim((string)($d['bureau'] ?? '')) ?: null, trim((string)($d['telephone_interne'] ?? '')) ?: null, $moi]);
            }
            $pdo->commit();
        } catch (PDOException $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            repondre(['ok' => false, 'error' => str_contains($e->getMessage(), 'uq_personne_cin') ? 'Ce CIN est déjà utilisé.' : 'Données invalides.', 'field' => 'cin'], 409);
        }
        repondre(['ok' => true]);

    case 'preferences':
        $prefs = ['emailNotif' => !empty($d['emailNotif']) && $d['emailNotif'] !== 'false', 'digest' => !empty($d['digest']) && $d['digest'] !== 'false'];
        $pdo->prepare('UPDATE Personne SET preferences = ? WHERE id_personne = ?')->execute([json_encode($prefs), $moi]);
        repondre(['ok' => true, 'preferences' => $prefs]);

    case 'photo':
        $ancien = $pdo->query('SELECT photo FROM Personne WHERE id_personne = ' . $moi)->fetchColumn();
        $chemin = enregistrer_image('profil' . $moi);
        $pdo->prepare('UPDATE Personne SET photo = ? WHERE id_personne = ?')->execute([$chemin, $moi]);
        supprimer_image($ancien ?: null);
        repondre(['ok' => true]);

    case 'photo_retirer':
        $ancien = $pdo->query('SELECT photo FROM Personne WHERE id_personne = ' . $moi)->fetchColumn();
        $pdo->prepare('UPDATE Personne SET photo = NULL WHERE id_personne = ?')->execute([$moi]);
        supprimer_image($ancien ?: null);
        repondre(['ok' => true]);

    case 'ade':
    case 'logo':
    case 'logo_retirer':
        if (!peut_gerer_ade($u)) repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403);
        if ($action === 'ade') {
            $nom = trim((string)($d['nom'] ?? ''));
            if (mb_strlen($nom) < 3) repondre(['ok' => false, 'error' => 'Nom trop court.', 'field' => 'name'], 422);
            $email = trim((string)($d['email'] ?? ''));
            if ($email !== '' && !filter_var($email, FILTER_VALIDATE_EMAIL)) repondre(['ok' => false, 'error' => 'Adresse e-mail invalide.', 'field' => 'email'], 422);
            $annee = trim((string)($d['annee_mandat'] ?? ''));
            if ($annee !== '' && !preg_match('/^\d{4}-\d{4}$/', $annee)) repondre(['ok' => false, 'error' => 'Année de mandat : format 2026-2027.', 'field' => 'year'], 422);
            $pdo->prepare('UPDATE Profil_ADE SET nom=?, sigle=?, annee_mandat=?, email=?, description=? WHERE id=1')
                ->execute([mb_substr($nom, 0, 100), mb_substr(trim((string)($d['sigle'] ?? '')), 0, 12) ?: null, $annee ?: null, $email ?: null, mb_substr(trim((string)($d['description'] ?? '')), 0, 600) ?: null]);
            journaliser($u, 'ade.profil', 'ADE', $nom);
        } else {
            $ancien = $pdo->query('SELECT logo FROM Profil_ADE WHERE id = 1')->fetchColumn();
            $chemin = $action === 'logo' ? enregistrer_image('logo_ade') : null;
            $pdo->prepare('UPDATE Profil_ADE SET logo = ? WHERE id = 1')->execute([$chemin]);
            supprimer_image($ancien ?: null);
            journaliser($u, $action === 'logo' ? 'ade.logo' : 'ade.logo.retire', 'ADE');
        }
        repondre(['ok' => true]);

    case 'photo_etudiant':
        // Photo d'un membre du bureau (trombinoscope) : RVE ou président / vice-président du club concerné
        $idClub = (int)($d['id_club'] ?? 0);
        if ($idClub <= 0 || !peut_gerer_club($u, $idClub)) repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403);
        $cne = strtoupper(trim((string)($d['cne'] ?? '')));
        $st = $pdo->prepare('SELECT e.id_personne, p.photo FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne
                              WHERE e.cne = ? AND (EXISTS (SELECT 1 FROM Diriger_club d WHERE d.id_etudiant = e.id_etudiant AND d.id_club = ?)
                                                OR EXISTS (SELECT 1 FROM Adhesion a WHERE a.id_etudiant = e.id_etudiant AND a.id_club = ?))');
        $st->execute([$cne, $idClub, $idClub]);
        $row = $st->fetch();
        if (!$row) repondre(['ok' => false, 'error' => 'Étudiant introuvable dans ce club.'], 404);
        $chemin = enregistrer_image('profil' . (int)$row['id_personne']);
        $pdo->prepare('UPDATE Personne SET photo = ? WHERE id_personne = ?')->execute([$chemin, (int)$row['id_personne']]);
        supprimer_image($row['photo'] ?: null);
        journaliser($u, 'club.photo_membre', (string)$idClub, $cne);
        repondre(['ok' => true]);

    case 'logo_club':
    case 'logo_club_retirer':
        $idClub = (int)($d['id_club'] ?? 0);
        if ($idClub <= 0 || !peut_gerer_club($u, $idClub)) repondre(['ok' => false, 'error' => 'Action non autorisée pour votre rôle.'], 403);
        $st = $pdo->prepare('SELECT logo FROM Club WHERE id_club = ?'); $st->execute([$idClub]);
        $ligne = $st->fetch(PDO::FETCH_NUM);
        if ($ligne === false) repondre(['ok' => false, 'error' => 'Club introuvable.'], 404);
        $ancien = $ligne[0];
        $chemin = $action === 'logo_club' ? enregistrer_image('logo_club') : null;
        $pdo->prepare('UPDATE Club SET logo = ? WHERE id_club = ?')->execute([$chemin, $idClub]);
        supprimer_image($ancien ?: null);
        journaliser($u, $action === 'logo_club' ? 'club.logo' : 'club.logo.retire', 'CLUB', (string)$idClub);
        repondre(['ok' => true]);

    default:
        repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
}
