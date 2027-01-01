<?php
declare(strict_types=1);

require_once __DIR__ . '/notifications.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/validation.php';

/**
 * Correspondance code_etape => statut attendu de l'activité avant décision.
 */
const WORKFLOW_EXPECTED_STATUS = [
    'AVIS_PARRAIN'              => 'EN_ATTENTE_PARRAINS',
    'VERIF_ADE'                 => 'EN_ATTENTE_ADE',
    'CONTROLE_RESPONSABLE'      => 'EN_ATTENTE_RESPONSABLE',
    'VALIDATION_ADMINISTRATION' => 'EN_ATTENTE_ADMINISTRATION',
    'VISA_SG'                   => 'EN_ATTENTE_SG',
];

/** Attribue la référence ACT-AAAA-NNN d'une activité (si absente). */
function assurerReference(PDO $pdo, int $idActivite): void
{
    $pdo->prepare("UPDATE Activite SET reference = CONCAT('ACT-', YEAR(CURDATE()), '-', LPAD(id_activite, 3, '0'))
                    WHERE id_activite = :id AND reference IS NULL")->execute([':id' => $idActivite]);
}

function resolve_actor(array|int $acteur): array
{
    if (is_int($acteur)) {
        $loaded = load_actor_by_personne_id($acteur);
        if (!$loaded) {
            throw new RuntimeException('Acteur introuvable ou inactif.');
        }
        return $loaded;
    }
    if (empty($acteur['id_personne'])) {
        throw new RuntimeException('Acteur invalide.');
    }
    return $acteur;
}

function get_etape_by_code(PDO $pdo, string $codeEtape): array
{
    $st = $pdo->prepare('SELECT * FROM Etape WHERE code_etape = :c');
    $st->execute([':c' => $codeEtape]);
    $row = $st->fetch();
    if (!$row) {
        throw new RuntimeException("Étape introuvable : {$codeEtape}");
    }
    return $row;
}

/**
 * Vérifie que toutes les phases du circuit applicable ont été validées avant l'acceptation finale :
 *  - activité de club : CREATION, AVIS_PARRAIN (tous les clubs), VERIF_ADE, VALIDATION_ADMINISTRATION, CONTROLE_RESPONSABLE ;
 *  - activité ADE : CREATION, VALIDATION_ADMINISTRATION, CONTROLE_RESPONSABLE (ni parrain ni vérification ADE) ;
 *  - dans les deux cas, VISA_SG si la logistique est requise.
 */
function verifierPhasesPrecedentesValides(PDO $pdo, int $idActivite): void
{
    $stA = $pdo->prepare('SELECT organisateur_type, logistique_requise FROM Activite WHERE id_activite = :a');
    $stA->execute([':a' => $idActivite]);
    $act = $stA->fetch();
    if (!$act) {
        throw new RuntimeException('Activité introuvable.');
    }
    $estAde = $act['organisateur_type'] === 'ADE';

    $required = $estAde ? ['CREATION', 'VALIDATION_ADMINISTRATION', 'CONTROLE_RESPONSABLE'] : ['CREATION', 'VERIF_ADE', 'VALIDATION_ADMINISTRATION', 'CONTROLE_RESPONSABLE'];
    if ((int)$act['logistique_requise'] === 1) {
        $required[] = 'VISA_SG';
    }
    $stStep = $pdo->prepare(
        "SELECT 1
           FROM Validation v
           JOIN Etape e ON e.id_etape = v.id_etape
          WHERE v.id_activite = :a
            AND e.code_etape = :c
            AND v.decision = 'ACCEPTE'
          LIMIT 1"
    );
    foreach ($required as $stepCode) {
        // L'étape en cours de décision est enregistrée juste après : on ne la contrôle pas ici.
        if ($stepCode === 'CONTROLE_RESPONSABLE' || $stepCode === 'VISA_SG') {
            $stCur = $pdo->prepare('SELECT e.code_etape FROM Activite a JOIN Etape e ON e.id_etape = a.id_etape_courante WHERE a.id_activite = :a');
            $stCur->execute([':a' => $idActivite]);
            if ($stCur->fetchColumn() === $stepCode) {
                continue;
            }
        }
        $stStep->execute([':a' => $idActivite, ':c' => $stepCode]);
        if (!$stStep->fetch()) {
            throw new RuntimeException(
                "Toutes les phases précédentes doivent être validées avant l'acceptation finale (phase manquante : {$stepCode})."
            );
        }
    }

    if (!$estAde) {
        $e = etatParrains($pdo, $idActivite);
        if ($e['total'] === 0 || $e['attente'] > 0 || $e['ok'] < $e['total']) {
            throw new RuntimeException(
                'Toutes les phases précédentes doivent être validées : avis des parrains incomplet.'
            );
        }
    }

    $stDoc = $pdo->prepare(
        "SELECT 1 FROM Document WHERE id_activite = :a AND type = 'FICHE_ACTIVITE' LIMIT 1"
    );
    $stDoc->execute([':a' => $idActivite]);
    if (!$stDoc->fetch()) {
        throw new RuntimeException(
            'Toutes les phases précédentes doivent être validées : fiche d\'activité manquante.'
        );
    }
}

/**
 * Situation de la collaboration et des avis parrains : clubs ayant accepté de participer (total),
 * invitations sans réponse (attente) et clubs dont le parrain a déjà accepté (ok).
 */
function etatParrains(PDO $pdo, int $idActivite): array
{
    $st = $pdo->prepare("SELECT COALESCE(SUM(reponse = 'ACCEPTEE'), 0) AS total, COALESCE(SUM(reponse = 'EN_ATTENTE'), 0) AS attente FROM Organiser WHERE id_activite = ?");
    $st->execute([$idActivite]);
    $r = $st->fetch();
    $st = $pdo->prepare(
        "SELECT COUNT(DISTINCT v.id_club) FROM Validation v
           JOIN Etape e ON e.id_etape = v.id_etape AND e.code_etape = 'AVIS_PARRAIN'
           JOIN Organiser o ON o.id_activite = v.id_activite AND o.id_club = v.id_club AND o.reponse = 'ACCEPTEE'
          WHERE v.id_activite = ? AND v.decision = 'ACCEPTE'"
    );
    $st->execute([$idActivite]);
    return ['total' => (int)$r['total'], 'attente' => (int)$r['attente'], 'ok' => (int)$st->fetchColumn()];
}

/** Budget ADE couvrant la date de l'activité (null si aucun). */
function budgetPourDate(PDO $pdo, string $date): ?array
{
    $st = $pdo->prepare('SELECT * FROM Budget_ADE WHERE date_debut <= :d1 AND date_fin >= :d2 LIMIT 1');
    $st->execute([':d1' => $date, ':d2' => $date]);
    return $st->fetch() ?: null;
}

/** Montant déjà engagé (subventions accordées aux activités encore dans le circuit ou acceptées) sur une période. */
function subventionsEngagees(PDO $pdo, string $du, string $au, int $sauf = 0): float
{
    $st = $pdo->prepare(
        "SELECT COALESCE(SUM(subvention_accordee), 0) FROM Activite
          WHERE date_debut BETWEEN :du AND :au AND id_activite <> :x
            AND statut IN ('EN_ATTENTE_RESPONSABLE', 'EN_ATTENTE_ADMINISTRATION', 'EN_ATTENTE_SG', 'ACCEPTEE', 'CLOTUREE')"
    );
    $st->execute([':du' => $du, ':au' => $au, ':x' => $sauf]);
    return (float)$st->fetchColumn();
}

function verifierEnveloppeSubvention(PDO $pdo, array $activite, float $subvention): void
{
    if ($subvention <= 0) return;
    $b = budgetPourDate($pdo, (string)$activite['date_debut']);
    if (!$b) return;
    $reste = (float)$b['montant'] - subventionsEngagees($pdo, $b['date_debut'], $b['date_fin'], (int)$activite['id_activite']);
    if ($subvention > $reste + 0.001) {
        throw new RuntimeException(sprintf('La subvention dépasse l\'enveloppe disponible (%s MAD restants).', number_format($reste, 2, ',', ' ')));
    }
}

/**
 * Confirme les réservations de salle encore en attente d'une activité acceptée.
 * Échoue (et annule donc la décision) si une salle est indisponible ou déjà prise par une autre
 * activité approuvée : l'Administration doit alors affecter une autre salle (decider_reservation.php).
 */
function confirmerReservationsActivite(PDO $pdo, int $idActivite): void
{
    $stRes = $pdo->prepare(
        "SELECT r.*, s.nom_salle, s.disponible
           FROM Reserver r
           JOIN Salle s ON s.id_salle = r.id_salle
          WHERE r.id_activite = :a AND r.statut_reservation = 'EN_ATTENTE'
          ORDER BY r.id_salle
          FOR UPDATE"
    );
    $stRes->execute([':a' => $idActivite]);
    $stConflit = $pdo->prepare(
        "SELECT a2.titre
           FROM Reserver r2
           JOIN Activite a2 ON a2.id_activite = r2.id_activite
          WHERE r2.id_salle = :salle
            AND r2.date_reservation = :d
            AND r2.statut_reservation = 'CONFIRMEE'
            AND r2.id_activite <> :a
            AND r2.heure_debut_res < :hfin
            AND r2.heure_fin_res > :hdeb
          LIMIT 1
          FOR UPDATE"
    );
    $stBloc = $pdo->prepare('SELECT motif FROM Creneau_bloque WHERE id_salle = ? AND date_blocage = ? AND heure_debut < ? AND heure_fin > ? LIMIT 1');
    foreach ($stRes->fetchAll() as $res) {
        if (!(int)$res['disponible']) {
            throw new RuntimeException("La salle {$res['nom_salle']} est indisponible : affectez une autre salle avant de valider.");
        }
        $stConflit->execute([
            ':salle' => (int)$res['id_salle'],
            ':d'     => $res['date_reservation'],
            ':a'     => $idActivite,
            ':hfin'  => $res['heure_fin_res'],
            ':hdeb'  => $res['heure_debut_res'],
        ]);
        if ($c = $stConflit->fetch()) {
            throw new RuntimeException(
                "Conflit de réservation sur la salle {$res['nom_salle']} le {$res['date_reservation']} (déjà réservée pour « {$c['titre']} ») : affectez une autre salle avant de valider."
            );
        }
        $stBloc->execute([(int)$res['id_salle'], $res['date_reservation'], $res['heure_fin_res'], $res['heure_debut_res']]);
        if ($m = $stBloc->fetchColumn()) {
            throw new RuntimeException(
                "La salle {$res['nom_salle']} est bloquée le {$res['date_reservation']} ($m) : affectez une autre salle avant de valider."
            );
        }
    }
    $pdo->prepare("UPDATE Reserver SET statut_reservation = 'CONFIRMEE' WHERE id_activite = :a AND statut_reservation = 'EN_ATTENTE'")
        ->execute([':a' => $idActivite]);
}

/**
 * Génère le fichier HTML de la fiche d'activité (stocké hors dossier public)
 * et insère l'enregistrement dans Document.
 */
function genererDocumentFicheActivite(PDO $pdo, array $activite, int $idPersonnelAuteur): array
{
    $idActivite = (int)$activite['id_activite'];

    $stVer = $pdo->prepare('SELECT COALESCE(MAX(version), 0) AS max_v FROM Document WHERE id_activite = :id');
    $stVer->execute([':id' => $idActivite]);
    $version = (int)$stVer->fetch()['max_v'] + 1;

    $stClubs = $pdo->prepare(
        'SELECT c.nom_club, c.sigle, o.est_initiateur
           FROM Organiser o
           JOIN Club c ON c.id_club = o.id_club
          WHERE o.id_activite = :id
          ORDER BY o.est_initiateur DESC, c.nom_club ASC'
    );
    $stClubs->execute([':id' => $idActivite]);
    $clubs = $stClubs->fetchAll();

    $stSalles = $pdo->prepare(
        'SELECT s.code, s.nom_salle, r.date_reservation, r.heure_debut_res, r.heure_fin_res
           FROM Reserver r
           JOIN Salle s ON s.id_salle = r.id_salle
          WHERE r.id_activite = :id
          ORDER BY r.date_reservation, r.heure_debut_res'
    );
    $stSalles->execute([':id' => $idActivite]);
    $salles = $stSalles->fetchAll();

    $storageDir = config()['storage_dir'] ?? (__DIR__ . '/../../storage/documents');
    if (!is_dir($storageDir) && !mkdir($storageDir, 0775, true) && !is_dir($storageDir)) {
        throw new RuntimeException('Impossible de créer le répertoire de stockage des documents.');
    }

    $filename = sprintf('fiche_activite_%d_v%d.html', $idActivite, $version);
    $filepath = rtrim($storageDir, '/') . '/' . $filename;

    $esc = static fn(?string $s): string => htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
    $clubsHtml = '';
    if (empty($clubs)) {
        $clubsHtml = '<li>Association des étudiants (ADE)</li>';
    }
    foreach ($clubs as $cl) {
        $tag = (int)$cl['est_initiateur'] ? ' (Initiateur)' : '';
        $clubsHtml .= '<li>' . $esc($cl['nom_club']) . ' [' . $esc($cl['sigle']) . ']' . $tag . '</li>';
    }
    $sallesHtml = '';
    foreach ($salles as $sa) {
        $sallesHtml .= sprintf(
            '<li>%s (%s) - %s de %s à %s</li>',
            $esc($sa['nom_salle']),
            $esc($sa['code']),
            $esc($sa['date_reservation']),
            $esc($sa['heure_debut_res']),
            $esc($sa['heure_fin_res'])
        );
    }

    $html = <<<HTML
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<title>Fiche d'activité #{$idActivite} (v{$version})</title>
<style>
  body { font-family: Arial, sans-serif; margin: 32px; color: #1f2937; }
  h1 { color: #0f3d75; border-bottom: 2px solid #0f3d75; padding-bottom: 8px; }
  .meta { background: #f3f4f6; padding: 14px; border-radius: 6px; margin-bottom: 18px; }
  .sign { margin-top: 40px; display: flex; justify-content: space-between; }
  .box { border: 1px dashed #6b7280; padding: 18px; width: 45%; min-height: 80px; }
  .print-bar { margin-bottom: 20px; text-align: right; }
  .print-btn { padding: 8px 16px; background: #0f3d75; color: #fff; border: none; border-radius: 4px; cursor: pointer; font-weight: bold; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <div class="print-bar no-print">
    <button type="button" class="print-btn" onclick="window.print()">Imprimer &amp; Cacheter (ADE)</button>
  </div>
  <h1>ENSET - Fiche d'Activité Parauniversitaire #{$idActivite} (v{$version})</h1>
  <div class="meta">
    <p><strong>Titre :</strong> {$esc($activite['titre'])}</p>
    <p><strong>Type :</strong> {$esc($activite['type'])}</p>
    <p><strong>Dates :</strong> du {$esc($activite['date_debut'])} au {$esc($activite['date_fin'])} ({$esc($activite['heure_debut'])} - {$esc($activite['heure_fin'])})</p>
    <p><strong>Budget prévu :</strong> {$esc((string)$activite['budget_prevu'])} MAD</p>
    <p><strong>Public cible :</strong> {$esc($activite['public_cible'])}</p>
  </div>
  <h2>Organisateur(s)</h2>
  <ul>{$clubsHtml}</ul>
  <h2>Salles demandées</h2>
  <ul>{$sallesHtml}</ul>
  <h2>Description &amp; Objectifs</h2>
  <p>{$esc($activite['description'])}</p>
  <p>{$esc($activite['objectifs'])}</p>
  <div class="sign">
    <div class="box"><strong>Cachet &amp; Visa ADE</strong><br><small>Émis le {$esc(date('Y-m-d H:i:s'))}</small></div>
    <div class="box"><strong>Visa Vice-Direction</strong><br><small>Validation de l'activité</small></div>
  </div>
</body>
</html>
HTML;

    if (file_put_contents($filepath, $html) === false) {
        throw new RuntimeException('Échec de génération du document fiche activité.');
    }

    $stDoc = $pdo->prepare(
        "INSERT INTO Document
            (type, fichier, date_generation, version, recu_papier, id_activite, id_personnel_emetteur)
         VALUES
            ('FICHE_ACTIVITE', :fichier, NOW(), :version, 0, :id_activite, :id_emetteur)"
    );
    $stDoc->execute([
        ':fichier'     => $filename,
        ':version'     => $version,
        ':id_activite' => $idActivite,
        ':id_emetteur' => $idPersonnelAuteur,
    ]);

    return [
        'id_document' => (int)$pdo->lastInsertId(),
        'fichier'     => $filename,
        'version'     => $version,
    ];
}

/**
 * Étape 1 : Création d'une activité par un président ou vice-président actif d'un club organisateur.
 */
/** Lieu hors salle (texte libre, 120 caractères). */
/**
 * Remplace les besoins (matériel / logistique) d'une activité par la liste [{id_materiel, quantite}].
 * Le catalogue (table Materiel) est la seule source : pas de saisie libre. Renvoie true si au moins une ressource logistique est demandée.
 */
function enregistrerBesoins(PDO $pdo, int $idActivite, array $ressources): bool
{
    $pdo->prepare('DELETE FROM Besoin_activite WHERE id_activite = ?')->execute([$idActivite]);
    $stM = $pdo->prepare('SELECT categorie FROM Materiel WHERE id_materiel = ? AND actif = 1');
    $ins = $pdo->prepare('INSERT INTO Besoin_activite (id_activite, id_materiel, quantite) VALUES (?, ?, ?)');
    $vus = [];
    $logi = false;
    foreach ($ressources as $r) {
        $id = (int)($r['id_materiel'] ?? 0);
        $q = (int)($r['quantite'] ?? 1);
        if ($id <= 0 || isset($vus[$id])) {
            continue;
        }
        if ($q < 1 || $q > 9999) {
            throw new RuntimeException('Quantité invalide (1 à 9999).');
        }
        $stM->execute([$id]);
        $cat = $stM->fetchColumn();
        if ($cat === false) {
            throw new RuntimeException('Ressource inconnue ou retirée du catalogue.');
        }
        $vus[$id] = true;
        $ins->execute([$idActivite, $id, $q]);
        if ($cat === 'LOGISTIQUE') {
            $logi = true;
        }
    }
    return $logi;
}

/** « 2 × Vidéoprojecteur, 1 × Micro » - pour une catégorie, éventuellement limité aux besoins approuvés par l'ADE. */
function texteBesoins(PDO $pdo, int $idActivite, string $categorie, bool $approuvesSeulement = false): string
{
    $st = $pdo->prepare(
        'SELECT m.designation, IF(b.approuve = 1, COALESCE(b.quantite_approuvee, b.quantite), b.quantite) AS q
           FROM Besoin_activite b JOIN Materiel m ON m.id_materiel = b.id_materiel
          WHERE b.id_activite = ? AND m.categorie = ?' . ($approuvesSeulement ? ' AND b.approuve = 1' : '') . ' ORDER BY m.designation'
    );
    $st->execute([$idActivite, $categorie]);
    return implode(', ', array_map(static fn($r) => $r['q'] . ' × ' . $r['designation'], $st->fetchAll()));
}

/** Après enregistrement des besoins : active la logistique si nécessaire et en résume le détail. */
function synchroniserLogistique(PDO $pdo, int $idActivite, bool $logiRessources, ?string $texteLibre): void
{
    $items = texteBesoins($pdo, $idActivite, 'LOGISTIQUE');
    $libre = trim((string)$texteLibre);
    // Le Secrétariat général n'intervient que pour la logistique (transport, accueil…), pas pour le matériel.
    $requise = $logiRessources || $libre !== '';
    $detail = trim($libre . ($libre !== '' && $items !== '' ? ' - ' : '') . $items);
    $pdo->prepare('UPDATE Activite SET logistique_requise = ?, logistique_detail = ? WHERE id_activite = ?')
        ->execute([$requise ? 1 : 0, $requise && $detail !== '' ? mb_substr($detail, 0, 1000) : null, $idActivite]);
}

function lieu_autre(array $data): ?string
{
    $l = trim((string)($data['lieu_autre'] ?? ''));
    return $l === '' ? null : mb_substr($l, 0, 120);
}

/** Identifiants des clubs dont l'étudiant est président ou vice-président actif. */
function clubsDirigesIds(PDO $pdo, int $idEtudiant): array
{
    $st = $pdo->prepare(
        "SELECT DISTINCT id_club FROM Diriger_club
          WHERE id_etudiant = ? AND (date_fin_poste IS NULL OR date_fin_poste >= CURDATE())
            AND poste IN ('Président', 'Vice-président')"
    );
    $st->execute([$idEtudiant]);
    return array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
}

/** Liste d'identifiants de clubs : entiers positifs, sans doublon, clubs existants et actifs. */
function normaliserClubs(PDO $pdo, mixed $clubs): array
{
    if (!is_array($clubs) || count($clubs) > 6) {
        return ['ok' => false, 'error' => 'Sélectionnez entre 1 et 6 clubs organisateurs.'];
    }
    $ids = [];
    foreach ($clubs as $c) {
        if (!is_scalar($c) || !ctype_digit((string)$c) || (int)$c <= 0) {
            return ['ok' => false, 'error' => 'Club organisateur invalide.'];
        }
        $ids[(int)$c] = true;
    }
    $ids = array_keys($ids);
    if (!$ids) {
        return ['ok' => false, 'error' => 'Sélectionnez au moins un club organisateur.'];
    }
    $st = $pdo->prepare('SELECT nom_club, statut FROM Club WHERE id_club = ?');
    foreach ($ids as $id) {
        $st->execute([$id]);
        $c = $st->fetch();
        if (!$c) {
            return ['ok' => false, 'error' => 'Un des clubs sélectionnés n\'existe pas.'];
        }
        if ($c['statut'] !== 'ACTIF') {
            return ['ok' => false, 'error' => "Le club {$c['nom_club']} n'est pas actif : il ne peut pas organiser d'activité."];
        }
    }
    return ['ok' => true, 'ids' => $ids];
}

/**
 * Enregistre les clubs organisateurs : l'initiateur et les clubs que l'acteur dirige sont acceptés d'office ;
 * les autres reçoivent une invitation (EN_ATTENTE) qu'ils doivent accepter avant d'entrer dans le circuit.
 */
function enregistrerOrganisateurs(PDO $pdo, int $idActivite, array $clubsIds, int $idInitiateur, array $diriges, int $idPersonne): void
{
    $st = $pdo->prepare(
        'INSERT INTO Organiser (id_club, id_activite, est_initiateur, reponse, date_reponse, id_personne_reponse)
         VALUES (:c, :a, :i, :r, IF(:r2 = \'ACCEPTEE\', NOW(), NULL), IF(:r3 = \'ACCEPTEE\', :p, NULL))'
    );
    foreach ($clubsIds as $cid) {
        $accepte = $cid === $idInitiateur || in_array($cid, $diriges, true);
        $r = $accepte ? 'ACCEPTEE' : 'EN_ATTENTE';
        $st->execute([':c' => $cid, ':a' => $idActivite, ':i' => $cid === $idInitiateur ? 1 : 0, ':r' => $r, ':r2' => $r, ':r3' => $r, ':p' => $idPersonne]);
    }
}

function creerActivite(array $data, array|int $acteur, bool $brouillon = false): array
{
    $acteur = resolve_actor($acteur);
    if (($acteur['role_workflow'] ?? null) === 'ADE') {
        return creerActiviteADE($data, $acteur, $brouillon);
    }
    if (empty($acteur['id_etudiant'])) {
        return ['ok' => false, 'error' => 'Seul un étudiant président ou vice-président (ou l\'ADE) peut créer une activité.'];
    }

    $pdo = db();
    $cl = normaliserClubs($pdo, $data['clubs'] ?? []);
    if (!$cl['ok']) {
        return $cl;
    }
    $clubsIds = $cl['ids'];
    $initRaw = $data['id_club_initiateur'] ?? $clubsIds[0];
    $idInitiateur = is_scalar($initRaw) && ctype_digit((string)$initRaw) ? (int)$initRaw : 0;
    if ($idInitiateur <= 0 || !in_array($idInitiateur, $clubsIds, true)) {
        return ['ok' => false, 'error' => 'Sélectionnez un club initiateur parmi les clubs organisateurs.'];
    }
    // Seul un président / vice-président du club initiateur peut lancer l'activité ; les autres clubs sont invités à collaborer.
    $diriges = clubsDirigesIds($pdo, (int)$acteur['id_etudiant']);
    if (!in_array($idInitiateur, $diriges, true)) {
        return ['ok' => false, 'error' => 'Vous devez être président ou vice-président du club initiateur pour lancer cette activité.'];
    }

    $vr = val_activite($data, $brouillon);
    if (!$vr['ok']) {
        return $vr;
    }
    $v = $vr['v'];
    if ($err = val_salles($pdo, $data['salles'] ?? [], $v['date_debut'], $v['heure_debut'], $v['heure_fin'], $v['nb_participants_prevus'])) {
        return ['ok' => false, 'error' => $err, 'errors' => ['roomWishId' => $err]];
    }

    $pdo->beginTransaction();
    try {
        $etapeCreation = get_etape_by_code($pdo, 'CREATION');
        $etapeParrain = get_etape_by_code($pdo, 'AVIS_PARRAIN');

        $stIns = $pdo->prepare(
            "INSERT INTO Activite
                (titre, type, description, objectifs, public_cible, date_debut, date_fin,
                 heure_debut, heure_fin, nb_participants_prevus, budget_prevu, intervenants, lieu_autre,
                 logistique_requise, logistique_detail,
                 statut, date_creation, date_soumission, id_etudiant_createur, id_etape_courante)
             VALUES
                (:titre, :type, :description, :objectifs, :public_cible, :date_debut, :date_fin,
                 :heure_debut, :heure_fin, :nb_part, :budget, :intervenants, :lieu_autre,
                 :logi, :logi_detail,
                 :statut, CURDATE(), :date_soumission, :id_etudiant, :id_etape)"
        );
        $stIns->execute([
            ':titre'       => $v['titre'],
            ':type'        => $v['type'],
            ':description' => $v['description'],
            ':objectifs'   => $v['objectifs'],
            ':public_cible'=> $v['public_cible'],
            ':date_debut'  => $v['date_debut'],
            ':date_fin'    => $v['date_fin'],
            ':heure_debut' => $v['heure_debut'],
            ':heure_fin'   => $v['heure_fin'],
            ':nb_part'     => $v['nb_participants_prevus'],
            ':budget'      => $v['budget_prevu'],
            ':intervenants'=> $v['intervenants'],
            ':lieu_autre'  => $v['lieu_autre'],
            ':logi'        => $v['logistique_requise'],
            ':logi_detail' => $v['logistique_requise'] ? $v['logistique_detail'] : null,
            ':id_etudiant' => $acteur['id_etudiant'],
            ':statut' => $brouillon ? 'BROUILLON' : 'EN_ATTENTE_PARRAINS',
            ':date_soumission' => $brouillon ? null : date('Y-m-d'),
            ':id_etape'    => $brouillon ? (int)$etapeCreation['id_etape'] : (int)$etapeParrain['id_etape'],
        ]);
        $idActivite = (int)$pdo->lastInsertId();
        assurerReference($pdo, $idActivite);

        enregistrerOrganisateurs($pdo, $idActivite, $clubsIds, $idInitiateur, $diriges, (int)$acteur['id_personne']);

        if (isset($data['ressources']) && is_array($data['ressources'])) {
            synchroniserLogistique($pdo, $idActivite, enregistrerBesoins($pdo, $idActivite, $data['ressources']), $v['logistique_detail']);
        }

        // Réservations de salles demandées (statut EN_ATTENTE)
        $sallesIds = array_values(array_unique(array_map('intval', $data['salles'] ?? [])));
        if (!empty($sallesIds)) {
            $stRes = $pdo->prepare(
                "INSERT INTO Reserver
                    (id_activite, id_salle, date_reservation, heure_debut_res, heure_fin_res, statut_reservation)
                 VALUES
                    (:a, :s, :d, :hd, :hf, 'EN_ATTENTE')"
            );
            foreach ($sallesIds as $sid) {
                $stRes->execute([
                    ':a'  => $idActivite,
                    ':s'  => $sid,
                    ':d'  => $v['date_debut'],
                    ':hd' => $v['heure_debut'],
                    ':hf' => $v['heure_fin'],
                ]);
            }
        }

        // Trace de création dans Validation (étape CREATION)
        $stVal = $pdo->prepare(
            "INSERT INTO Validation
                (decision, motif_refus, date_decision, ancien_statut, nouveau_statut,
                 id_activite, id_etape, id_personne, id_club)
             VALUES
                 ('ACCEPTE', NULL, NOW(), NULL, :nouveau_statut,
                 :a, :e, :p, :c)"
        );
        $stVal->execute([
            ':a' => $idActivite,
            ':e' => (int)$etapeCreation['id_etape'],
            ':p' => $acteur['id_personne'],
            ':c' => $idInitiateur,
            ':nouveau_statut' => $brouillon ? 'BROUILLON' : 'EN_ATTENTE_PARRAINS',
        ]);

        if (!$brouillon) {
            notifier_transition($pdo, $idActivite, 'EN_ATTENTE_PARRAINS');
            notifier_invitations($pdo, $idActivite);
        }
        $pdo->commit();
        return ['ok' => true, 'id_activite' => $idActivite, 'statut' => $brouillon ? 'BROUILLON' : 'EN_ATTENTE_PARRAINS'];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
}

/**
 * Événement organisé directement par l'ADE : aucun club, aucun parrain, pas de vérification ADE.
 * Il part directement à la Responsable de la Vie Estudiantine, puis à la Vice-Direction, puis au SG si la logistique est requise.
 */
function creerActiviteADE(array $data, array $acteur, bool $brouillon = false): array
{
    if ($brouillon) {
        return ['ok' => false, 'error' => 'Les événements ADE sont soumis directement (pas de brouillon).'];
    }
    $vr = val_activite($data, false);
    if (!$vr['ok']) {
        return $vr;
    }
    $v = $vr['v'];
    $titre = $v['titre']; $type = $v['type']; $dateDebut = $v['date_debut']; $dateFin = $v['date_fin'];
    $heureDebut = $v['heure_debut']; $heureFin = $v['heure_fin'];
    if ($err = val_salles(db(), $data['salles'] ?? [], $dateDebut, $heureDebut, $heureFin, $v['nb_participants_prevus'])) {
        return ['ok' => false, 'error' => $err, 'errors' => ['roomWishId' => $err]];
    }

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $etapeCreation = get_etape_by_code($pdo, 'CREATION');
        $etapeAdm = get_etape_by_code($pdo, 'VALIDATION_ADMINISTRATION');
        $logi = $v['logistique_requise'];

        $pdo->prepare(
            "INSERT INTO Activite
                (titre, type, description, objectifs, public_cible, date_debut, date_fin,
                 heure_debut, heure_fin, nb_participants_prevus, budget_prevu, intervenants, lieu_autre,
                 logistique_requise, logistique_detail, statut, date_creation, date_soumission,
                 organisateur_type, id_etudiant_createur, id_personnel_createur, id_etape_courante)
             VALUES
                (:titre, :type, :description, :objectifs, :public_cible, :dd, :df,
                 :hd, :hf, :np, :budget, :intervenants, :lieu_autre,
                 :logi, :logi_detail, 'EN_ATTENTE_ADMINISTRATION', CURDATE(), CURDATE(),
                 'ADE', NULL, :idp, :etape)"
        )->execute([
            ':titre' => $titre, ':type' => $type,
            ':description' => $v['description'], ':objectifs' => $v['objectifs'],
            ':public_cible' => $v['public_cible'],
            ':dd' => $dateDebut, ':df' => $dateFin, ':hd' => $heureDebut, ':hf' => $heureFin,
            ':np' => $v['nb_participants_prevus'],
            ':budget' => $v['budget_prevu'],
            ':intervenants' => $v['intervenants'], ':lieu_autre' => $v['lieu_autre'],
            ':logi' => $logi, ':logi_detail' => $v['logistique_requise'] ? $v['logistique_detail'] : null,
            ':idp' => (int)$acteur['id_personnel'], ':etape' => (int)$etapeAdm['id_etape'],
        ]);
        $idActivite = (int)$pdo->lastInsertId();
        assurerReference($pdo, $idActivite);

        if (isset($data['ressources']) && is_array($data['ressources'])) {
            synchroniserLogistique($pdo, $idActivite, enregistrerBesoins($pdo, $idActivite, $data['ressources']), $v['logistique_detail']);
        }

        $sallesIds = array_values(array_unique(array_map('intval', $data['salles'] ?? [])));
        if ($sallesIds) {
            $stRes = $pdo->prepare(
                "INSERT INTO Reserver (id_activite, id_salle, date_reservation, heure_debut_res, heure_fin_res, statut_reservation)
                 VALUES (:a, :s, :d, :hd, :hf, 'EN_ATTENTE')"
            );
            foreach ($sallesIds as $sid) {
                $stRes->execute([':a' => $idActivite, ':s' => $sid, ':d' => $dateDebut, ':hd' => $heureDebut, ':hf' => $heureFin]);
            }
        }

        $pdo->prepare(
            "INSERT INTO Validation (decision, motif_refus, date_decision, ancien_statut, nouveau_statut,
                                     id_activite, id_etape, id_personne, id_club)
             VALUES ('ACCEPTE', NULL, NOW(), NULL, 'EN_ATTENTE_ADMINISTRATION', :a, :e, :p, NULL)"
        )->execute([':a' => $idActivite, ':e' => (int)$etapeCreation['id_etape'], ':p' => (int)$acteur['id_personne']]);

        $stAct = $pdo->prepare('SELECT * FROM Activite WHERE id_activite = :id');
        $stAct->execute([':id' => $idActivite]);
        $doc = genererDocumentFicheActivite($pdo, $stAct->fetch(), (int)$acteur['id_personnel']);
        notifier_transition($pdo, $idActivite, 'EN_ATTENTE_ADMINISTRATION');

        $pdo->commit();
        return ['ok' => true, 'id_activite' => $idActivite, 'statut' => 'EN_ATTENTE_ADMINISTRATION', 'document' => $doc];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
}

/** Update a creator's draft only; submitted files are owned by the approval workflow. */
function modifierBrouillonActivite(int $idActivite, array $data, array|int $acteur): array
{
    $acteur = resolve_actor($acteur);
    if (empty($acteur['id_etudiant'])) return ['ok' => false, 'error' => 'Compte étudiant requis.'];
    $pdo = db();
    $st = $pdo->prepare("SELECT a.id_activite, a.id_etudiant_createur, a.statut, o.id_club
        FROM Activite a JOIN Organiser o ON o.id_activite = a.id_activite AND o.est_initiateur = 1
        JOIN Diriger_club dc ON dc.id_club = o.id_club AND dc.id_etudiant = :ide
          AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())
          AND dc.poste IN ('Président', 'Vice-président')
        WHERE a.id_activite = :id AND a.id_etudiant_createur = :ide2 AND a.statut = 'BROUILLON'");
    $st->execute([':ide' => $acteur['id_etudiant'], ':ide2' => $acteur['id_etudiant'], ':id' => $idActivite]);
    $row = $st->fetch();
    if (!$row) return ['ok' => false, 'error' => 'Brouillon introuvable ou non modifiable.'];

    $vr = val_activite($data, true);
    if (!$vr['ok']) return $vr;
    $v = $vr['v'];
    $debut = $v['date_debut']; $hd = $v['heure_debut']; $hf = $v['heure_fin'];
    if (array_key_exists('salles', $data) && ($err = val_salles($pdo, $data['salles'], $debut, $hd, $hf, $v['nb_participants_prevus']))) {
        return ['ok' => false, 'error' => $err, 'errors' => ['roomWishId' => $err]];
    }
    $clubsNorm = null;
    if (!empty($data['clubs'])) {
        $clubsNorm = normaliserClubs($pdo, $data['clubs']);
        if (!$clubsNorm['ok']) return $clubsNorm;
    }
    try {
    $upd = $pdo->prepare('UPDATE Activite SET titre=:t, type=:ty, description=:d, objectifs=:o, public_cible=:pc,
        date_debut=:dd, date_fin=:df, heure_debut=:hd, heure_fin=:hf, nb_participants_prevus=:np,
        budget_prevu=:b, intervenants=:i, lieu_autre=:la, logistique_requise=:lr, logistique_detail=:ld WHERE id_activite=:id AND statut=\'BROUILLON\'');
    $upd->execute([':t'=>$v['titre'], ':ty'=>$v['type'], ':d'=>$v['description'], ':o'=>$v['objectifs'],
        ':pc'=>$v['public_cible'], ':dd'=>$debut, ':df'=>$v['date_fin'], ':hd'=>$hd, ':hf'=>$hf,
        ':np'=>$v['nb_participants_prevus'],
        ':b'=>$v['budget_prevu'], ':i'=>$v['intervenants'], ':la'=>$v['lieu_autre'],
        ':lr'=>$v['logistique_requise'],
        ':ld'=>$v['logistique_requise'] ? $v['logistique_detail'] : null, ':id'=>$idActivite]);

    if (array_key_exists('ressources', $data) && is_array($data['ressources'])) {
        synchroniserLogistique($pdo, $idActivite, enregistrerBesoins($pdo, $idActivite, $data['ressources']), $v['logistique_detail']);
    }

    // Salles souhaitées : on remplace les demandes du brouillon
    if (array_key_exists('salles', $data)) {
        $pdo->prepare('DELETE FROM Reserver WHERE id_activite = :id')->execute([':id'=>$idActivite]);
        $ins = $pdo->prepare("INSERT INTO Reserver (id_activite, id_salle, date_reservation, heure_debut_res, heure_fin_res, statut_reservation)
                              VALUES (:a, :s, :d, :hd, :hf, 'EN_ATTENTE')");
        foreach (array_values(array_unique(array_map('intval', $data['salles'] ?? []))) as $sid) {
            $ins->execute([':a'=>$idActivite, ':s'=>$sid, ':d'=>$debut, ':hd'=>$hd, ':hf'=>$hf]);
        }
    }
    // Clubs co-organisateurs (l'initiateur reste inchangé) : invitations envoyées à la soumission
    if ($clubsNorm !== null) {
        $initiateur = (int)$row['id_club'];
        $diriges = clubsDirigesIds($pdo, (int)$acteur['id_etudiant']);
        $pdo->prepare('DELETE FROM Organiser WHERE id_activite = :id AND est_initiateur = 0')->execute([':id'=>$idActivite]);
        $autres = array_values(array_filter($clubsNorm['ids'], fn($c) => $c !== $initiateur));
        enregistrerOrganisateurs($pdo, $idActivite, $autres, $initiateur, $diriges, (int)$acteur['id_personne']);
    }
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
    return ['ok' => true, 'id_activite' => $idActivite, 'statut' => 'BROUILLON'];
}

/** Supprime un brouillon (statut BROUILLON uniquement, par son créateur). */
function supprimerBrouillonActivite(int $idActivite, array|int $acteur): array
{
    $acteur = resolve_actor($acteur);
    if (empty($acteur['id_etudiant'])) return ['ok' => false, 'error' => 'Compte étudiant requis.'];
    $st = db()->prepare("DELETE FROM Activite WHERE id_activite = :id AND statut = 'BROUILLON' AND id_etudiant_createur = :ide");
    $st->execute([':id' => $idActivite, ':ide' => $acteur['id_etudiant']]);
    return $st->rowCount() ? ['ok' => true] : ['ok' => false, 'error' => 'Brouillon introuvable ou non supprimable.'];
}

/** Submit a saved draft atomically and make it visible in the sponsor's inbox. */
function soumettreBrouillonActivite(int $idActivite, array|int $acteur): array
{
    $acteur = resolve_actor($acteur);
    if (empty($acteur['id_etudiant'])) return ['ok' => false, 'error' => 'Compte étudiant requis.'];
    $pdo = db();
    try {
        $pdo->beginTransaction();
        $st = $pdo->prepare("SELECT a.*, o.id_club FROM Activite a
            JOIN Organiser o ON o.id_activite=a.id_activite AND o.est_initiateur=1
            JOIN Diriger_club dc ON dc.id_club=o.id_club AND dc.id_etudiant=:ide
              AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste>=CURDATE())
              AND dc.poste IN ('Président','Vice-président')
            WHERE a.id_activite=:id AND a.id_etudiant_createur=:ide2 AND a.statut='BROUILLON' FOR UPDATE");
        $st->execute([':ide'=>$acteur['id_etudiant'], ':ide2'=>$acteur['id_etudiant'], ':id'=>$idActivite]);
        $a = $st->fetch();
        if (!$a) throw new RuntimeException('Brouillon introuvable ou non soumis par votre compte.');
        if (trim((string)$a['description']) === '' || strlen(trim((string)$a['description'])) < 20) throw new RuntimeException('La description doit contenir au moins 20 caractères.');
        if ($a['date_debut'] < date('Y-m-d')) throw new RuntimeException('La date de l’activité doit être à venir.');
        $idsSalles = $pdo->prepare('SELECT DISTINCT id_salle FROM Reserver WHERE id_activite = ?');
        $idsSalles->execute([$idActivite]);
        if ($err = val_salles($pdo, $idsSalles->fetchAll(PDO::FETCH_COLUMN), (string)$a['date_debut'], (string)$a['heure_debut'], (string)$a['heure_fin'],
                              $a['nb_participants_prevus'] !== null ? (int)$a['nb_participants_prevus'] : null, $idActivite)) {
            throw new RuntimeException($err);
        }
        $step = get_etape_by_code($pdo, 'AVIS_PARRAIN');
        $creationStep = get_etape_by_code($pdo, 'CREATION');
        $pdo->prepare("UPDATE Activite SET statut='EN_ATTENTE_PARRAINS', date_soumission=CURDATE(), id_etape_courante=:e WHERE id_activite=:id")
            ->execute([':e'=>(int)$step['id_etape'], ':id'=>$idActivite]);
        $pdo->prepare("INSERT INTO Validation (decision, date_decision, ancien_statut, nouveau_statut, id_activite, id_etape, id_personne, id_club)
            VALUES ('ACCEPTE', NOW(), 'BROUILLON', 'EN_ATTENTE_PARRAINS', :a, :e, :p, :c)
            ON DUPLICATE KEY UPDATE decision='ACCEPTE', date_decision=NOW(), ancien_statut='BROUILLON', nouveau_statut='EN_ATTENTE_PARRAINS', id_personne=VALUES(id_personne)")
            ->execute([':a'=>$idActivite, ':e'=>(int)$creationStep['id_etape'], ':p'=>$acteur['id_personne'], ':c'=>(int)$a['id_club']]);
        notifier_transition($pdo, $idActivite, 'EN_ATTENTE_PARRAINS');
        notifier_invitations($pdo, $idActivite);
        $pdo->commit();
        return ['ok'=>true, 'id_activite'=>$idActivite, 'statut'=>'EN_ATTENTE_PARRAINS', 'date_soumission'=>date('Y-m-d')];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return ['ok'=>false, 'error'=>erreur_publique($e)];
    }
}

/**
 * Un club invité répond à la demande de collaboration (président / vice-président du club invité).
 * Acceptée : l'activité apparaît dans le club et son parrain est sollicité. Refusée : le club sort du dossier,
 * qui poursuit avec les autres clubs (et passe à l'ADE si tous les parrains restants ont déjà accepté).
 */
function repondreCollaboration(int $idActivite, int $idClub, array|int $acteur, string $decision, ?string $motif = null): array
{
    $decision = strtoupper(trim($decision));
    if (!in_array($decision, ['ACCEPTE', 'REFUSE'], true)) {
        return ['ok' => false, 'error' => 'Décision invalide (ACCEPTE ou REFUSE attendu).'];
    }
    $motif = trim((string)$motif);
    if ($decision === 'REFUSE' && val_len($motif) < 10) {
        return ['ok' => false, 'error' => 'Indiquez un motif de refus d\'au moins 10 caractères.'];
    }
    if (val_len($motif) > 255) {
        return ['ok' => false, 'error' => 'Le motif est limité à 255 caractères.'];
    }
    try {
        $acteur = resolve_actor($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => $e->getMessage()];
    }
    if (empty($acteur['id_etudiant']) || !in_array($idClub, clubsDirigesIds(db(), (int)$acteur['id_etudiant']), true)) {
        return ['ok' => false, 'error' => 'Seul le président ou le vice-président du club invité peut répondre à cette demande.'];
    }
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $st = $pdo->prepare('SELECT a.*, e.code_etape FROM Activite a JOIN Etape e ON e.id_etape = a.id_etape_courante WHERE a.id_activite = ? FOR UPDATE');
        $st->execute([$idActivite]);
        $act = $st->fetch();
        if (!$act) throw new RuntimeException('Activité introuvable.');
        if ($act['statut'] !== 'EN_ATTENTE_PARRAINS') {
            throw new RuntimeException('Cette demande de collaboration n\'est plus d\'actualité (le dossier n\'est plus en phase d\'avis des parrains).');
        }
        $st = $pdo->prepare('SELECT reponse FROM Organiser WHERE id_activite = ? AND id_club = ? FOR UPDATE');
        $st->execute([$idActivite, $idClub]);
        $rep = $st->fetchColumn();
        if ($rep === false) throw new RuntimeException('Votre club n\'est pas invité à cette activité.');
        if ($rep !== 'EN_ATTENTE') throw new RuntimeException('Vous avez déjà répondu à cette demande.');

        $pdo->prepare('UPDATE Organiser SET reponse = ?, date_reponse = NOW(), id_personne_reponse = ?, motif_reponse = ? WHERE id_activite = ? AND id_club = ?')
            ->execute([$decision === 'ACCEPTE' ? 'ACCEPTEE' : 'REFUSEE', $acteur['id_personne'], $decision === 'REFUSE' ? $motif : null, $idActivite, $idClub]);

        $nom = (string)$pdo->query('SELECT nom_club FROM Club WHERE id_club = ' . (int)$idClub)->fetchColumn();
        $initiateurs = $pdo->prepare(
            "SELECT DISTINCT e.id_personne FROM Organiser o
               JOIN Diriger_club dc ON dc.id_club = o.id_club AND dc.poste IN ('Président', 'Vice-président')
                    AND dc.date_debut_poste <= CURDATE() AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())
               JOIN Etudiant e ON e.id_etudiant = dc.id_etudiant
              WHERE o.id_activite = ? AND o.est_initiateur = 1"
        );
        $initiateurs->execute([$idActivite]);
        $dest = $initiateurs->fetchAll(PDO::FETCH_COLUMN);

        $nouveau = $act['statut'];
        if ($decision === 'ACCEPTE') {
            notifier_personnes($pdo, $dest, $idActivite, 'workflow', "{$nom} accepte de collaborer à « {$act['titre']} » : son parrain va donner son avis.");
            notifier_personnes($pdo, parrains_du_club($pdo, $idClub), $idActivite, 'workflow', "Avis demandé : « {$act['titre']} » ({$nom}).");
        } else {
            notifier_personnes($pdo, $dest, $idActivite, 'refus', "{$nom} refuse de collaborer à « {$act['titre']} ». Motif : {$motif}");
            $etat = etatParrains($pdo, $idActivite);
            if ($etat['attente'] === 0 && $etat['total'] > 0 && $etat['ok'] >= $etat['total']) {
                $pdo->prepare("UPDATE Activite SET statut = 'EN_ATTENTE_ADE', id_etape_courante = ? WHERE id_activite = ?")
                    ->execute([(int)get_etape_by_code($pdo, 'VERIF_ADE')['id_etape'], $idActivite]);
                notifier_transition($pdo, $idActivite, 'EN_ATTENTE_ADE');
                $nouveau = 'EN_ATTENTE_ADE';
            }
        }
        $pdo->prepare('INSERT INTO Journal_audit (date_evenement, id_personne, action, cible, detail) VALUES (NOW(), ?, ?, ?, ?)')
            ->execute([$acteur['id_personne'], 'collaboration.' . strtolower($decision), (string)($act['reference'] ?? $idActivite), mb_substr("{$nom} : " . ($decision === 'REFUSE' ? $motif : 'accepté'), 0, 255)]);
        $pdo->commit();
        return ['ok' => true, 'id_activite' => $idActivite, 'reponse' => $decision === 'ACCEPTE' ? 'ACCEPTEE' : 'REFUSEE', 'statut' => $nouveau];
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
}

/**
 * Fonction PHP commune de transition du workflow (règles métier côté serveur).
 */
function changerStatut(
    int $idActivite,
    array|int $acteur,
    string $decision,
    ?string $motif = null,
    ?int $idClub = null,
    array $options = []
): array {
    $decision = strtoupper(trim($decision));
    if (!in_array($decision, ['ACCEPTE', 'REFUSE'], true)) {
        return ['ok' => false, 'error' => 'Décision invalide (ACCEPTE ou REFUSE attendu).'];
    }

    $motif = $motif !== null ? trim($motif) : null;
    if ($decision === 'REFUSE') {
        if ($motif === null || $motif === '') {
            return ['ok' => false, 'error' => 'Un motif de refus est obligatoire.'];
        }
        if (val_len($motif) < 10) {
            return ['ok' => false, 'error' => 'Le motif de refus doit contenir au moins 10 caractères pour être utile au club.'];
        }
        if (val_len($motif) > 1000) {
            return ['ok' => false, 'error' => 'Le motif de refus est limité à 1000 caractères.'];
        }
    }

    try {
        $acteur = resolve_actor($acteur);
    } catch (Throwable $e) {
        return ['ok' => false, 'error' => erreur_publique($e)];
    }

    $pdo = db();
    $pdo->beginTransaction();

    try {
        // Verrouillage de la ligne Activite + lecture de l'étape courante
        $stAct = $pdo->prepare(
            'SELECT a.*, e.code_etape, e.ordre_etape, e.role_attendu
               FROM Activite a
               JOIN Etape e ON e.id_etape = a.id_etape_courante
              WHERE a.id_activite = :id
              FOR UPDATE'
        );
        $stAct->execute([':id' => $idActivite]);
        $activite = $stAct->fetch();

        if (!$activite) {
            throw new RuntimeException('Activité introuvable.');
        }

        $codeEtape = $activite['code_etape'];
        $ancienStatut = $activite['statut'];

        // b) Vérifier que le statut actuel est celui attendu pour cette étape
        if (!isset(WORKFLOW_EXPECTED_STATUS[$codeEtape]) || WORKFLOW_EXPECTED_STATUS[$codeEtape] !== $ancienStatut) {
            throw new RuntimeException(
                "Transition impossible : le statut actuel ({$ancienStatut}) ne permet pas d'agir à l'étape {$codeEtape}."
            );
        }

        // a) Vérifier que l'acteur a le bon rôle pour l'étape courante
        $idEtapeActuelle = (int)$activite['id_etape_courante'];
        $nouveauStatut = $ancienStatut;
        $prochaineEtapeId = $idEtapeActuelle;
        $docGenere = null;

        switch ($codeEtape) {
            case 'AVIS_PARRAIN':
                if (empty($acteur['id_parrain'])) {
                    throw new RuntimeException('Action réservée aux parrains de clubs.');
                }
                if ($idClub === null || $idClub <= 0) {
                    throw new RuntimeException('Identifiant du club requis pour la validation parrain.');
                }

                // Vérifier que le club participe à l'activité
                $stOrg = $pdo->prepare('SELECT reponse FROM Organiser WHERE id_activite = :a AND id_club = :c');
                $stOrg->execute([':a' => $idActivite, ':c' => $idClub]);
                $repClub = $stOrg->fetchColumn();
                if ($repClub === false || $repClub === 'REFUSEE') {
                    throw new RuntimeException('Ce club ne participe pas à cette activité.');
                }
                if ($repClub === 'EN_ATTENTE') {
                    throw new RuntimeException('Ce club n\'a pas encore accepté de collaborer : son parrain pourra donner son avis après cette acceptation.');
                }

                // Vérifier que l'acteur est parrain actif de ce club
                $stPar = $pdo->prepare(
                    'SELECT 1
                       FROM Parrainer
                      WHERE id_parrain = :p
                        AND id_club = :c
                        AND (date_fin_parrainage IS NULL OR date_fin_parrainage >= CURDATE())'
                );
                $stPar->execute([':p' => $acteur['id_parrain'], ':c' => $idClub]);
                if (!$stPar->fetch()) {
                    throw new RuntimeException('Vous n\'êtes pas le parrain actif de ce club.');
                }

                // Empêcher un second vote pour le même club
                $stDup = $pdo->prepare(
                    'SELECT 1 FROM Validation WHERE id_activite = :a AND id_etape = :e AND id_club = :c'
                );
                $stDup->execute([':a' => $idActivite, ':e' => $idEtapeActuelle, ':c' => $idClub]);
                if ($stDup->fetch()) {
                    throw new RuntimeException('Une décision a déjà été enregistrée pour ce club.');
                }

                if ($decision === 'REFUSE') {
                    $nouveauStatut = 'REFUSEE_PARRAIN';
                } else {
                    // Tous les clubs engagés doivent avoir accepté de collaborer et obtenu l'accord de leur parrain.
                    $etat = etatParrains($pdo, $idActivite);
                    if ($etat['attente'] === 0 && ($etat['ok'] + 1) >= $etat['total']) {
                        $nouveauStatut = 'EN_ATTENTE_ADE';
                        $prochaineEtapeId = (int)get_etape_by_code($pdo, 'VERIF_ADE')['id_etape'];
                    } else {
                        $nouveauStatut = 'EN_ATTENTE_PARRAINS';
                    }
                }
                break;

            case 'VERIF_ADE':
                if (($acteur['role_workflow'] ?? null) !== 'ADE') {
                    throw new RuntimeException('Action réservée à l\'ADE.');
                }
                $idClub = null;

                if ($decision === 'REFUSE') {
                    $pdo->prepare("UPDATE Reserver SET statut_reservation = 'ANNULEE' WHERE id_activite = :a")
                        ->execute([':a' => $idActivite]);
                    $nouveauStatut = 'REFUSEE_ADE';
                } else {
                    // Subvention ADE (plafonnée par l'enveloppe du semestre) et matériel mis à disposition
                    $subvention = max(0.0, (float)($options['subvention'] ?? 0));
                    $materiel = trim((string)($options['materiel'] ?? ''));
                    // Besoins : l'ADE coche ceux qu'elle retient (liste issue du catalogue) ; le texte « matériel mis à disposition » en est déduit.
                    if (isset($options['besoins']) && is_array($options['besoins'])) {
                        $stB = $pdo->prepare('UPDATE Besoin_activite SET approuve = :ap, quantite_approuvee = :qa WHERE id_activite = :a AND id_materiel = :m');
                        $stQ = $pdo->prepare('SELECT quantite FROM Besoin_activite WHERE id_activite = ? AND id_materiel = ?');
                        foreach ($options['besoins'] as $b) {
                            $idM = (int)($b['id_materiel'] ?? 0);
                            $stQ->execute([$idActivite, $idM]);
                            $qDem = $stQ->fetchColumn();
                            if ($qDem === false) {
                                continue;
                            }
                            $ok = !empty($b['approuve']);
                            $qa = max(1, min((int)$qDem, (int)($b['quantite'] ?? $qDem)));
                            $stB->execute([':ap' => $ok ? 1 : 0, ':qa' => $ok ? $qa : null, ':a' => $idActivite, ':m' => $idM]);
                        }
                        $materiel = texteBesoins($pdo, $idActivite, 'MATERIEL', true);
                    }
                    verifierEnveloppeSubvention($pdo, $activite, $subvention);
                    $pdo->prepare('UPDATE Activite SET subvention_accordee = :s, materiel_ade = :m WHERE id_activite = :a')
                        ->execute([':s' => $subvention, ':m' => $materiel !== '' ? $materiel : null, ':a' => $idActivite]);
                    $activite['subvention_accordee'] = $subvention;
                    $activite['materiel_ade'] = $materiel;
                    // L'ADE ne confirme aucune salle : les réservations restent EN_ATTENTE pour la Vice-Direction.
                    $docGenere = genererDocumentFicheActivite($pdo, $activite, (int)$acteur['id_personnel']);
                    $nouveauStatut = 'EN_ATTENTE_ADMINISTRATION';
                    $prochaineEtapeId = (int)get_etape_by_code($pdo, 'VALIDATION_ADMINISTRATION')['id_etape'];
                }
                break;

            case 'CONTROLE_RESPONSABLE':
                if (($acteur['role_workflow'] ?? null) !== 'RVE') {
                    throw new RuntimeException('Action réservée à la Responsable de la Vie Estudiantine.');
                }
                $idClub = null;
                if ($decision === 'REFUSE') {
                    $pdo->prepare("UPDATE Reserver SET statut_reservation = 'ANNULEE' WHERE id_activite = :a")
                        ->execute([':a' => $idActivite]);
                    $nouveauStatut = 'REFUSEE_RESPONSABLE';
                } elseif ((int)$activite['logistique_requise'] === 1) {
                    // Logistique requise : la Responsable envoie le dossier au Secrétariat général, qui donne son visa.
                    $nouveauStatut = 'EN_ATTENTE_SG';
                    $prochaineEtapeId = (int)get_etape_by_code($pdo, 'VISA_SG')['id_etape'];
                } else {
                    verifierPhasesPrecedentesValides($pdo, $idActivite);
                    $nouveauStatut = 'ACCEPTEE';
                }
                break;

            case 'VALIDATION_ADMINISTRATION':
                if (($acteur['role_workflow'] ?? null) !== 'ADMINISTRATION') {
                    throw new RuntimeException('Action réservée à la Vice-Direction.');
                }
                $idClub = null;

                if ($decision === 'REFUSE') {
                    $pdo->prepare("UPDATE Reserver SET statut_reservation = 'ANNULEE' WHERE id_activite = :a")
                        ->execute([':a' => $idActivite]);
                    $nouveauStatut = 'REFUSEE_ADMINISTRATION';
                } else {
                    // La Vice-Direction accorde (ou écarte) chaque besoin retenu par l'ADE et confirme les salles.
                    $tous = $pdo->prepare('SELECT id_materiel, approuve FROM Besoin_activite WHERE id_activite = ?');
                    $tous->execute([$idActivite]);
                    $choix = [];
                    foreach (($options['besoins'] ?? []) as $b) { $choix[(int)($b['id_materiel'] ?? 0)] = !empty($b['approuve']); }
                    $upd = $pdo->prepare('UPDATE Besoin_activite SET approuve_admin = :v WHERE id_activite = :a AND id_materiel = :m');
                    foreach ($tous->fetchAll() as $row) {
                        $defaut = $row['approuve'] === null || (int)$row['approuve'] === 1;
                        $upd->execute([':v' => ($choix[(int)$row['id_materiel']] ?? $defaut) ? 1 : 0, ':a' => $idActivite, ':m' => $row['id_materiel']]);
                    }
                    confirmerReservationsActivite($pdo, $idActivite);
                    $nouveauStatut = 'EN_ATTENTE_RESPONSABLE';
                    $prochaineEtapeId = (int)get_etape_by_code($pdo, 'CONTROLE_RESPONSABLE')['id_etape'];
                }
                break;

            case 'VISA_SG':
                if (($acteur['role_workflow'] ?? null) !== 'SG') {
                    throw new RuntimeException('Action réservée au Secrétariat général.');
                }
                $idClub = null;
                if ($decision === 'ACCEPTE') {
                    verifierPhasesPrecedentesValides($pdo, $idActivite);
                    confirmerReservationsActivite($pdo, $idActivite);
                    $nouveauStatut = 'ACCEPTEE';
                } else {
                    $pdo->prepare("UPDATE Reserver SET statut_reservation = 'ANNULEE' WHERE id_activite = :a")
                        ->execute([':a' => $idActivite]);
                    $nouveauStatut = 'REFUSEE_SG';
                }
                break;

            default:
                throw new RuntimeException("Étape inconnue ou non décisionnelle : {$codeEtape}");
        }

        // Insertion de la Validation
        $stVal = $pdo->prepare(
            'INSERT INTO Validation
                (decision, motif_refus, date_decision, ancien_statut, nouveau_statut,
                 id_activite, id_etape, id_personne, id_club)
             VALUES
                (:decision, :motif, NOW(), :ancien, :nouveau,
                 :activite, :etape, :personne, :club)'
        );
        $stVal->execute([
            ':decision' => $decision,
            ':motif'    => $decision === 'REFUSE' ? $motif : null,
            ':ancien'   => $ancienStatut,
            ':nouveau'  => $nouveauStatut,
            ':activite' => $idActivite,
            ':etape'    => $idEtapeActuelle,
            ':personne' => $acteur['id_personne'],
            ':club'     => $idClub,
        ]);

        // Mise à jour Activite.statut et étape courante
        $stUpd = $pdo->prepare(
            'UPDATE Activite SET statut = :statut, id_etape_courante = :etape WHERE id_activite = :id'
        );
        $stUpd->execute([
            ':statut' => $nouveauStatut,
            ':etape'  => $prochaineEtapeId,
            ':id'     => $idActivite,
        ]);

        // Un avis de parrain ne change le statut qu'une fois tous les parrains consultés
        if ($nouveauStatut !== $ancienStatut) {
            notifier_transition($pdo, $idActivite, $nouveauStatut, $decision === 'REFUSE' ? $motif : null);
        }
        $pdo->commit();

        return [
            'ok'             => true,
            'id_activite'    => $idActivite,
            'ancien_statut'  => $ancienStatut,
            'nouveau_statut' => $nouveauStatut,
            'document'       => $docGenere,
        ];
    } catch (Throwable $e) {
        $pdo->rollBack();
        return ['ok' => false, 'error' => erreur_publique($e)];
    }
}

/**
 * Un acteur ne voit que les activités qui le concernent selon son rôle / étape courante.
 */
function listerActivitesPourActeur(array $acteur): array
{
    $pdo = db();
    $roles = $acteur['roles'] ?? [];

    $base = "SELECT a.*, e.code_etape, e.libelle_etape, d.id_document, d.fichier, d.recu_papier
               FROM Activite a
               JOIN Etape e ON e.id_etape = a.id_etape_courante
          LEFT JOIN Document d ON d.id_activite = a.id_activite AND d.type = 'FICHE_ACTIVITE'
                    AND d.version = (SELECT MAX(d2.version) FROM Document d2 WHERE d2.id_activite = a.id_activite AND d2.type = 'FICHE_ACTIVITE')";

    if (in_array('ADE', $roles, true)) {
        // À traiter : EN_ATTENTE_ADE ; puis suivi de tout ce qui a passé la vérification ADE (et ses propres événements).
        return $pdo->query(
            $base . " WHERE a.statut IN ('EN_ATTENTE_ADE', 'REFUSEE_ADE', 'EN_ATTENTE_RESPONSABLE', 'REFUSEE_RESPONSABLE', 'EN_ATTENTE_ADMINISTRATION', 'REFUSEE_ADMINISTRATION',
                                         'EN_ATTENTE_SG', 'REFUSEE_SG', 'ACCEPTEE', 'CLOTUREE')
              ORDER BY (a.statut = 'EN_ATTENTE_ADE') DESC, a.date_soumission ASC, a.id_activite DESC"
        )->fetchAll();
    }

    if (in_array('ADMINISTRATION', $roles, true)) {
        return $pdo->query(
            $base . " WHERE a.statut IN ('EN_ATTENTE_ADMINISTRATION', 'REFUSEE_ADMINISTRATION', 'EN_ATTENTE_RESPONSABLE', 'REFUSEE_RESPONSABLE', 'EN_ATTENTE_SG', 'REFUSEE_SG', 'ACCEPTEE', 'CLOTUREE')
              ORDER BY (a.statut = 'EN_ATTENTE_ADMINISTRATION') DESC, a.date_soumission ASC, a.id_activite DESC"
        )->fetchAll();
    }

    if (in_array('SG', $roles, true)) {
        // À viser : EN_ATTENTE_SG ; puis suivi des activités à logistique déjà traitées.
        return $pdo->query(
            $base . " WHERE (a.statut IN ('EN_ATTENTE_SG', 'REFUSEE_SG') OR (a.logistique_requise = 1 AND a.statut IN ('ACCEPTEE', 'CLOTUREE')))
              ORDER BY (a.statut = 'EN_ATTENTE_SG') DESC, a.date_soumission ASC, a.id_activite DESC"
        )->fetchAll();
    }

    if (in_array('RVE', $roles, true)) {
        // La Responsable a la vue d'ensemble (archives, statistiques, rapports) : tous les dossiers déposés, hors brouillons.
        // Sa boîte d'activités reste limitée aux dossiers acceptés par la Vice-Direction (filtre côté interface et action réservée à EN_ATTENTE_RESPONSABLE).
        return $pdo->query(
            $base . " WHERE a.statut <> 'BROUILLON'
              ORDER BY (a.statut = 'EN_ATTENTE_RESPONSABLE') DESC, a.date_debut DESC, a.id_activite DESC"
        )->fetchAll();
    }

    if (in_array('PARRAIN', $roles, true) && !empty($acteur['id_parrain'])) {
        $st = $pdo->prepare(
            "SELECT a.*, e.code_etape, e.libelle_etape,
                    c.id_club AS id_club_a_valider, c.sigle AS sigle_club, c.nom_club
               FROM Activite a
               JOIN Etape e ON e.id_etape = a.id_etape_courante
               JOIN Organiser o ON o.id_activite = a.id_activite AND o.reponse = 'ACCEPTEE'
               JOIN Club c ON c.id_club = o.id_club
               JOIN Parrainer pr ON pr.id_club = c.id_club
                    AND pr.id_parrain = :idp
                    AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE())
          LEFT JOIN Validation v ON v.id_activite = a.id_activite
                    AND v.id_etape = a.id_etape_courante
                    AND v.id_club = c.id_club
              WHERE a.statut = 'EN_ATTENTE_PARRAINS'
                AND e.code_etape = 'AVIS_PARRAIN'
                AND v.id_validation IS NULL
              ORDER BY a.date_soumission ASC, a.id_activite DESC"
        );
        $st->execute([':idp' => $acteur['id_parrain']]);
        return $st->fetchAll();
    }

    if (in_array('PRESIDENT_OU_VICE', $roles, true) && !empty($acteur['id_etudiant'])) {
        $st = $pdo->prepare(
            "SELECT DISTINCT a.*, e.code_etape, e.libelle_etape,
                    (SELECT v.motif_refus
                       FROM Validation v
                      WHERE v.id_activite = a.id_activite AND v.decision = 'REFUSE'
                      ORDER BY v.date_decision DESC
                      LIMIT 1) AS dernier_motif_refus,
                    (SELECT d.id_document
                       FROM Document d
                      WHERE d.id_activite = a.id_activite AND d.type = 'FICHE_ACTIVITE'
                      ORDER BY d.version DESC
                      LIMIT 1) AS id_document
               FROM Activite a
               JOIN Etape e ON e.id_etape = a.id_etape_courante
               JOIN Organiser o ON o.id_activite = a.id_activite AND o.reponse <> 'REFUSEE'
               JOIN Diriger_club dc ON dc.id_club = o.id_club
                    AND dc.id_etudiant = :ide
                    AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())
                    AND dc.poste IN ('Président', 'Vice-président')
              WHERE (a.statut <> 'BROUILLON' OR a.id_etudiant_createur = :ide2)
              ORDER BY a.id_activite DESC"
        );
        $st->execute([':ide' => $acteur['id_etudiant'], ':ide2' => $acteur['id_etudiant']]);
        return $st->fetchAll();
    }

    return [];
}

/**
 * Retourne la timeline chronologique des validations d'une activité.
 */
function getHistoriqueActivite(int $idActivite): array
{
    $pdo = db();
    $stAct = $pdo->prepare(
        'SELECT a.*, e.code_etape, e.libelle_etape
           FROM Activite a
           JOIN Etape e ON e.id_etape = a.id_etape_courante
          WHERE a.id_activite = :id'
    );
    $stAct->execute([':id' => $idActivite]);
    $activite = $stAct->fetch();
    if (!$activite) {
        return ['ok' => false, 'error' => 'Activité introuvable.'];
    }

    $stHist = $pdo->prepare(
        'SELECT v.*, e.code_etape, e.ordre_etape, e.libelle_etape,
                p.nom AS auteur_nom, p.prenom AS auteur_prenom,
                c.sigle AS club_sigle, c.nom_club
           FROM Validation v
           JOIN Etape e ON e.id_etape = v.id_etape
           JOIN Personne p ON p.id_personne = v.id_personne
      LEFT JOIN Club c ON c.id_club = v.id_club
          WHERE v.id_activite = :id
          ORDER BY v.date_decision ASC, v.id_validation ASC'
    );
    $stHist->execute([':id' => $idActivite]);

    return [
        'ok'         => true,
        'activite'   => $activite,
        'historique' => $stHist->fetchAll(),
    ];
}
