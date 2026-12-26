<?php
declare(strict_types=1);

/**
 * Tests automatisés du workflow :
 * Président/Vice -> Parrain (1 club/parrain) -> ADE (génère fiche) -> Administration (reçoit & valide) -> RVE (décision finale si toutes phases valides).
 * Exécution : php api/tests/test_workflow.php
 */

require_once __DIR__ . '/../src/workflow.php';

function assert_true(bool $cond, string $label): void
{
    if ($cond) {
        echo "[PASS] {$label}\n";
    } else {
        echo "[FAIL] {$label}\n";
        exit(1);
    }
}

$president = 1;
$parrain1  = 3;
$parrain2  = 4;
$ade       = 6;
$rve       = 7;
$admin     = 8;

echo "=== Scénario 1 : Activité à 2 clubs, un parrain refuse -> REFUSEE_PARRAIN ===\n";
$res1 = creerActivite([
    'titre'              => 'Hackathon IA & Robotique (Test S1)',
    'type'               => 'Compétition',
    'description'        => 'Co-organisation CRENSET + CIIA',
    'date_debut'         => '2026-05-10',
    'date_fin'           => '2026-05-10',
    'heure_debut'        => '09:00:00',
    'heure_fin'          => '18:00:00',
    'budget_prevu'       => 5000,
    'clubs'              => [1, 2],
    'id_club_initiateur' => 1,
    'salles'             => [1],
], $president);
assert_true($res1['ok'] === true, 'Création activité S1 réussie');
$idA1 = (int)$res1['id_activite'];

$rNoMotif = changerStatut($idA1, $parrain1, 'REFUSE', '', 1);
assert_true($rNoMotif['ok'] === false, 'Refus sans motif rejeté côté serveur');

$rP1 = changerStatut($idA1, $parrain1, 'ACCEPTE', null, 1);
assert_true($rP1['ok'] === true && $rP1['nouveau_statut'] === 'EN_ATTENTE_PARRAINS', 'Parrain 1 accepte -> reste EN_ATTENTE_PARRAINS');

$rP2 = changerStatut($idA1, $parrain2, 'REFUSE', 'Période d\'examens incompatible.', 2);
assert_true($rP2['ok'] === true && $rP2['nouveau_statut'] === 'REFUSEE_PARRAIN', 'Parrain 2 refuse -> REFUSEE_PARRAIN');

echo "\n=== Scénario 2 : 2 parrains OK -> ADE génère la fiche -> EN_ATTENTE_ADMINISTRATION -> Administration valide -> EN_ATTENTE_RVE -> RVE confirme ACCEPTEE ===\n";
$res2 = creerActivite([
    'titre'              => 'Forum Entreprises ENSET (Test S2)',
    'type'               => 'Forum',
    'description'        => 'Co-organisation CRENSET + CIIA',
    'date_debut'         => '2026-06-15',
    'date_fin'           => '2026-06-15',
    'heure_debut'        => '09:00:00',
    'heure_fin'          => '17:00:00',
    'budget_prevu'       => 8000,
    'clubs'              => [1, 2],
    'id_club_initiateur' => 1,
    'salles'             => [2],
], $president);
assert_true($res2['ok'] === true, 'Création activité S2 réussie');
$idA2 = (int)$res2['id_activite'];

$okP1 = changerStatut($idA2, $parrain1, 'ACCEPTE', null, 1);
assert_true($okP1['ok'] === true && $okP1['nouveau_statut'] === 'EN_ATTENTE_PARRAINS', '1er parrain accepte -> toujours EN_ATTENTE_PARRAINS');

$okP2 = changerStatut($idA2, $parrain2, 'ACCEPTE', null, 2);
assert_true($okP2['ok'] === true && $okP2['nouveau_statut'] === 'EN_ATTENTE_ADE', '2e parrain accepte -> EN_ATTENTE_ADE');

$badRole = changerStatut($idA2, $rve, 'ACCEPTE');
assert_true($badRole['ok'] === false, 'Tentative RVE à l\'étape ADE refusée');

$okAde = changerStatut($idA2, $ade, 'ACCEPTE');
assert_true($okAde['ok'] === true && $okAde['nouveau_statut'] === 'EN_ATTENTE_ADMINISTRATION' && !empty($okAde['document']), 'ADE accepte -> document généré et EN_ATTENTE_ADMINISTRATION');

$badRveAtAdmin = changerStatut($idA2, $rve, 'ACCEPTE');
assert_true($badRveAtAdmin['ok'] === false, 'Tentative RVE avant validation Administration refusée');

$badAdminNoDoc = changerStatut($idA2, $admin, 'ACCEPTE');
assert_true($badAdminNoDoc['ok'] === false, 'Administration ne peut pas accepter sans avoir reçu le document (demande reste en attente)');

$stStatutAttente = db()->prepare("SELECT statut FROM Activite WHERE id_activite = :a");
$stStatutAttente->execute([':a' => $idA2]);
assert_true($stStatutAttente->fetch()['statut'] === 'EN_ATTENTE_ADMINISTRATION', 'Statut reste EN_ATTENTE_ADMINISTRATION tant que document non reçu');

$recDoc = enregistrerReceptionPapier($idA2, $admin, true);
assert_true($recDoc['ok'] === true && (int)$recDoc['recu_papier'] === 1, 'Administration confirme la réception du document ADE');

$okAdmin = changerStatut($idA2, $admin, 'ACCEPTE');
assert_true($okAdmin['ok'] === true && $okAdmin['nouveau_statut'] === 'EN_ATTENTE_RVE', 'Administration valide après réception du document -> EN_ATTENTE_RVE');

// Vérifier que Document a bien enregistré la réception par Administration
$stDocCheck = db()->prepare("SELECT recu_papier, id_personnel_recepteur FROM Document WHERE id_activite = :a AND type = 'FICHE_ACTIVITE'");
$stDocCheck->execute([':a' => $idA2]);
$docRow = $stDocCheck->fetch();
assert_true($docRow && (int)$docRow['recu_papier'] === 1 && (int)$docRow['id_personnel_recepteur'] === 3, 'Document marqué reçu par Administration');

$okRve = changerStatut($idA2, $rve, 'ACCEPTE');
assert_true($okRve['ok'] === true && $okRve['nouveau_statut'] === 'ACCEPTEE', 'RVE accepte (toutes phases précédentes valides) -> ACCEPTEE (point final)');

echo "\n=== Scénario 3 : Refus par Administration -> REFUSEE_ADMINISTRATION et salle annulée ===\n";
$res3 = creerActivite([
    'titre'              => 'Atelier Sécurité (Test S3)',
    'type'               => 'Atelier',
    'description'        => 'Atelier CRENSET',
    'date_debut'         => '2026-07-01',
    'date_fin'           => '2026-07-01',
    'heure_debut'        => '10:00:00',
    'heure_fin'          => '12:00:00',
    'budget_prevu'       => 1000,
    'clubs'              => [1],
    'id_club_initiateur' => 1,
    'salles'             => [3],
], $president);
assert_true($res3['ok'] === true, 'Création activité S3 réussie');
$idA3 = (int)$res3['id_activite'];
assert_true(changerStatut($idA3, $parrain1, 'ACCEPTE', null, 1)['nouveau_statut'] === 'EN_ATTENTE_ADE', 'Parrain 1 accepte S3');
assert_true(changerStatut($idA3, $ade, 'ACCEPTE')['nouveau_statut'] === 'EN_ATTENTE_ADMINISTRATION', 'ADE accepte S3 -> EN_ATTENTE_ADMINISTRATION');
$refAdmin = changerStatut($idA3, $admin, 'REFUSE', 'Dossier administratif incomplet.');
assert_true($refAdmin['ok'] === true && $refAdmin['nouveau_statut'] === 'REFUSEE_ADMINISTRATION', 'Administration refuse S3 -> REFUSEE_ADMINISTRATION');

$stResCheck = db()->prepare("SELECT statut_reservation FROM Reserver WHERE id_activite = :a");
$stResCheck->execute([':a' => $idA3]);
$resRow = $stResCheck->fetch();
assert_true($resRow && $resRow['statut_reservation'] === 'ANNULEE', 'Réservation de salle annulée suite au refus Administration');

echo "\nTous les tests du workflow (avec entité Administration) ont réussi !\n";
