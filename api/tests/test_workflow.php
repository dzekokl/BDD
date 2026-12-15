<?php
declare(strict_types=1);

/**
 * Tests automatisés du workflow de validation d'activité (Section 5).
 * Prérequis : schéma schema.sql + seed.sql importés dans la base configurée dans config.php.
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

$pdo = db();

// IDs issus de seed.sql :
// Personne 1 = Président (Club 1 CRENSET)
// Personne 2 = Vice-président (Club 2 CIIA)
// Personne 3 = Parrain 1 (Club 1)
// Personne 4 = Parrain 2 (Club 2)
// Personne 5 = Parrain 3 (Club 3)
// Personne 6 = ADE
// Personne 7 = RESP_ACTIVITES
// Personne 8 = RVE

$president = 1;
$vice      = 2;
$parrain1  = 3;
$parrain2  = 4;
$ade       = 6;
$resp      = 7;
$rve       = 8;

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

// Refus sans motif -> doit être refusé côté serveur
$rNoMotif = changerStatut($idA1, $parrain1, 'REFUSE', '', 1);
assert_true($rNoMotif['ok'] === false, 'Refus sans motif rejeté côté serveur');

// Parrain 1 accepte pour Club 1 -> reste EN_ATTENTE_PARRAINS
$rP1 = changerStatut($idA1, $parrain1, 'ACCEPTE', null, 1);
assert_true($rP1['ok'] === true && $rP1['nouveau_statut'] === 'EN_ATTENTE_PARRAINS', 'Parrain 1 accepte -> reste EN_ATTENTE_PARRAINS');

// Parrain 2 refuse pour Club 2 avec motif -> REFUSEE_PARRAIN
$rP2 = changerStatut($idA1, $parrain2, 'REFUSE', 'Période d\'examens incompatible.', 2);
assert_true($rP2['ok'] === true && $rP2['nouveau_statut'] === 'REFUSEE_PARRAIN', 'Parrain 2 refuse -> REFUSEE_PARRAIN');

$hist1 = getHistoriqueActivite($idA1);
$motifs = array_filter(array_column($hist1['historique'], 'motif_refus'));
assert_true(!empty($motifs) && in_array('Période d\'examens incompatible.', $motifs, true), 'Motif de refus visible dans l\'historique');

echo "\n=== Scénario 2 & 3 : 2 parrains acceptent, ADE accepte, papier non reçu puis reçu, Resp + RVE -> ACCEPTEE ===\n";
$res2 = creerActivite([
    'titre'              => 'Forum Entreprises ENSET (Test S2-S3)',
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

// Les 2 parrains acceptent
$okP1 = changerStatut($idA2, $parrain1, 'ACCEPTE', null, 1);
assert_true($okP1['ok'] === true && $okP1['nouveau_statut'] === 'EN_ATTENTE_PARRAINS', '1er parrain accepte -> toujours EN_ATTENTE_PARRAINS');
$okP2 = changerStatut($idA2, $parrain2, 'ACCEPTE', null, 2);
assert_true($okP2['ok'] === true && $okP2['nouveau_statut'] === 'EN_ATTENTE_ADE', '2e parrain accepte -> EN_ATTENTE_ADE');

// Scénario 4 (test mauvais rôle) : Le RVE essaie de valider à l'étape ADE
$badRole = changerStatut($idA2, $rve, 'ACCEPTE');
assert_true($badRole['ok'] === false, 'Tentative d\'un acteur au mauvais rôle (RVE à l\'étape ADE) refusée');

// ADE accepte -> génère Document et passe à EN_ATTENTE_PAPIER
$okAde = changerStatut($idA2, $ade, 'ACCEPTE');
assert_true($okAde['ok'] === true && $okAde['nouveau_statut'] === 'EN_ATTENTE_PAPIER' && !empty($okAde['document']), 'ADE accepte -> document généré et EN_ATTENTE_PAPIER');

// Papier non reçu -> Responsable essaie d'accepter -> REFUSÉ, reste EN_ATTENTE_PAPIER
$failPaper = changerStatut($idA2, $resp, 'ACCEPTE');
assert_true($failPaper['ok'] === false, 'Acceptation Responsable refusée tant que recu_papier = 0');

$stCheck = $pdo->prepare('SELECT statut FROM Activite WHERE id_activite = :id');
$stCheck->execute([':id' => $idA2]);
assert_true($stCheck->fetch()['statut'] === 'EN_ATTENTE_PAPIER', 'Statut reste EN_ATTENTE_PAPIER');

// Dépôt papier + Réception papier (recu_papier = 1)
$dep = enregistrerDepotPapier($idA2, $president);
assert_true($dep['ok'] === true, 'Dépôt papier enregistré');
$rec = enregistrerReceptionPapier($idA2, $resp, true);
assert_true($rec['ok'] === true && $rec['recu_papier'] === 1, 'Réception papier enregistrée (recu_papier = 1)');

// Responsable accepte -> EN_ATTENTE_RVE
$okResp = changerStatut($idA2, $resp, 'ACCEPTE');
assert_true($okResp['ok'] === true && $okResp['nouveau_statut'] === 'EN_ATTENTE_RVE', 'Responsable accepte -> EN_ATTENTE_RVE');

// RVE accepte -> ACCEPTEE
$okRve = changerStatut($idA2, $rve, 'ACCEPTE');
assert_true($okRve['ok'] === true && $okRve['nouveau_statut'] === 'ACCEPTEE', 'RVE accepte -> ACCEPTEE');

echo "\nTous les tests du workflow ont réussi !\n";
