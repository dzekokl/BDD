<?php
declare(strict_types=1);

/**
 * Module 6 : règles d'accès communes (documents, bilan, archives, statistiques).
 * Le rôle seul ne suffit pas : on vérifie aussi le club ou l'activité concernée.
 */

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/auth.php';

/** Rôles du personnel administratif qui voient toutes les activités. */
const M6_ROLES_ADMIN = ['ADE', 'ADMINISTRATION', 'RVE', 'SG'];

function m6_est_personnel(array $actor): bool
{
    return !empty(array_intersect(M6_ROLES_ADMIN, $actor['roles'] ?? []));
}

/** Identifiants des clubs organisateurs d'une activité. */
function m6_clubs_activite(int $idActivite): array
{
    $st = db()->prepare('SELECT id_club FROM Organiser WHERE id_activite = :a AND reponse = \'ACCEPTEE\'');
    $st->execute([':a' => $idActivite]);
    return array_map('intval', array_column($st->fetchAll(), 'id_club'));
}

/** Lecture : personnel, parrain d'un club organisateur, ou président/vice d'un club organisateur. */
function m6_peut_lire_activite(array $actor, int $idActivite): bool
{
    if (m6_est_personnel($actor)) {
        return true;
    }
    $clubs = m6_clubs_activite($idActivite);
    if (!$clubs) {
        return false;
    }
    $mesClubs = array_merge(
        array_map('intval', array_column($actor['clubs_diriges'] ?? [], 'id_club')),
        array_map('intval', array_column($actor['clubs_parraines'] ?? [], 'id_club'))
    );
    return !empty(array_intersect($clubs, $mesClubs));
}

/** Écriture (bilan, photos, affiche) : président ou vice-président d'un club organisateur. */
function m6_peut_ecrire_activite(array $actor, int $idActivite): bool
{
    if (empty($actor['id_etudiant']) || empty($actor['clubs_diriges'])) {
        return false;
    }
    $clubs = m6_clubs_activite($idActivite);
    $diriges = array_map('intval', array_column($actor['clubs_diriges'], 'id_club'));
    return !empty(array_intersect($clubs, $diriges));
}

/**
 * Clubs visibles pour les archives et indicateurs.
 * null = tous les clubs (personnel) ; [] = aucun ; sinon liste d'identifiants.
 */
function m6_clubs_visibles(array $actor): ?array
{
    if (m6_est_personnel($actor)) {
        return null;
    }
    $ids = array_merge(
        array_map('intval', array_column($actor['clubs_diriges'] ?? [], 'id_club')),
        array_map('intval', array_column($actor['clubs_parraines'] ?? [], 'id_club'))
    );
    return array_values(array_unique($ids));
}

/** Personnel émetteur à inscrire sur un document (Document.id_personnel_emetteur est obligatoire). */
function m6_id_personnel_emetteur(PDO $pdo, array $actor): int
{
    if (!empty($actor['id_personnel'])) {
        return (int)$actor['id_personnel'];
    }
    // Un étudiant génère un document : on rattache au responsable des activités.
    $st = $pdo->query(
        "SELECT id_personnel FROM Personnel_administratif
          ORDER BY (role_workflow = 'ADE') DESC, id_personnel ASC LIMIT 1"
    );
    $row = $st->fetch();
    if (!$row) {
        throw new RuntimeException('Aucun personnel administratif en base pour émettre le document.');
    }
    return (int)$row['id_personnel'];
}

/** Année universitaire (ex. 2025-2026) d'une date : septembre à août. */
function m6_annee_universitaire(string $dateIso): string
{
    $t = strtotime($dateIso);
    $y = (int)date('Y', $t);
    $m = (int)date('n', $t);
    return $m >= 9 ? "{$y}-" . ($y + 1) : ($y - 1) . "-{$y}";
}

/** Même calcul côté SQL (colonne de date passée en paramètre, jamais saisie par l'utilisateur). */
function m6_sql_annee_universitaire(string $colonne): string
{
    return "CASE WHEN MONTH({$colonne}) >= 9
                 THEN CONCAT(YEAR({$colonne}), '-', YEAR({$colonne}) + 1)
                 ELSE CONCAT(YEAR({$colonne}) - 1, '-', YEAR({$colonne}))
            END";
}

function m6_esc(?string $s): string
{
    return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8');
}

/** Longueur / coupe de texte UTF-8 ; ne dépend pas de l'extension mbstring (absente de certaines installations). */
function m6_len(string $s): int
{
    return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : (int)preg_match_all('/./us', $s);
}

function m6_cut(string $s, int $max): string
{
    if (function_exists('mb_substr')) {
        return mb_substr($s, 0, $max, 'UTF-8');
    }
    preg_match_all('/./us', $s, $m);
    return implode('', array_slice($m[0], 0, $max));
}
