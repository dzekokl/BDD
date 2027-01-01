<?php
declare(strict_types=1);
// POST JSON : {id_activite, id_salle, date, debut, action, id_salle_nouvelle?, message?, confirmer?}
//   action = confirmer : ADMINISTRATION. La demande passe à CONFIRMEE (salle libre et disponible).
//   action = refuser   : ADMINISTRATION (toujours) ; ADE uniquement si la salle est déjà prise
//                        par une AUTRE activité approuvée sur ce créneau.
//   action = affecter  : ADMINISTRATION. Remplace la salle d'une demande en attente
//                        (confirmer = true pour la confirmer dans la foulée).
//   action = suggerer  : ADMINISTRATION. Propose une autre salle : le club est notifié,
//                        la demande reste en attente.
require __DIR__ . '/../src/salles_lib.php';
$u = require_role('ADMINISTRATION', 'ADE');
$d = corps_poste();
$estAdmin = in_array('ADMINISTRATION', $u['roles'], true);

$action = $d['action'] ?? '';
if (!in_array($action, ['confirmer', 'refuser', 'affecter', 'suggerer'], true)) {
    repondre(['ok' => false, 'error' => 'Action inconnue.'], 422);
}
if ($action !== 'refuser' && !$estAdmin) {
    repondre(['ok' => false, 'error' => 'Seule l’Administration peut confirmer, affecter ou suggérer une salle.'], 403);
}

$idA = (int)($d['id_activite'] ?? 0);
$idS = (int)($d['id_salle'] ?? 0);
$date = (string)($d['date'] ?? '');
$debut = (string)($d['debut'] ?? '');
$idN = (int)($d['id_salle_nouvelle'] ?? 0);
if (in_array($action, ['affecter', 'suggerer'], true) && ($idN <= 0 || $idN === $idS)) {
    repondre(['ok' => false, 'error' => 'Indiquez une autre salle.'], 422);
}
$cle = [$idA, $idS, $date, $debut];
$ou = 'id_activite = ? AND id_salle = ? AND date_reservation = ? AND heure_debut_res = ?';

// Une autre activité APPROUVÉE occupe-t-elle déjà la salle sur ce créneau ?
function salle_prise(PDO $pdo, int $salle, string $date, string $de, string $a, int $sauf): bool
{
    $st = $pdo->prepare("SELECT 1 FROM Reserver WHERE id_salle = ? AND date_reservation = ?
                           AND statut_reservation = 'CONFIRMEE' AND id_activite <> ?
                           AND heure_debut_res < ? AND heure_fin_res > ? LIMIT 1 FOR UPDATE");
    $st->execute([$salle, $date, $sauf, $a, $de]);
    return (bool)$st->fetchColumn();
}

// Prévient les présidents et vice-présidents des clubs organisateurs
function notifier_clubs(PDO $pdo, int $idActivite, string $message): void
{
    $st = $pdo->prepare(
        "SELECT DISTINCT e.id_personne
           FROM Organiser o
           JOIN Diriger_club dc ON dc.id_club = o.id_club
                AND dc.poste IN ('Président', 'Vice-président')
                AND dc.date_debut_poste <= CURDATE()
                AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())
           JOIN Etudiant e ON e.id_etudiant = dc.id_etudiant
          WHERE o.reponse = 'ACCEPTEE' AND o.id_activite = ?"
    );
    $st->execute([$idActivite]);
    $ins = $pdo->prepare("INSERT INTO Notification (id_personne, id_activite, type, message, lu, date_creation)
                          VALUES (?, ?, 'workflow', ?, 0, NOW())");
    foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $idPersonne) {
        $ins->execute([(int)$idPersonne, $idActivite, mb_substr($message, 0, 255)]);
    }
}

function infos_salle(PDO $pdo, int $id): ?array
{
    $st = $pdo->prepare('SELECT id_salle, code, capacite, disponible FROM Salle WHERE id_salle = ?');
    $st->execute([$id]);
    return $st->fetch() ?: null;
}

$pdo = db();
$pdo->beginTransaction();
$erreur = null;
$code = 409;
$resultat = [];
try {
    // Verrous dans un ordre fixe (id croissant) pour éviter les interblocages
    foreach (array_unique(array_filter([$idS, $idN])) as $sid) {
        $pdo->prepare('SELECT id_salle FROM Salle WHERE id_salle = ? FOR UPDATE')->execute([$sid]);
    }
    $st = $pdo->prepare("SELECT * FROM Reserver WHERE $ou AND statut_reservation = 'EN_ATTENTE' FOR UPDATE");
    $st->execute($cle);
    $r = $st->fetch();
    if (!$r) {
        $erreur = 'Demande introuvable ou déjà traitée.';
    }

    if (!$erreur && $action === 'confirmer') {
        $salle = infos_salle($pdo, $idS);
        if (!$salle || !$salle['disponible']) {
            $erreur = 'Salle indisponible.';
        } elseif (salle_prise($pdo, $idS, $date, $r['heure_debut_res'], $r['heure_fin_res'], 0)) {
            $erreur = 'La salle est déjà prise sur ce créneau.';
        } elseif ($mb = salle_bloquee($pdo, $idS, $date, $r['heure_debut_res'], $r['heure_fin_res'])) {
            $erreur = "La salle est bloquée sur ce créneau ($mb).";
        } else {
            $pdo->prepare("UPDATE Reserver SET statut_reservation = 'CONFIRMEE' WHERE $ou")->execute($cle);
            $resultat = ['statut' => 'CONFIRMEE'];
        }
    }

    if (!$erreur && $action === 'refuser') {
        if (!$estAdmin && !salle_prise($pdo, $idS, $date, $r['heure_debut_res'], $r['heure_fin_res'], $idA)) {
            $erreur = 'L’ADE ne peut refuser une salle que si elle est déjà prise par une activité approuvée.';
            $code = 403;
        } else {
            $pdo->prepare("UPDATE Reserver SET statut_reservation = 'ANNULEE' WHERE $ou")->execute($cle);
            $resultat = ['statut' => 'ANNULEE'];
            $ancienne = infos_salle($pdo, $idS);
            $titre = (string)$pdo->query('SELECT titre FROM Activite WHERE id_activite = ' . $idA)->fetchColumn();
            notifier_clubs($pdo, $idA, 'La salle ' . ($ancienne['code'] ?? '') . ' n’a pas pu vous être attribuée pour « ' . $titre . ' » le ' . $date . '. Demandez une autre salle.');
        }
    }

    if (!$erreur && in_array($action, ['affecter', 'suggerer'], true)) {
        $nouvelle = infos_salle($pdo, $idN);
        $ancienne = infos_salle($pdo, $idS);
        $st = $pdo->prepare('SELECT titre, nb_participants_prevus FROM Activite WHERE id_activite = ?');
        $st->execute([$idA]);
        $act = $st->fetch();
        if (!$nouvelle || !$nouvelle['disponible']) {
            $erreur = 'La salle proposée est indisponible.';
            $code = 422;
        } elseif ($act && $act['nb_participants_prevus'] !== null && (int)$nouvelle['capacite'] < (int)$act['nb_participants_prevus']) {
            $erreur = 'La salle proposée est trop petite pour l’effectif prévu.';
            $code = 422;
        } elseif ($mb = salle_bloquee($pdo, $idN, $date, $r['heure_debut_res'], $r['heure_fin_res'])) {
            $erreur = "La salle est bloquée sur ce créneau ($mb).";
        } elseif (salle_prise($pdo, $idN, $date, $r['heure_debut_res'], $r['heure_fin_res'], 0)) {
            $erreur = 'La salle proposée est déjà prise sur ce créneau.';
        } else {
            $note = trim((string)($d['message'] ?? ''));
            if ($action === 'affecter') {
                $statut = !empty($d['confirmer']) ? 'CONFIRMEE' : 'EN_ATTENTE';
                try {
                    $pdo->prepare("UPDATE Reserver SET id_salle = ?, statut_reservation = ? WHERE $ou")
                        ->execute([$idN, $statut, ...$cle]);
                } catch (PDOException $ex) {
                    if ($ex->getCode() !== '23000') {
                        throw $ex;
                    }
                    $erreur = 'Une demande identique existe déjà dans cette salle.';
                }
                if (!$erreur) {
                    $resultat = ['statut' => $statut, 'id_salle' => $idN];
                    notifier_clubs($pdo, $idA, 'Salle modifiée pour « ' . $act['titre'] . ' » le ' . $date . ' : ' . $nouvelle['code']
                        . ' remplace ' . ($ancienne['code'] ?? '') . ($note !== '' ? ' - ' . $note : '') . '.');
                }
            } else {
                notifier_clubs($pdo, $idA, 'Salle suggérée pour « ' . $act['titre'] . ' » le ' . $date . ' : ' . $nouvelle['code']
                    . ' au lieu de ' . ($ancienne['code'] ?? '') . ($note !== '' ? ' - ' . $note : '') . '. Refaites une demande pour cette salle.');
                $resultat = ['statut' => 'EN_ATTENTE', 'suggestion' => $nouvelle['code']];
            }
        }
    }

    if ($erreur) {
        $pdo->rollBack();
    } else {
        $pdo->commit();
    }
} catch (Throwable $ex) {
    $pdo->rollBack();
    throw $ex;
}
if ($erreur) {
    repondre(['ok' => false, 'error' => $erreur], $code);
}
repondre(['ok' => true] + $resultat);
