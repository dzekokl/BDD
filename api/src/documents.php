<?php
declare(strict_types=1);

/**
 * Module 6 : pages imprimables (demande, affiche, bilan) et conservation des documents
 * avec versions. Une nouvelle version AJOUTE une ligne dans Document : les précédentes
 * restent consultables.
 */

require_once __DIR__ . '/acces.php';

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
          WHERE o.id_activite = :id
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

    return ['activite' => $act, 'clubs' => $clubs, 'salles' => $salles, 'bilan' => $bilan, 'prix' => $st->fetchAll()];
}

/** Squelette HTML commun : le bouton « Imprimer » et les liens sont masqués à l'impression. */
function m6_page_html(string $titre, string $corps, string $cssSupp = ''): string
{
    $t = m6_esc($titre);
    return <<<HTML
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{$t}</title>
<style>
  body { font-family: Arial, Helvetica, sans-serif; margin: 0; color: #1f2937; background: #f3f4f6; }
  .page { max-width: 820px; margin: 24px auto; background: #fff; padding: 36px 44px; box-shadow: 0 1px 6px rgba(0,0,0,.15); }
  .barre { max-width: 820px; margin: 16px auto 0; display: flex; gap: 8px; justify-content: flex-end; }
  .barre button { padding: 8px 16px; font-size: 14px; cursor: pointer; border: 2px solid #0f3d75; background: #0f3d75; color: #fff; border-radius: 4px; }
  h1 { color: #0f3d75; border-bottom: 2px solid #0f3d75; padding-bottom: 8px; font-size: 22px; }
  h2 { color: #0f3d75; font-size: 16px; margin-top: 22px; }
  .meta { background: #f3f4f6; padding: 12px 14px; border-radius: 6px; }
  .meta p { margin: 4px 0; }
  table { border-collapse: collapse; width: 100%; margin-top: 8px; }
  th, td { border: 1px solid #9ca3af; padding: 6px 8px; text-align: left; font-size: 14px; }
  .sign { margin-top: 40px; display: flex; justify-content: space-between; gap: 16px; }
  .box { border: 1px dashed #6b7280; padding: 14px; width: 45%; min-height: 80px; }
  small { color: #6b7280; }
  {$cssSupp}
  @media print {
    body { background: #fff; }
    .barre, .no-print { display: none !important; }
    .page { box-shadow: none; margin: 0; max-width: none; padding: 0; }
    @page { margin: 14mm; }
  }
</style>
</head>
<body>
<div class="barre no-print"><button type="button" onclick="window.print()">Imprimer</button></div>
<div class="page">
{$corps}
</div>
</body>
</html>
HTML;
}

function m6_liste_clubs_html(array $clubs): string
{
    $h = '';
    foreach ($clubs as $c) {
        $tag = (int)$c['est_initiateur'] ? ' (initiateur)' : '';
        $h .= '<li>' . m6_esc($c['nom_club']) . ' [' . m6_esc($c['sigle']) . ']' . $tag . '</li>';
    }
    return $h !== '' ? "<ul>{$h}</ul>" : '<p><small>Aucun club.</small></p>';
}

function m6_liste_salles_html(array $salles): string
{
    $h = '';
    foreach ($salles as $s) {
        $etat = $s['statut_reservation'] === 'CONFIRMEE' ? 'confirmée' : 'en attente de confirmation';
        $h .= sprintf(
            '<li>%s (%s) — %s, de %s à %s <small>(%s)</small></li>',
            m6_esc($s['nom_salle']), m6_esc($s['code']), m6_esc($s['date_reservation']),
            m6_esc(substr((string)$s['heure_debut_res'], 0, 5)), m6_esc(substr((string)$s['heure_fin_res'], 0, 5)), $etat
        );
    }
    return $h !== '' ? "<ul>{$h}</ul>" : '<p><small>Aucune salle réservée pour le moment.</small></p>';
}

function m6_periode(array $a): string
{
    $deb = m6_esc($a['date_debut']);
    $fin = m6_esc($a['date_fin']);
    $h = m6_esc(substr((string)$a['heure_debut'], 0, 5)) . ' – ' . m6_esc(substr((string)$a['heure_fin'], 0, 5));
    return $a['date_debut'] === $a['date_fin'] ? "le {$deb}, {$h}" : "du {$deb} au {$fin}, {$h}";
}

/** Demande d'activité imprimable (reprend les informations déjà saisies). */
function m6_html_demande(array $d): string
{
    $a = $d['activite'];
    $corps = '<h1>ENSET — Demande d\'activité parauniversitaire</h1>'
        . '<div class="meta">'
        . '<p><strong>Référence :</strong> ' . m6_esc($a['reference'] ?? ('#' . $a['id_activite'])) . '</p>'
        . '<p><strong>Titre :</strong> ' . m6_esc($a['titre']) . '</p>'
        . '<p><strong>Type :</strong> ' . m6_esc($a['type']) . '</p>'
        . '<p><strong>Date et horaires :</strong> ' . m6_periode($a) . '</p>'
        . '<p><strong>Public cible :</strong> ' . m6_esc($a['public_cible']) . '</p>'
        . '<p><strong>Effectif prévu :</strong> ' . m6_esc((string)($a['nb_participants_prevus'] ?? '—')) . '</p>'
        . '<p><strong>Budget prévu :</strong> ' . m6_esc(number_format((float)$a['budget_prevu'], 2, ',', ' ')) . ' DH</p>'
        . '</div>'
        . '<h2>Clubs organisateurs</h2>' . m6_liste_clubs_html($d['clubs'])
        . '<h2>Salles</h2>' . m6_liste_salles_html($d['salles'])
        . '<h2>Description</h2><p>' . nl2br(m6_esc($a['description'])) . '</p>'
        . '<h2>Objectifs</h2><p>' . nl2br(m6_esc($a['objectifs'])) . '</p>'
        . '<div class="sign">'
        . '<div class="box"><strong>Avis de la marraine / du parrain</strong></div>'
        . '<div class="box"><strong>Décision du Vice-Directeur</strong></div>'
        . '</div>';
    return m6_page_html('Demande — ' . $a['titre'], $corps);
}

/** Autorisation d'activité (émise par l'administration pour une activité acceptée). */
function m6_html_autorisation(array $d): string
{
    $a = $d['activite'];
    $corps = '<h1>ENSET — Autorisation d\'activité parauniversitaire</h1>'
        . '<div class="meta">'
        . '<p><strong>Référence :</strong> ' . m6_esc($a['reference'] ?? ('#' . $a['id_activite'])) . '</p>'
        . '<p><strong>Activité :</strong> ' . m6_esc($a['titre']) . '</p>'
        . '<p><strong>Date et horaires :</strong> ' . m6_periode($a) . '</p>'
        . '<p><strong>Effectif prévu :</strong> ' . m6_esc((string)($a['nb_participants_prevus'] ?? '—')) . '</p>'
        . '</div>'
        . '<h2>Clubs organisateurs</h2>' . m6_liste_clubs_html($d['clubs'])
        . '<h2>Salles</h2>' . m6_liste_salles_html($d['salles'])
        . '<p>L\'activité ci-dessus a été acceptée par la chaîne de validation (parrain, ADE, administration'
        . ($a['logistique_requise'] ?? 0 ? ', secrétariat général' : '') . ') et est autorisée à se tenir.</p>'
        . '<div class="sign"><div class="box"><strong>Cachet et signature de l\'administration</strong></div></div>';
    return m6_page_html('Autorisation — ' . $a['titre'], $corps);
}

/** Affiche imprimable de l'activité. */
function m6_html_affiche(array $d): string
{
    $a = $d['activite'];
    $clubs = implode(' · ', array_map(static fn($c) => m6_esc($c['nom_club']), $d['clubs']));
    $salle = '';
    foreach ($d['salles'] as $s) {
        $salle = m6_esc($s['nom_salle']) . ($s['batiment'] ? ' — ' . m6_esc($s['batiment']) : '');
        break;
    }
    $css = '.affiche { text-align: center; padding: 24px 0; }
            .affiche .club { color: #6b7280; letter-spacing: 2px; text-transform: uppercase; font-size: 15px; }
            .affiche h1 { font-size: 44px; border: 0; margin: 22px 0; color: #0f3d75; }
            .affiche .quand { font-size: 24px; font-weight: bold; margin: 10px 0; }
            .affiche .ou { font-size: 20px; margin: 8px 0; }
            .affiche .desc { font-size: 17px; margin: 26px auto; max-width: 620px; line-height: 1.5; }
            .affiche .pied { margin-top: 40px; font-size: 14px; color: #6b7280; }';
    $corps = '<div class="affiche">'
        . '<div class="club">' . $clubs . '</div>'
        . '<h1>' . m6_esc($a['titre']) . '</h1>'
        . '<div class="quand">' . m6_periode($a) . '</div>'
        . '<div class="ou">' . ($salle !== '' ? $salle : 'Lieu à confirmer') . '</div>'
        . '<div class="desc">' . nl2br(m6_esc($a['description'])) . '</div>'
        . ($a['public_cible'] ? '<div class="ou">Ouvert à : ' . m6_esc($a['public_cible']) . '</div>' : '')
        . '<div class="pied">ENSET Mohammedia — Vie Étudiante</div>'
        . '</div>';
    return m6_page_html('Affiche — ' . $a['titre'], $corps, $css);
}

/** Rapport de bilan imprimable. */
function m6_html_bilan(array $d): ?string
{
    $a = $d['activite'];
    $b = $d['bilan'];
    if (!$b) {
        return null;
    }
    $prix = '';
    foreach ($d['prix'] as $p) {
        $prix .= '<tr><td>' . m6_esc((string)($p['rang'] ?? '')) . '</td><td>' . m6_esc($p['intitule'])
            . '</td><td>' . m6_esc((string)$p['laureat']) . '</td><td>'
            . ($p['montant'] !== null ? m6_esc(number_format((float)$p['montant'], 2, ',', ' ')) . ' DH' : '—') . '</td></tr>';
    }
    $corps = '<h1>Bilan de l\'activité — ' . m6_esc($a['titre']) . '</h1>'
        . '<div class="meta">'
        . '<p><strong>Date :</strong> ' . m6_periode($a) . '</p>'
        . '<p><strong>Participants :</strong> ' . (int)$b['nb_participants_reel'] . ' réels (prévu : ' . m6_esc((string)($a['nb_participants_prevus'] ?? '—')) . ') + ' . (int)$b['nb_invites'] . ' invités</p>'
        . '<p><strong>Budget :</strong> ' . m6_esc(number_format((float)$b['budget_reel'], 2, ',', ' ')) . ' DH réels (prévu : ' . m6_esc(number_format((float)$a['budget_prevu'], 2, ',', ' ')) . ' DH)</p>'
        . '</div>'
        . '<h2>Résumé</h2><p>' . nl2br(m6_esc($b['resume'])) . '</p>'
        . '<h2>Points forts</h2><p>' . nl2br(m6_esc($b['points_forts'])) . '</p>'
        . '<h2>Difficultés</h2><p>' . nl2br(m6_esc($b['difficultes'])) . '</p>'
        . ($prix !== '' ? '<h2>Prix</h2><table><tr><th>Rang</th><th>Intitulé</th><th>Lauréat</th><th>Montant</th></tr>' . $prix . '</table>' : '')
        . '<p><small>Saisi le ' . m6_esc($b['date_saisie']) . '</small></p>';
    return m6_page_html('Bilan — ' . $a['titre'], $corps);
}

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
        return ['ok' => false, 'error' => $e->getMessage()];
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
        return ['ok' => false, 'error' => $e->getMessage()];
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
        return ['ok' => false, 'error' => $e->getMessage()];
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
        return ['ok' => false, 'error' => $e->getMessage()];
    }
    return ['ok' => true, 'document' => ['id_document' => $idDoc, 'type' => $type, 'version' => $version]];
}

/** Supprime une version : le RVE tout document ; le déposant (bureau du club) ses propres dépôts. */
function supprimerDocument(int $idDocument, array|int $acteur): array
{
    try {
        $acteur = resolve_actor_m6($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => $e->getMessage()];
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
