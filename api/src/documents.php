<?php
declare(strict_types=1);

/**
 * Module 6 : pages imprimables (demande, affiche, bilan) et conservation des documents
 * avec versions. Une nouvelle version AJOUTE une ligne dans Document : les précédentes
 * restent consultables.
 */

require_once __DIR__ . '/acces.php';
require_once __DIR__ . '/doc_layout.php';

/** Types de documents que ce module sait générer et conserver. */
const M6_TYPES_GENERABLES = ['AFFICHE', 'BILAN', 'DEMANDE', 'AUTORISATION'];
/** Types réservés au personnel administratif (autorisation, dossier de demande). */
const M6_TYPES_PERSONNEL = ['DEMANDE', 'AUTORISATION'];

/** Types de pièces déposées (préfixe DEPOT_ pour ne jamais entrer en conflit avec les documents générés). */
const M6_TYPES_DEPOT = ['FICHE_ACTIVITE', 'AFFICHE', 'PROGRAMME', 'DOSSIER', 'BILAN', 'AUTRE'];
const M6_DEPOT_TAILLE_MAX = 10 * 1024 * 1024;
/** Extensions acceptées -> type MIME servi (toujours en téléchargement, jamais affiché dans la page). */
const M6_DEPOT_EXT = [
    'pdf' => 'application/pdf', 'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'webp' => 'image/webp',
    'doc' => 'application/msword', 'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'xls' => 'application/vnd.ms-excel', 'xlsx' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'ppt' => 'application/vnd.ms-powerpoint', 'pptx' => 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

function m6_storage_dir(): string
{
    return rtrim((string)(config()['storage_dir'] ?? (__DIR__ . '/../../storage/documents')), '/');
}

/** Rassemble les données déjà saisies (activité, clubs, salles, bilan) pour les pages imprimables. */
function m6_donnees_activite(int $idActivite): ?array
{
    $pdo = db();
    $st = $pdo->prepare('SELECT * FROM Activite WHERE id_activite = :id');
    $st->execute([':id' => $idActivite]);
    $act = $st->fetch();
    if (!$act) {
        return null;
    }

    $st = $pdo->prepare(
        'SELECT c.id_club, c.nom_club, c.sigle, o.est_initiateur
           FROM Organiser o JOIN Club c ON c.id_club = o.id_club
          WHERE o.id_activite = :id AND o.reponse = \'ACCEPTEE\'
          ORDER BY o.est_initiateur DESC, c.nom_club'
    );
    $st->execute([':id' => $idActivite]);
    $clubs = $st->fetchAll();

    // Salles : confirmées d'abord, puis en attente ; les réservations annulées sont ignorées.
    $st = $pdo->prepare(
        "SELECT s.code, s.nom_salle, s.batiment, r.date_reservation, r.heure_debut_res,
                r.heure_fin_res, r.statut_reservation
           FROM Reserver r JOIN Salle s ON s.id_salle = r.id_salle
          WHERE r.id_activite = :id AND r.statut_reservation <> 'ANNULEE'
          ORDER BY (r.statut_reservation = 'CONFIRMEE') DESC, r.date_reservation, r.heure_debut_res"
    );
    $st->execute([':id' => $idActivite]);
    $salles = $st->fetchAll();

    $st = $pdo->prepare('SELECT * FROM Bilan WHERE id_activite = :id');
    $st->execute([':id' => $idActivite]);
    $bilan = $st->fetch() ?: null;

    $st = $pdo->prepare('SELECT intitule, rang, laureat, montant, description FROM Prix WHERE id_activite = :id ORDER BY rang, id_prix');
    $st->execute([':id' => $idActivite]);

    $prix = $st->fetchAll();

    // Besoins du catalogue (matériel / logistique) avec la décision de l'ADE.
    $st = $pdo->prepare(
        'SELECT m.categorie, m.designation, b.quantite, b.approuve, b.quantite_approuvee, b.approuve_admin
           FROM Besoin_activite b JOIN Materiel m ON m.id_materiel = b.id_materiel
          WHERE b.id_activite = :id ORDER BY m.categorie, m.designation'
    );
    $st->execute([':id' => $idActivite]);
    $besoins = $st->fetchAll();

    // Organisateurs : bureau actif des clubs organisateurs (nom, prénom, filière, niveau, contact).
    $organisateurs = [];
    if ($clubs) {
        $in = implode(',', array_fill(0, count($clubs), '?'));
        $st = $pdo->prepare(
            "SELECT p.nom, p.prenom, e.filiere, e.niveau, p.email, p.telephone, a.fonction, c.sigle
               FROM Adhesion a JOIN Etudiant e ON e.id_etudiant = a.id_etudiant
               JOIN Personne p ON p.id_personne = e.id_personne JOIN Club c ON c.id_club = a.id_club
              WHERE a.id_club IN ($in) AND a.date_fin IS NULL AND a.fonction <> 'Membre'
              ORDER BY c.sigle, p.nom, p.prenom"
        );
        $st->execute(array_map(static fn($c) => (int)$c['id_club'], $clubs));
        $organisateurs = $st->fetchAll();
    }

    // Présences pointées (liste de présence jointe au bilan).
    $st = $pdo->prepare(
        'SELECT p.nom, p.prenom, e.cne, e.filiere, e.niveau, pa.present
           FROM Participer pa JOIN Etudiant e ON e.id_etudiant = pa.id_etudiant
           JOIN Personne p ON p.id_personne = e.id_personne
          WHERE pa.id_activite = :id ORDER BY p.nom, p.prenom'
    );
    $st->execute([':id' => $idActivite]);
    $presences = $st->fetchAll();

    // Photos jointes (retour en images), intégrées au document.
    $st = $pdo->prepare('SELECT fichier, legende FROM Photo WHERE id_activite = :id ORDER BY id_photo LIMIT 12');
    $st->execute([':id' => $idActivite]);
    $photos = $st->fetchAll();

    return ['activite' => $act, 'clubs' => $clubs, 'salles' => $salles, 'bilan' => $bilan, 'prix' => $prix,
            'besoins' => $besoins, 'organisateurs' => $organisateurs, 'presences' => $presences, 'photos' => $photos];
}

/** Squelette HTML commun : le bouton « Imprimer » et les liens sont masqués à l'impression. */
/**
 * Enregistre un fichier HTML généré comme NOUVELLE version dans Document.
 * La version est calculée par (activité, type) sous verrou : deux générations simultanées
 * ne peuvent pas produire la même version (la clé unique uq_document_version protège aussi).
 */
function m6_enregistrer_document(int $idActivite, string $type, string $html, array $actor): array
{
    if (!in_array($type, M6_TYPES_GENERABLES, true)) {
        throw new InvalidArgumentException('Type de document non généré par ce module.');
    }
    $pdo = db();
    $propreTx = !$pdo->inTransaction();
    if ($propreTx) {
        $pdo->beginTransaction();
    }
    try {
        $pdo->prepare('SELECT id_activite FROM Activite WHERE id_activite = :id FOR UPDATE')->execute([':id' => $idActivite]);
        $st = $pdo->prepare('SELECT COALESCE(MAX(version), 0) AS v FROM Document WHERE id_activite = :a AND type = :t');
        $st->execute([':a' => $idActivite, ':t' => $type]);
        $version = (int)$st->fetch()['v'] + 1;

        $dir = m6_storage_dir();
        if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
            throw new RuntimeException('Impossible de créer le répertoire de stockage des documents.');
        }
        $nom = sprintf('%s_%d_v%d.html', strtolower($type), $idActivite, $version);
        if (file_put_contents($dir . '/' . $nom, $html) === false) {
            throw new RuntimeException('Échec de l\'écriture du document.');
        }

        $ins = $pdo->prepare(
            'INSERT INTO Document
                (type, fichier, mime, taille, date_generation, version, recu_papier,
                 id_activite, id_personnel_emetteur, id_etudiant_deposant)
             VALUES (:t, :f, \'text/html\', :s, NOW(), :v, 0, :a, :emet, :etu)'
        );
        $ins->execute([
            ':t' => $type, ':f' => 'storage/documents/' . $nom, ':s' => strlen($html), ':v' => $version,
            ':a' => $idActivite, ':emet' => m6_id_personnel_emetteur($pdo, $actor),
            ':etu' => $actor['id_etudiant'] ?? null,
        ]);
        $idDoc = (int)$pdo->lastInsertId();
        if ($propreTx) {
            $pdo->commit();
        }
        return ['id_document' => $idDoc, 'type' => $type, 'version' => $version, 'fichier' => $nom];
    } catch (Throwable $e) {
        if ($propreTx && $pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

/** Génère et conserve l'affiche (ou le rapport de bilan) : nouvelle version à chaque appel. */
function genererDocument(int $idActivite, array|int $acteur, string $type): array
{
    $type = strtoupper(trim($type));
    try {
        $acteur = resolve_actor_m6($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
    if (!in_array($type, M6_TYPES_GENERABLES, true)) {
        return ['ok' => false, 'error' => 'Type invalide (AFFICHE, BILAN, DEMANDE ou AUTORISATION).'];
    }
    if (in_array($type, M6_TYPES_PERSONNEL, true)) {
        if (!m6_est_personnel($acteur)) {
            return ['ok' => false, 'error' => 'Ce document est émis par l\'administration.'];
        }
    } elseif (!m6_peut_ecrire_activite($acteur, $idActivite) && !m6_est_personnel($acteur)) {
        return ['ok' => false, 'error' => 'Vous ne pouvez pas générer de document pour cette activité.'];
    }
    $d = m6_donnees_activite($idActivite);
    if (!$d) {
        return ['ok' => false, 'error' => 'Activité introuvable.'];
    }
    if ($type === 'AUTORISATION' && !in_array($d['activite']['statut'] ?? '', ['ACCEPTEE', 'CLOTUREE'], true)) {
        return ['ok' => false, 'error' => 'L\'autorisation n\'est émise que pour une activité acceptée.'];
    }
    $html = match ($type) {
        'AFFICHE' => m6_html_affiche($d),
        'DEMANDE' => m6_html_demande($d),
        'AUTORISATION' => m6_html_autorisation($d),
        default => m6_html_bilan($d),
    };
    if ($html === null) {
        return ['ok' => false, 'error' => 'Aucun bilan enregistré pour cette activité.'];
    }
    try {
        $doc = m6_enregistrer_document($idActivite, $type, $html, $acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
    return ['ok' => true, 'document' => $doc];
}

/** Toutes les versions des documents d'une activité (la plus récente de chaque type est signalée). */
function listerDocumentsActivite(int $idActivite): array
{
    $st = db()->prepare(
        'SELECT d.id_document, d.type, d.version, d.fichier, d.mime, d.taille, d.date_generation,
                d.recu_papier, d.date_depot,
                (d.version = (SELECT MAX(d2.version) FROM Document d2
                               WHERE d2.id_activite = d.id_activite AND d2.type = d.type)) AS derniere_version
           FROM Document d
          WHERE d.id_activite = :a
          ORDER BY d.type, d.version DESC'
    );
    $st->execute([':a' => $idActivite]);
    $rows = $st->fetchAll();
    foreach ($rows as &$r) {
        $r['derniere_version'] = (bool)$r['derniere_version'];
        $r['url'] = 'document.php?id_document=' . (int)$r['id_document'];
    }
    unset($r);
    return $rows;
}

/** Variante locale de resolve_actor (évite de charger workflow.php pour ce module). */
function resolve_actor_m6(array|int $acteur): array
{
    if (is_int($acteur)) {
        $a = load_actor_by_personne_id($acteur);
        if (!$a) {
            throw new RuntimeException('Acteur introuvable ou inactif.');
        }
        return $a;
    }
    if (empty($acteur['id_personne'])) {
        throw new RuntimeException('Acteur invalide.');
    }
    return $acteur;
}


/** Dépose une pièce (PDF, image, Office) : nouvelle version par (activité, type). */
function deposerDocument(int $idActivite, array|int $acteur, string $cheminTmp, string $nomOrigine, string $typeSpa): array
{
    try {
        $acteur = resolve_actor_m6($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
    $typeSpa = strtoupper(trim($typeSpa));
    if (!in_array($typeSpa, M6_TYPES_DEPOT, true)) {
        return ['ok' => false, 'error' => 'Type de document inconnu.'];
    }
    if (!m6_peut_ecrire_activite($acteur, $idActivite) && !m6_est_personnel($acteur)) {
        return ['ok' => false, 'error' => 'Vous ne pouvez pas déposer de document pour cette activité.'];
    }
    if (!is_file($cheminTmp)) {
        return ['ok' => false, 'error' => 'Fichier introuvable.'];
    }
    $taille = (int)filesize($cheminTmp);
    if ($taille <= 0 || $taille > M6_DEPOT_TAILLE_MAX) {
        return ['ok' => false, 'error' => 'Le fichier doit peser entre 1 octet et 10 Mo.'];
    }
    $ext = strtolower(pathinfo($nomOrigine, PATHINFO_EXTENSION));
    if (!isset(M6_DEPOT_EXT[$ext])) {
        return ['ok' => false, 'error' => 'Format non accepté (PDF, images, Word, Excel, PowerPoint).'];
    }
    // Contrôle du contenu pour les formats dont on peut vérifier la signature
    $mimeReel = (string)(new finfo(FILEINFO_MIME_TYPE))->file($cheminTmp);
    $attendu = ['pdf' => ['application/pdf'], 'png' => ['image/png'], 'jpg' => ['image/jpeg'], 'jpeg' => ['image/jpeg'], 'webp' => ['image/webp']];
    if (isset($attendu[$ext]) && !in_array($mimeReel, $attendu[$ext], true)) {
        return ['ok' => false, 'error' => 'Le contenu du fichier ne correspond pas à son extension.'];
    }
    if (in_array($mimeReel, ['text/html', 'image/svg+xml', 'text/x-php', 'application/x-httpd-php'], true)) {
        return ['ok' => false, 'error' => 'Format non accepté.'];
    }
    $pdo = db();
    $st = $pdo->prepare('SELECT 1 FROM Activite WHERE id_activite = :a');
    $st->execute([':a' => $idActivite]);
    if (!$st->fetch()) {
        return ['ok' => false, 'error' => 'Activité introuvable.'];
    }
    $type = 'DEPOT_' . $typeSpa;
    $dir = m6_storage_dir();
    if (!is_dir($dir) && !mkdir($dir, 0775, true) && !is_dir($dir)) {
        return ['ok' => false, 'error' => 'Impossible de créer le répertoire de stockage des documents.'];
    }
    $base = pathinfo($nomOrigine, PATHINFO_FILENAME);
    $base = trim(preg_replace('/[^A-Za-z0-9._-]+/', '_', iconv('UTF-8', 'ASCII//TRANSLIT//IGNORE', $base) ?: 'document'), '._');
    $base = substr($base !== '' ? $base : 'document', 0, 60);
    $pdo->beginTransaction();
    try {
        $pdo->prepare('SELECT id_activite FROM Activite WHERE id_activite = :id FOR UPDATE')->execute([':id' => $idActivite]);
        $st = $pdo->prepare('SELECT COALESCE(MAX(version), 0) AS v FROM Document WHERE id_activite = :a AND type = :t');
        $st->execute([':a' => $idActivite, ':t' => $type]);
        $version = (int)$st->fetch()['v'] + 1;
        $nom = sprintf('depot_%d_v%d_%s__%s.%s', $idActivite, $version, bin2hex(random_bytes(4)), $base, $ext);
        if (!move_uploaded_file($cheminTmp, $dir . '/' . $nom)) {
            throw new RuntimeException('Échec de l\'enregistrement du fichier.');
        }
        $pdo->prepare(
            'INSERT INTO Document
                (type, fichier, mime, taille, date_generation, version, recu_papier,
                 id_activite, id_personnel_emetteur, id_etudiant_deposant, date_depot)
             VALUES (:t, :f, :m, :s, NOW(), :v, 0, :a, :emet, :etu, NOW())'
        )->execute([
            ':t' => $type, ':f' => 'storage/documents/' . $nom, ':m' => M6_DEPOT_EXT[$ext], ':s' => $taille, ':v' => $version,
            ':a' => $idActivite, ':emet' => m6_id_personnel_emetteur($pdo, $acteur), ':etu' => $acteur['id_etudiant'] ?? null,
        ]);
        $idDoc = (int)$pdo->lastInsertId();
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
    return ['ok' => true, 'document' => ['id_document' => $idDoc, 'type' => $type, 'version' => $version]];
}

/** Supprime une version : le RVE tout document ; le déposant (bureau du club) ses propres dépôts. */
function supprimerDocument(int $idDocument, array|int $acteur): array
{
    try {
        $acteur = resolve_actor_m6($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
    $st = db()->prepare('SELECT id_document, id_activite, type, fichier, id_etudiant_deposant FROM Document WHERE id_document = :d');
    $st->execute([':d' => $idDocument]);
    $doc = $st->fetch();
    if (!$doc) {
        return ['ok' => false, 'error' => 'Document introuvable.'];
    }
    $rve = in_array('RVE', $acteur['roles'] ?? [], true);
    $sien = str_starts_with($doc['type'], 'DEPOT_') && m6_peut_ecrire_activite($acteur, (int)$doc['id_activite'])
        && !empty($acteur['id_etudiant']) && (int)$doc['id_etudiant_deposant'] === (int)$acteur['id_etudiant'];
    if (!$rve && !$sien) {
        return ['ok' => false, 'error' => 'Action non autorisée.'];
    }
    if ($doc['type'] === 'FICHE_ACTIVITE') {
        return ['ok' => false, 'error' => 'La fiche d\'activité du circuit ne se supprime pas.'];
    }
    db()->prepare('DELETE FROM Document WHERE id_document = :d')->execute([':d' => $idDocument]);
    $chemin = realpath(m6_storage_dir() . '/' . basename((string)$doc['fichier']));
    $dir = realpath(m6_storage_dir());
    if ($chemin && $dir && str_starts_with($chemin, $dir) && is_file($chemin)) {
        @unlink($chemin);
    }
    return ['ok' => true];
}
