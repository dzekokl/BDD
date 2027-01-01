<?php
declare(strict_types=1);

/**
 * Module 6 : archives (dossiers clôturés) et indicateurs du tableau de bord.
 *
 * Règle anti-doublon : une activité peut avoir plusieurs clubs, plusieurs documents, plusieurs
 * photos. On ne JOINT jamais ces tables aux activités pour compter ; on utilise des
 * sous-requêtes (IN / COUNT) afin qu'une activité ne soit comptée qu'une seule fois.
 */

require_once __DIR__ . '/acces.php';

/** « Réalisée » = clôturée, ou acceptée dont la date de fin est passée (clôture pas encore faite). */
const M6_SQL_REALISEE = "(a.statut = 'CLOTUREE' OR (a.statut = 'ACCEPTEE' AND a.date_fin < CURDATE()))";

/**
 * Construit le filtre (WHERE + paramètres) selon les droits de l'acteur, le club et l'année demandés.
 * Renvoie null si l'acteur n'a droit à rien pour ce filtre.
 */
function m6_filtre_activites(array $actor, ?int $idClub, ?string $annee): ?array
{
    $visibles = m6_clubs_visibles($actor);
    $where = ['1 = 1'];
    $params = [];

    if ($idClub !== null) {
        if ($visibles !== null && !in_array($idClub, $visibles, true)) {
            return null;
        }
        $where[] = 'a.id_activite IN (SELECT o.id_activite FROM Organiser o WHERE o.id_club = :club AND o.reponse = \'ACCEPTEE\')';
        $params[':club'] = $idClub;
    } elseif ($visibles !== null) {
        if (!$visibles) {
            return null;
        }
        $in = [];
        foreach ($visibles as $i => $id) {
            $in[] = ":v{$i}";
            $params[":v{$i}"] = $id;
        }
        $where[] = 'a.id_activite IN (SELECT o.id_activite FROM Organiser o WHERE o.reponse = \'ACCEPTEE\' AND o.id_club IN (' . implode(',', $in) . '))';
    }

    if ($annee !== null && $annee !== '') {
        if (!preg_match('/^\d{4}-\d{4}$/', $annee)) {
            throw new InvalidArgumentException('Année universitaire invalide (format 2025-2026).');
        }
        $where[] = m6_sql_annee_universitaire('a.date_debut') . ' = :annee';
        $params[':annee'] = $annee;
    }
    return ['where' => implode(' AND ', $where), 'params' => $params];
}

/** Dossiers clôturés, filtrables par club et par année universitaire. */
function listerArchives(array $actor, ?int $idClub = null, ?string $annee = null): array
{
    $f = m6_filtre_activites($actor, $idClub, $annee);
    $pdo = db();
    $anneeSql = m6_sql_annee_universitaire('a.date_debut');

    $liste = [];
    if ($f) {
        $st = $pdo->prepare(
            "SELECT a.id_activite, a.reference, a.titre, a.type, a.date_debut, a.date_fin, a.budget_prevu,
                    {$anneeSql} AS annee_universitaire,
                    (SELECT GROUP_CONCAT(c.sigle ORDER BY o.est_initiateur DESC, c.sigle SEPARATOR ', ')
                       FROM Organiser o JOIN Club c ON c.id_club = o.id_club
                      WHERE o.id_activite = a.id_activite AND o.reponse = 'ACCEPTEE') AS clubs,
                    b.nb_participants_reel, b.nb_invites, b.budget_reel,
                    (SELECT COUNT(*) FROM Document d WHERE d.id_activite = a.id_activite) AS nb_documents,
                    (SELECT COUNT(*) FROM Photo ph WHERE ph.id_activite = a.id_activite) AS nb_photos
               FROM Activite a
          LEFT JOIN Bilan b ON b.id_activite = a.id_activite
              WHERE a.statut = 'CLOTUREE' AND {$f['where']}
              ORDER BY a.date_debut DESC, a.id_activite DESC"
        );
        $st->execute($f['params']);
        $liste = $st->fetchAll();
    }

    // Valeurs possibles pour les filtres de l'écran (dans le périmètre de l'acteur, sans filtre actif).
    $fBase = m6_filtre_activites($actor, null, null);
    $annees = [];
    $clubs = [];
    if ($fBase) {
        $st = $pdo->prepare(
            "SELECT DISTINCT {$anneeSql} AS annee FROM Activite a
              WHERE a.statut = 'CLOTUREE' AND {$fBase['where']} ORDER BY annee DESC"
        );
        $st->execute($fBase['params']);
        $annees = array_column($st->fetchAll(), 'annee');

        $visibles = m6_clubs_visibles($actor);
        if ($visibles === null) {
            $clubs = $pdo->query('SELECT id_club, nom_club, sigle FROM Club ORDER BY nom_club')->fetchAll();
        } elseif ($visibles) {
            $in = implode(',', array_fill(0, count($visibles), '?'));
            $st = $pdo->prepare("SELECT id_club, nom_club, sigle FROM Club WHERE id_club IN ({$in}) ORDER BY nom_club");
            $st->execute($visibles);
            $clubs = $st->fetchAll();
        }
    }

    return ['ok' => true, 'archives' => $liste, 'annees' => $annees, 'clubs' => $clubs];
}

/** Indicateurs du tableau de bord (activités réalisées, budgets, participants, prix, documents). */
function calculerIndicateurs(array $actor, ?int $idClub = null, ?string $annee = null): array
{
    $vide = [
        'total_activites' => 0, 'realisees' => 0, 'cloturees' => 0, 'a_venir' => 0, 'en_cours' => 0, 'refusees' => 0,
        'participants_reels' => 0, 'budget_prevu_realisees' => 0.0, 'budget_reel' => 0.0, 'subventions' => 0.0,
        'nb_documents' => 0, 'nb_activites_avec_documents' => 0, 'nb_photos' => 0, 'nb_prix' => 0, 'montant_prix' => 0.0,
    ];
    $f = m6_filtre_activites($actor, $idClub, $annee);
    if (!$f) {
        return ['ok' => true, 'totaux' => $vide, 'par_club' => [], 'par_annee' => []];
    }
    $pdo = db();
    $W = $f['where'];
    $R = M6_SQL_REALISEE;

    // Bilan est en relation 1-1 avec Activite : cette jointure ne duplique aucune ligne.
    $st = $pdo->prepare(
        "SELECT COUNT(*) AS total_activites,
                COALESCE(SUM({$R}), 0) AS realisees,
                COALESCE(SUM(a.statut = 'CLOTUREE'), 0) AS cloturees,
                COALESCE(SUM(a.statut = 'ACCEPTEE' AND a.date_fin >= CURDATE()), 0) AS a_venir,
                COALESCE(SUM(a.statut IN ('EN_ATTENTE_PARRAINS','EN_ATTENTE_ADE','EN_ATTENTE_RESPONSABLE','EN_ATTENTE_ADMINISTRATION','EN_ATTENTE_SG')), 0) AS en_cours,
                COALESCE(SUM(a.statut LIKE 'REFUSEE%'), 0) AS refusees,
                COALESCE(SUM(CASE WHEN {$R} THEN b.nb_participants_reel END), 0) AS participants_reels,
                COALESCE(SUM(CASE WHEN {$R} THEN a.budget_prevu END), 0) AS budget_prevu_realisees,
                COALESCE(SUM(CASE WHEN {$R} THEN b.budget_reel END), 0) AS budget_reel,
                COALESCE(SUM(CASE WHEN {$R} THEN a.subvention_accordee END), 0) AS subventions
           FROM Activite a LEFT JOIN Bilan b ON b.id_activite = a.id_activite
          WHERE {$W}"
    );
    $st->execute($f['params']);
    $t = $st->fetch();

    // Documents / photos / prix : chaque ligne appartient à UNE activité ; le filtre est un IN, jamais un JOIN multiple.
    $st = $pdo->prepare(
        "SELECT COUNT(*) AS nb_documents, COUNT(DISTINCT d.id_activite) AS nb_activites_avec_documents
           FROM Document d JOIN Activite a ON a.id_activite = d.id_activite WHERE {$W}"
    );
    $st->execute($f['params']);
    $docs = $st->fetch();

    $st = $pdo->prepare("SELECT COUNT(*) AS n FROM Photo ph JOIN Activite a ON a.id_activite = ph.id_activite WHERE {$W}");
    $st->execute($f['params']);
    $photos = $st->fetch();

    $st = $pdo->prepare(
        "SELECT COUNT(*) AS n, COALESCE(SUM(p.montant), 0) AS total
           FROM Prix p JOIN Activite a ON a.id_activite = p.id_activite WHERE {$W}"
    );
    $st->execute($f['params']);
    $prix = $st->fetch();

    // Par club : une activité co-organisée compte une fois pour CHAQUE club (normal), jamais deux fois pour le même.
    $visibles = m6_clubs_visibles($actor);
    $condClub = '';
    $pc = $f['params'];
    if ($idClub !== null) {
        $condClub = 'AND c.id_club = :club_f';
        $pc[':club_f'] = $idClub;
    } elseif ($visibles !== null) {
        $in = [];
        foreach ($visibles as $i => $id) {
            $in[] = ":cv{$i}";
            $pc[":cv{$i}"] = $id;
        }
        $condClub = 'AND c.id_club IN (' . ($in ? implode(',', $in) : 'NULL') . ')';
    }
    $st = $pdo->prepare(
        "SELECT c.id_club, c.sigle, c.nom_club,
                COUNT(DISTINCT a.id_activite) AS realisees,
                COALESCE(SUM(b.nb_participants_reel), 0) AS participants_reels,
                COALESCE(SUM(b.budget_reel), 0) AS budget_reel
           FROM Club c
           JOIN Organiser o ON o.id_club = c.id_club AND o.reponse = 'ACCEPTEE'
           JOIN Activite a ON a.id_activite = o.id_activite
      LEFT JOIN Bilan b ON b.id_activite = a.id_activite
          WHERE {$R} AND {$W} {$condClub}
          GROUP BY c.id_club, c.sigle, c.nom_club
          ORDER BY realisees DESC, c.nom_club"
    );
    $st->execute($pc);
    $parClub = $st->fetchAll();

    $anneeSql = m6_sql_annee_universitaire('a.date_debut');
    $st = $pdo->prepare(
        "SELECT {$anneeSql} AS annee_universitaire, COUNT(*) AS realisees,
                COALESCE(SUM(b.nb_participants_reel), 0) AS participants_reels,
                COALESCE(SUM(b.budget_reel), 0) AS budget_reel
           FROM Activite a LEFT JOIN Bilan b ON b.id_activite = a.id_activite
          WHERE {$R} AND {$W}
          GROUP BY annee_universitaire ORDER BY annee_universitaire DESC"
    );
    $st->execute($f['params']);
    $parAnnee = $st->fetchAll();

    $totaux = [
        'total_activites' => (int)$t['total_activites'], 'realisees' => (int)$t['realisees'],
        'cloturees' => (int)$t['cloturees'], 'a_venir' => (int)$t['a_venir'],
        'en_cours' => (int)$t['en_cours'], 'refusees' => (int)$t['refusees'],
        'participants_reels' => (int)$t['participants_reels'],
        'budget_prevu_realisees' => (float)$t['budget_prevu_realisees'],
        'budget_reel' => (float)$t['budget_reel'], 'subventions' => (float)$t['subventions'],
        'nb_documents' => (int)$docs['nb_documents'],
        'nb_activites_avec_documents' => (int)$docs['nb_activites_avec_documents'],
        'nb_photos' => (int)$photos['n'], 'nb_prix' => (int)$prix['n'], 'montant_prix' => (float)$prix['total'],
    ];
    foreach ($parClub as &$c) {
        $c['realisees'] = (int)$c['realisees'];
        $c['participants_reels'] = (int)$c['participants_reels'];
        $c['budget_reel'] = (float)$c['budget_reel'];
    }
    unset($c);
    foreach ($parAnnee as &$y) {
        $y['realisees'] = (int)$y['realisees'];
        $y['participants_reels'] = (int)$y['participants_reels'];
        $y['budget_reel'] = (float)$y['budget_reel'];
    }
    unset($y);

    return ['ok' => true, 'totaux' => $totaux, 'par_club' => $parClub, 'par_annee' => $parAnnee];
}
