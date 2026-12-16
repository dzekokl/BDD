<?php
declare(strict_types=1);

/**
 * Module 6 : bilan d'une activité réalisée, prix, photos et clôture.
 * Un seul bilan par activité (Bilan.uq_bilan_activite) : corriger = mettre à jour la ligne.
 */

require_once __DIR__ . '/documents.php';

function m6_photos_dir(): string
{
    return rtrim((string)(config()['photos_dir'] ?? (__DIR__ . '/../../storage/photos')), '/');
}

/** Contrôles côté serveur ; renvoie un tableau champ => message. */
function m6_valider_bilan(array $d): array
{
    $e = [];
    if (m6_len(trim((string)($d['resume'] ?? ''))) < 10) {
        $e['resume'] = 'Résumé : 10 caractères minimum.';
    }
    foreach (['nb_participants_reel' => 'Nombre de participants réels', 'nb_invites' => 'Nombre d\'invités'] as $k => $lib) {
        $v = $d[$k] ?? ($k === 'nb_invites' ? 0 : null);
        if ($v === null || $v === '' || !is_numeric($v) || (float)$v < 0 || (float)$v != floor((float)$v)) {
            $e[$k] = "{$lib} : entier positif ou nul requis.";
        }
    }
    $b = $d['budget_reel'] ?? null;
    if ($b === null || $b === '' || !is_numeric($b) || (float)$b < 0) {
        $e['budget_reel'] = 'Budget réel (DH) : nombre positif ou nul requis.';
    }
    foreach (($d['prix'] ?? []) as $i => $p) {
        if (trim((string)($p['intitule'] ?? '')) === '') {
            $e["prix.{$i}.intitule"] = 'Intitulé du prix requis.';
        }
        if (isset($p['montant']) && $p['montant'] !== '' && (!is_numeric($p['montant']) || (float)$p['montant'] < 0)) {
            $e["prix.{$i}.montant"] = 'Montant invalide.';
        }
    }
    return $e;
}

/**
 * Enregistre (création ou correction) le bilan.
 * $data : id_activite, resume, points_forts, difficultes, nb_participants_reel, nb_invites,
 *         budget_reel, prix (liste facultative), cloturer (bool).
 */
function enregistrerBilan(array $data, array|int $acteur): array
{
    try {
        $acteur = resolve_actor_m6($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => $e->getMessage()];
    }
    $idActivite = (int)($data['id_activite'] ?? 0);
    if ($idActivite <= 0) {
        return ['ok' => false, 'error' => 'Identifiant d\'activité invalide.'];
    }
    if (!m6_peut_ecrire_activite($acteur, $idActivite)) {
        return ['ok' => false, 'error' => 'Seul le président ou le vice-président d\'un club organisateur peut saisir le bilan.'];
    }
    $erreurs = m6_valider_bilan($data);
    if ($erreurs) {
        return ['ok' => false, 'error' => 'Bilan incomplet ou invalide.', 'errors' => $erreurs];
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('SELECT * FROM Activite WHERE id_activite = :id FOR UPDATE');
        $st->execute([':id' => $idActivite]);
        $act = $st->fetch();
        if (!$act) {
            throw new RuntimeException('Activité introuvable.');
        }
        if (!in_array($act['statut'], ['ACCEPTEE', 'CLOTUREE'], true)) {
            throw new RuntimeException('Seule une activité acceptée (ou déjà clôturée) peut recevoir un bilan.');
        }
        $avantFin = (bool)(config()['bilan_avant_fin_autorise'] ?? false);
        if ($act['statut'] === 'ACCEPTEE' && !$avantFin && $act['date_fin'] > date('Y-m-d')) {
            throw new RuntimeException('Le bilan se saisit après la fin de l\'activité.');
        }
        $dejaCloturee = $act['statut'] === 'CLOTUREE';

        $pdo->prepare(
            'INSERT INTO Bilan
                (id_activite, resume, points_forts, difficultes, nb_participants_reel,
                 nb_invites, budget_reel, date_saisie, id_etudiant_auteur)
             VALUES (:a, :r, :pf, :di, :np, :ni, :br, NOW(), :aut)
             ON DUPLICATE KEY UPDATE
                resume = VALUES(resume), points_forts = VALUES(points_forts),
                difficultes = VALUES(difficultes), nb_participants_reel = VALUES(nb_participants_reel),
                nb_invites = VALUES(nb_invites), budget_reel = VALUES(budget_reel),
                date_saisie = NOW()'
        )->execute([
            ':a'   => $idActivite,
            ':r'   => trim((string)$data['resume']),
            ':pf'  => trim((string)($data['points_forts'] ?? '')) ?: null,
            ':di'  => trim((string)($data['difficultes'] ?? '')) ?: null,
            ':np'  => (int)$data['nb_participants_reel'],
            ':ni'  => (int)($data['nb_invites'] ?? 0),
            ':br'  => round((float)$data['budget_reel'], 2),
            ':aut' => $acteur['id_etudiant'],
        ]);

        if (array_key_exists('prix', $data) && is_array($data['prix'])) {
            $pdo->prepare('DELETE FROM Prix WHERE id_activite = :a')->execute([':a' => $idActivite]);
            $insP = $pdo->prepare(
                'INSERT INTO Prix (id_activite, intitule, rang, laureat, montant)
                 VALUES (:a, :i, :r, :l, :m)'
            );
            foreach ($data['prix'] as $p) {
                $insP->execute([
                    ':a' => $idActivite,
                    ':i' => trim((string)$p['intitule']),
                    ':r' => (isset($p['rang']) && $p['rang'] !== '') ? (int)$p['rang'] : null,
                    ':l' => trim((string)($p['laureat'] ?? '')) ?: null,
                    ':m' => (isset($p['montant']) && $p['montant'] !== '') ? round((float)$p['montant'], 2) : null,
                ]);
            }
        }

        $cloture = false;
        if (!empty($data['cloturer']) && !$dejaCloturee) {
            if ((bool)(config()['bilan_photo_obligatoire'] ?? false)) {
                $n = $pdo->prepare('SELECT COUNT(*) AS n FROM Photo WHERE id_activite = :a');
                $n->execute([':a' => $idActivite]);
                if ((int)$n->fetch()['n'] < 1) {
                    throw new RuntimeException('Ajoutez au moins une photo avant de clôturer.');
                }
            }
            m6_cloturer_dans_transaction($pdo, $act, $acteur);
            $cloture = true;
        }

        // Rapport de bilan conservé : une nouvelle version à chaque enregistrement.
        $doc = null;
        $d = m6_donnees_activite($idActivite);
        $html = $d ? m6_html_bilan($d) : null;
        if ($html !== null) {
            $doc = m6_enregistrer_document($idActivite, 'BILAN', $html, $acteur);
        }

        $pdo->commit();
        return [
            'ok'          => true,
            'id_activite' => $idActivite,
            'cloturee'    => $cloture || $dejaCloturee,
            'document'    => $doc,
        ];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        return ['ok' => false, 'error' => $e->getMessage()];
    }
}

/**
 * Passage ACCEPTEE -> CLOTUREE, tracé dans Validation (même modèle que changerStatut) et
 * notifié au responsable / à la vie étudiante. À appeler DANS une transaction déjà ouverte,
 * avec la ligne Activite verrouillée. Une activité déjà clôturée est ignorée (pas de double trace).
 */
function m6_cloturer_dans_transaction(PDO $pdo, array $act, array $acteur): void
{
    if ($act['statut'] !== 'ACCEPTEE') {
        throw new RuntimeException('Seule une activité acceptée peut être clôturée (statut actuel : ' . $act['statut'] . ').');
    }
    $pdo->prepare('UPDATE Activite SET statut = \'CLOTUREE\' WHERE id_activite = :id')
        ->execute([':id' => $act['id_activite']]);

    $pdo->prepare(
        'INSERT INTO Validation
            (decision, motif_refus, date_decision, ancien_statut, nouveau_statut,
             id_activite, id_etape, id_personne, id_club)
         VALUES (\'ACCEPTE\', NULL, NOW(), \'ACCEPTEE\', \'CLOTUREE\', :a, :e, :p, NULL)'
    )->execute([':a' => $act['id_activite'], ':e' => $act['id_etape_courante'], ':p' => $acteur['id_personne']]);

    $dest = $pdo->query(
        "SELECT p.id_personne FROM Personnel_administratif p WHERE p.role_workflow IN ('RVE', 'RESP_ACTIVITES')"
    )->fetchAll();
    $ins = $pdo->prepare(
        'INSERT INTO Notification (id_personne, id_activite, type, message, lu, date_creation)
         VALUES (:p, :a, \'bilan\', :m, 0, NOW())'
    );
    $msg = m6_cut('Bilan déposé et activité clôturée : « ' . $act['titre'] . ' ».', 255);
    foreach ($dest as $row) {
        $ins->execute([':p' => $row['id_personne'], ':a' => $act['id_activite'], ':m' => $msg]);
    }
}

/** Bilan complet d'une activité (lecture) : bilan, photos, prix, présences, droits de l'acteur. */
function getBilanActivite(int $idActivite, array $acteur): array
{
    if (!m6_peut_lire_activite($acteur, $idActivite)) {
        return ['ok' => false, 'error' => 'Accès refusé à cette activité.', 'status' => 403];
    }
    $pdo = db();
    $st = $pdo->prepare(
        'SELECT id_activite, reference, titre, type, date_debut, date_fin, statut,
                nb_participants_prevus, budget_prevu, subvention_accordee
           FROM Activite WHERE id_activite = :id'
    );
    $st->execute([':id' => $idActivite]);
    $act = $st->fetch();
    if (!$act) {
        return ['ok' => false, 'error' => 'Activité introuvable.', 'status' => 404];
    }
    $st = $pdo->prepare('SELECT * FROM Bilan WHERE id_activite = :id');
    $st->execute([':id' => $idActivite]);
    $bilan = $st->fetch() ?: null;

    $st = $pdo->prepare('SELECT id_photo, legende, mime, taille, date_ajout FROM Photo WHERE id_activite = :id ORDER BY id_photo');
    $st->execute([':id' => $idActivite]);
    $photos = $st->fetchAll();
    foreach ($photos as &$p) {
        $p['url'] = 'photo.php?id_photo=' . (int)$p['id_photo'];
    }
    unset($p);

    $st = $pdo->prepare('SELECT id_prix, intitule, rang, laureat, montant FROM Prix WHERE id_activite = :id ORDER BY rang, id_prix');
    $st->execute([':id' => $idActivite]);
    $prix = $st->fetchAll();

    $st = $pdo->prepare(
        'SELECT COUNT(*) AS pointes, COALESCE(SUM(present = 1), 0) AS presents FROM Participer WHERE id_activite = :id'
    );
    $st->execute([':id' => $idActivite]);
    $pres = $st->fetch();

    return [
        'ok'          => true,
        'activite'    => $act,
        'bilan'       => $bilan,
        'photos'      => $photos,
        'prix'        => $prix,
        'presences'   => ['pointes' => (int)$pres['pointes'], 'presents' => (int)$pres['presents']],
        'peut_modifier' => m6_peut_ecrire_activite($acteur, $idActivite)
                           && in_array($act['statut'], ['ACCEPTEE', 'CLOTUREE'], true),
        'documents'   => listerDocumentsActivite($idActivite),
    ];
}

/* ------------------------------------------------------------------ photos */

const M6_PHOTO_MIMES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
const M6_PHOTO_TAILLE_MAX = 5 * 1024 * 1024; // 5 Mo

/**
 * Ajoute une photo au bilan. Type vérifié sur le CONTENU du fichier (pas sur son nom),
 * taille limitée, nom généré aléatoirement, stockage hors du dossier public.
 */
function ajouterPhoto(int $idActivite, array|int $acteur, string $cheminTmp, ?string $legende = null, bool $televerse = true): array
{
    try {
        $acteur = resolve_actor_m6($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => $e->getMessage()];
    }
    if (!m6_peut_ecrire_activite($acteur, $idActivite)) {
        return ['ok' => false, 'error' => 'Seul le président ou le vice-président d\'un club organisateur peut ajouter des photos.'];
    }
    if (!is_file($cheminTmp)) {
        return ['ok' => false, 'error' => 'Fichier introuvable.'];
    }
    $taille = (int)filesize($cheminTmp);
    if ($taille <= 0 || $taille > M6_PHOTO_TAILLE_MAX) {
        return ['ok' => false, 'error' => 'La photo doit peser entre 1 octet et 5 Mo.'];
    }
    $mime = (string)(new finfo(FILEINFO_MIME_TYPE))->file($cheminTmp);
    if (!isset(M6_PHOTO_MIMES[$mime])) {
        return ['ok' => false, 'error' => 'Format non accepté (JPEG, PNG ou WebP uniquement).'];
    }

    $pdo = db();
    $st = $pdo->prepare('SELECT statut FROM Activite WHERE id_activite = :id');
    $st->execute([':id' => $idActivite]);
    $act = $st->fetch();
    if (!$act) {
        return ['ok' => false, 'error' => 'Activité introuvable.'];
    }
    if (!in_array($act['statut'], ['ACCEPTEE', 'CLOTUREE'], true)) {
        return ['ok' => false, 'error' => 'Les photos se joignent à une activité acceptée ou clôturée.'];
    }

    $dir = m6_photos_dir();
    if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
        return ['ok' => false, 'error' => 'Impossible de créer le répertoire des photos.'];
    }
    $nom = sprintf('act%d_%s.%s', $idActivite, bin2hex(random_bytes(8)), M6_PHOTO_MIMES[$mime]);
    $dest = $dir . '/' . $nom;
    $ok = $televerse ? move_uploaded_file($cheminTmp, $dest) : copy($cheminTmp, $dest);
    if (!$ok) {
        return ['ok' => false, 'error' => 'Échec de l\'enregistrement de la photo.'];
    }

    $pdo->prepare(
        'INSERT INTO Photo (id_activite, fichier, legende, mime, taille, date_ajout)
         VALUES (:a, :f, :l, :m, :t, NOW())'
    )->execute([
        ':a' => $idActivite, ':f' => 'storage/photos/' . $nom,
        ':l' => $legende !== null && trim($legende) !== '' ? m6_cut(trim($legende), 200) : null,
        ':m' => $mime, ':t' => $taille,
    ]);
    return ['ok' => true, 'id_photo' => (int)$pdo->lastInsertId(), 'url' => 'photo.php?id_photo=' . (int)$pdo->lastInsertId()];
}

function supprimerPhoto(int $idPhoto, array|int $acteur): array
{
    try {
        $acteur = resolve_actor_m6($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => $e->getMessage()];
    }
    $pdo = db();
    $st = $pdo->prepare('SELECT id_activite, fichier FROM Photo WHERE id_photo = :id');
    $st->execute([':id' => $idPhoto]);
    $p = $st->fetch();
    if (!$p) {
        return ['ok' => false, 'error' => 'Photo introuvable.'];
    }
    if (!m6_peut_ecrire_activite($acteur, (int)$p['id_activite'])) {
        return ['ok' => false, 'error' => 'Suppression non autorisée.'];
    }
    $pdo->prepare('DELETE FROM Photo WHERE id_photo = :id')->execute([':id' => $idPhoto]);
    $chemin = m6_photos_dir() . '/' . basename((string)$p['fichier']);
    if (is_file($chemin)) {
        @unlink($chemin);
    }
    return ['ok' => true];
}

/** Chemin disque d'une photo si l'acteur a le droit de la voir (sinon null + code HTTP). */
function cheminPhoto(int $idPhoto, array $acteur): array
{
    $st = db()->prepare('SELECT id_activite, fichier, mime FROM Photo WHERE id_photo = :id');
    $st->execute([':id' => $idPhoto]);
    $p = $st->fetch();
    if (!$p) {
        return ['ok' => false, 'status' => 404, 'error' => 'Photo introuvable.'];
    }
    if (!m6_peut_lire_activite($acteur, (int)$p['id_activite'])) {
        return ['ok' => false, 'status' => 403, 'error' => 'Accès refusé.'];
    }
    $dir = realpath(m6_photos_dir());
    $path = $dir ? realpath($dir . '/' . basename((string)$p['fichier'])) : false;
    if (!$path || !str_starts_with($path, $dir) || !is_file($path)) {
        return ['ok' => false, 'status' => 404, 'error' => 'Fichier introuvable sur le serveur.'];
    }
    $mime = isset(M6_PHOTO_MIMES[(string)$p['mime']]) ? (string)$p['mime'] : 'application/octet-stream';
    return ['ok' => true, 'path' => $path, 'mime' => $mime];
}
