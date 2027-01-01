<?php
declare(strict_types=1);

/**
 * Tests automatisés du circuit de validation :
 *   Club -> Parrain(s) -> ADE -> Responsable VE -> Vice-Direction -> SG (seulement si logistique requise) -> ACCEPTEE
 *   ADE (événement propre) -> Responsable VE -> Vice-Direction -> SG (si logistique) -> ACCEPTEE
 * Les salles sont confirmées à l'acceptation finale.
 * Exécution : php api/tests/test_workflow.php   (base fraîchement importée depuis api/sql/schema.sql)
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

function personne(string $email): int
{
    $st = db()->prepare('SELECT id_personne FROM Personne WHERE email = ?');
    $st->execute([$email . '@enset-media.ac.ma']);
    return (int)$st->fetchColumn();
}
function parrainDuClub(int $idClub): int
{
    $st = db()->prepare('SELECT pa.id_personne FROM Parrainer pr JOIN Parrain pa ON pa.id_parrain = pr.id_parrain
                         WHERE pr.id_club = ? AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE()) LIMIT 1');
    $st->execute([$idClub]);
    return (int)$st->fetchColumn();
}
function statut(int $id): string
{
    $st = db()->prepare('SELECT statut FROM Activite WHERE id_activite = ?');
    $st->execute([$id]);
    return (string)$st->fetchColumn();
}
function statutsSalles(int $id): array
{
    $st = db()->prepare('SELECT statut_reservation FROM Reserver WHERE id_activite = ? ORDER BY id_salle');
    $st->execute([$id]);
    return array_column($st->fetchAll(), 'statut_reservation');
}
function jour(int $n): string
{
    return date('Y-m-d', strtotime("+{$n} days"));
}
function activiteClub(string $titre, array $clubs, array $salles, int $dans, bool $logi, int $president, string $hd = '09:00:00', string $hf = '12:00:00'): int
{
    $r = creerActivite([
        'titre' => $titre, 'type' => 'Atelier', 'description' => 'Activité de test du circuit de validation.',
        'date_debut' => jour($dans), 'date_fin' => jour($dans), 'heure_debut' => $hd, 'heure_fin' => $hf,
        'budget_prevu' => 1000, 'clubs' => $clubs, 'id_club_initiateur' => $clubs[0], 'salles' => $salles,
        'logistique_requise' => $logi ? 1 : 0, 'logistique_detail' => $logi ? 'Sonorisation' : null,
    ], $president);
    assert_true($r['ok'] === true, "Création « {$titre} »");
    return (int)$r['id_activite'];
}

$president = personne('y.bennani');
$ade = personne('ade');
$admin = personne('admin');
$sg = personne('sg');
$rve = personne('rve');
$parrain1 = parrainDuClub(1);
$parrain2 = parrainDuClub(2);
assert_true($president && $ade && $admin && $sg && $rve && $parrain1 && $parrain2, 'Comptes de démonstration trouvés');

echo "\n=== S1 : un parrain refuse -> REFUSEE_PARRAIN ===\n";
$a1 = activiteClub('S1 refus parrain', [1, 2], [2], 60, false, $president);
assert_true(changerStatut($a1, $parrain1, 'REFUSE', '', 1)['ok'] === false, 'Refus sans motif rejeté');
assert_true(changerStatut($a1, $parrain1, 'ACCEPTE', null, 1)['nouveau_statut'] === 'EN_ATTENTE_PARRAINS', 'Parrain 1 accepte -> attend le parrain 2');
assert_true(changerStatut($a1, $parrain2, 'REFUSE', 'Période d\'examens.', 2)['nouveau_statut'] === 'REFUSEE_PARRAIN', 'Parrain 2 refuse -> REFUSEE_PARRAIN');

echo "\n=== S2 : sans logistique : Parrains -> ADE -> Vice-Direction -> Responsable VE -> ACCEPTEE (SG hors circuit) ===\n";
$a2 = activiteClub('S2 sans logistique', [1, 2], [2], 61, false, $president);
changerStatut($a2, $parrain1, 'ACCEPTE', null, 1);
assert_true(changerStatut($a2, $parrain2, 'ACCEPTE', null, 2)['nouveau_statut'] === 'EN_ATTENTE_ADE', 'Deux parrains -> EN_ATTENTE_ADE');
assert_true(changerStatut($a2, $admin, 'ACCEPTE')['ok'] === false, 'L\'Administration ne peut pas agir à l\'étape ADE');
assert_true(changerStatut($a2, $rve, 'ACCEPTE')['ok'] === false, 'La Responsable VE ne peut pas agir à l\'étape ADE');
$r = changerStatut($a2, $ade, 'ACCEPTE');
assert_true($r['ok'] && $r['nouveau_statut'] === 'EN_ATTENTE_ADMINISTRATION' && !empty($r['document']), 'ADE accepte -> fiche générée, EN_ATTENTE_ADMINISTRATION');
assert_true(statutsSalles($a2) === ['EN_ATTENTE'], 'L\'ADE ne confirme pas la salle (reste EN_ATTENTE)');
assert_true(changerStatut($a2, $rve, 'ACCEPTE')['ok'] === false, 'La Responsable VE ne peut pas court-circuiter la Vice-Direction');
assert_true(changerStatut($a2, $ade, 'ACCEPTE')['ok'] === false, 'L\'ADE ne peut pas décider à l\'étape Vice-Direction');
assert_true(changerStatut($a2, $sg, 'ACCEPTE')['ok'] === false, 'Le SG ne peut pas agir à l\'étape Administration');
$r = changerStatut($a2, $admin, 'ACCEPTE');
assert_true($r['ok'] && $r['nouveau_statut'] === 'EN_ATTENTE_RESPONSABLE', 'Administration accepte -> EN_ATTENTE_RESPONSABLE');
assert_true(statutsSalles($a2) === ['CONFIRMEE'], 'Salle confirmée par la Vice-Direction');
assert_true(changerStatut($a2, $admin, 'ACCEPTE')['ok'] === false, 'La Vice-Direction ne peut pas décider à l\'étape Responsable VE');
assert_true(changerStatut($a2, $rve, 'REFUSE', '')['ok'] === false, 'Refus de la Responsable VE sans motif rejeté');
$r = changerStatut($a2, $rve, 'ACCEPTE');
assert_true($r['ok'] && $r['nouveau_statut'] === 'ACCEPTEE', 'Responsable VE accepte, sans logistique -> ACCEPTEE directement');

function nbNotifs(int $personne, int $activite): int
{
    $st = db()->prepare('SELECT COUNT(*) FROM Notification WHERE id_personne = ? AND id_activite = ?');
    $st->execute([$personne, $activite]);
    return (int)$st->fetchColumn();
}
assert_true(nbNotifs($parrain1, $a2) >= 1 && nbNotifs($ade, $a2) >= 1 && nbNotifs($admin, $a2) >= 1 && nbNotifs($rve, $a2) >= 1, 'Chaque acteur suivant est notifié (parrain, ADE, Administration, Responsable VE)');
assert_true(nbNotifs($president, $a2) >= 3, 'Le président du club est tenu informé à chaque étape');
assert_true(nbNotifs($sg, $a2) === 0, 'Le SG n\'est pas notifié sans logistique');

echo "\n=== S3 : avec logistique : Administration -> Responsable VE -> SG -> ACCEPTEE ===\n";
$a3 = activiteClub('S3 avec logistique', [1], [3], 62, true, $president);
changerStatut($a3, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a3, $ade, 'ACCEPTE');
changerStatut($a3, $admin, 'ACCEPTE');
assert_true(statut($a3) === 'EN_ATTENTE_RESPONSABLE', 'Logistique requise : la Responsable VE décide avant le SG');
assert_true(changerStatut($a3, $sg, 'ACCEPTE')['ok'] === false, 'Le SG ne peut pas agir avant la Responsable VE');
$r = changerStatut($a3, $rve, 'ACCEPTE');
assert_true($r['ok'] && $r['nouveau_statut'] === 'EN_ATTENTE_SG', 'Responsable VE accepte, logistique requise -> EN_ATTENTE_SG');
assert_true(changerStatut($a3, $rve, 'ACCEPTE')['ok'] === false, 'La Responsable VE ne peut pas décider à la place du SG');
assert_true(changerStatut($a3, $sg, 'REFUSE', '')['ok'] === false, 'Refus SG sans motif rejeté');
$r = changerStatut($a3, $sg, 'ACCEPTE');
assert_true($r['ok'] && $r['nouveau_statut'] === 'ACCEPTEE', 'SG vise -> ACCEPTEE');
assert_true(statutsSalles($a3) === ['CONFIRMEE'], 'Salle confirmée');

echo "\n=== S4 : refus SG, Responsable VE et Administration annulent les salles ===\n";
$a4 = activiteClub('S4 refus SG', [1], [4], 63, true, $president);
changerStatut($a4, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a4, $ade, 'ACCEPTE');
changerStatut($a4, $admin, 'ACCEPTE');
changerStatut($a4, $rve, 'ACCEPTE');
$r = changerStatut($a4, $sg, 'REFUSE', 'Moyens logistiques indisponibles.');
assert_true($r['ok'] && $r['nouveau_statut'] === 'REFUSEE_SG' && statutsSalles($a4) === ['ANNULEE'], 'SG refuse -> REFUSEE_SG, salle annulée');
$a5 = activiteClub('S4 refus administration', [1], [5], 64, false, $president);
changerStatut($a5, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a5, $ade, 'ACCEPTE');
$r = changerStatut($a5, $admin, 'REFUSE', 'Dossier incomplet.');
assert_true($r['ok'] && $r['nouveau_statut'] === 'REFUSEE_ADMINISTRATION' && statutsSalles($a5) === ['ANNULEE'], 'Administration refuse -> salle annulée');

echo "\n=== S5 : conflit de salle à la confirmation par la Vice-Direction ===\n";
$a6 = activiteClub('S5 occupe la salle', [1], [1], 65, false, $president, '09:00:00', '12:00:00');
changerStatut($a6, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a6, $ade, 'ACCEPTE');
assert_true(changerStatut($a6, $admin, 'ACCEPTE')['nouveau_statut'] === 'EN_ATTENTE_RESPONSABLE', 'Première activité acceptée, salle 1 confirmée');
$a7 = activiteClub('S5 meme salle', [1], [1], 65, false, $president, '10:00:00', '11:00:00');
changerStatut($a7, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a7, $ade, 'ACCEPTE');
$r = changerStatut($a7, $admin, 'ACCEPTE');
assert_true($r['ok'] === false && str_contains($r['error'], 'Conflit'), 'Conflit de salle : l\'acceptation par la Vice-Direction est bloquée');
assert_true(statut($a7) === 'EN_ATTENTE_ADMINISTRATION', 'Le statut reste EN_ATTENTE_ADMINISTRATION (transaction annulée)');

echo "\n=== S6 : événement organisé par l'ADE ===\n";
$r = creerActivite([
    'titre' => 'S6 événement ADE', 'type' => 'Journée', 'description' => 'Événement organisé par le bureau de l\'ADE.',
    'date_debut' => jour(70), 'date_fin' => jour(70), 'heure_debut' => '09:00:00', 'heure_fin' => '16:00:00',
    'budget_prevu' => 2000, 'salles' => [4], 'logistique_requise' => 0,
], $ade);
assert_true($r['ok'] && $r['statut'] === 'EN_ATTENTE_ADMINISTRATION' && !empty($r['document']), 'ADE crée un événement -> directement EN_ATTENTE_ADMINISTRATION avec fiche');
$e1 = (int)$r['id_activite'];
$st = db()->prepare('SELECT organisateur_type, id_etudiant_createur, id_personnel_createur FROM Activite WHERE id_activite = ?');
$st->execute([$e1]);
$row = $st->fetch();
assert_true($row['organisateur_type'] === 'ADE' && $row['id_etudiant_createur'] === null && (int)$row['id_personnel_createur'] === 1, 'Événement marqué ADE, sans étudiant créateur');
$n = db()->prepare('SELECT COUNT(*) FROM Organiser WHERE id_activite = ?');
$n->execute([$e1]);
assert_true((int)$n->fetchColumn() === 0, 'Aucun club ni parrain pour un événement ADE');
assert_true(changerStatut($e1, $ade, 'ACCEPTE')['ok'] === false, 'L\'ADE ne valide pas son propre événement');
assert_true(changerStatut($e1, $rve, 'ACCEPTE')['ok'] === false, 'Événement ADE : la Responsable VE attend la Vice-Direction');
assert_true(changerStatut($e1, $admin, 'ACCEPTE')['nouveau_statut'] === 'EN_ATTENTE_RESPONSABLE', 'Événement ADE : Vice-Direction -> Responsable VE');
$r = changerStatut($e1, $rve, 'ACCEPTE');
assert_true($r['ok'] && $r['nouveau_statut'] === 'ACCEPTEE' && statutsSalles($e1) === ['CONFIRMEE'], 'Responsable VE accepte -> ACCEPTEE, salle confirmée');

$r = creerActivite([
    'titre' => 'S6 événement ADE logistique', 'type' => 'Gala', 'description' => 'Gala organisé par l\'ADE.',
    'date_debut' => jour(71), 'date_fin' => jour(71), 'heure_debut' => '18:00:00', 'heure_fin' => '22:00:00',
    'budget_prevu' => 9000, 'salles' => [4], 'logistique_requise' => 1, 'logistique_detail' => 'Traiteur et sécurité',
], $ade);
$e2 = (int)$r['id_activite'];
changerStatut($e2, $admin, 'ACCEPTE');
assert_true(changerStatut($e2, $rve, 'ACCEPTE')['nouveau_statut'] === 'EN_ATTENTE_SG', 'Événement ADE avec logistique -> EN_ATTENTE_SG');
assert_true(changerStatut($e2, $sg, 'ACCEPTE')['nouveau_statut'] === 'ACCEPTEE', 'SG vise l\'événement ADE -> ACCEPTEE');
assert_true(creerActivite(['titre' => 'x', 'type' => 'x', 'date_debut' => jour(80)], $admin)['ok'] === false, 'L\'Administration ne peut pas créer d\'activité');

echo "\n=== S6b : plafond de l'enveloppe de subvention ADE ===\n";
$a9 = activiteClub('S6b subvention', [1, 2], [], 75, false, $president);
changerStatut($a9, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a9, $parrain2, 'ACCEPTE', null, 2);
$r = changerStatut($a9, $ade, 'ACCEPTE', null, null, ['subvention' => 99999999, 'materiel' => '']);
assert_true($r['ok'] === false && statut($a9) === 'EN_ATTENTE_ADE', 'Subvention au-dessus de l\'enveloppe refusée, statut inchangé');
$r = changerStatut($a9, $ade, 'ACCEPTE', null, null, ['subvention' => 500, 'materiel' => 'Tables']);
assert_true($r['ok'] && statut($a9) === 'EN_ATTENTE_ADMINISTRATION', 'Subvention dans l\'enveloppe acceptée');
$q = db()->prepare('SELECT subvention_accordee, materiel_ade FROM Activite WHERE id_activite = ?'); $q->execute([$a9]);
$row = $q->fetch();
assert_true((float)$row['subvention_accordee'] === 500.0 && $row['materiel_ade'] === 'Tables', 'Subvention et matériel enregistrés');

echo "\n=== S7 : ce que chaque rôle voit ===\n";
$ids = static fn(int $p): array => array_map(static fn($a) => (int)$a['id_activite'], listerActivitesPourActeur(load_actor_by_personne_id($p)));
$a8 = activiteClub('S7 en attente SG', [1], [], 66, true, $president);
changerStatut($a8, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a8, $ade, 'ACCEPTE');
changerStatut($a8, $admin, 'ACCEPTE');
changerStatut($a8, $rve, 'ACCEPTE');
assert_true(in_array($a8, $ids($sg), true), 'Le SG voit l\'activité en attente de son visa');
assert_true(!in_array($a1, $ids($sg), true) && !in_array($a2, $ids($sg), true), 'Le SG ne voit pas les activités sans logistique');
assert_true(in_array($a8, $ids($admin), true) && in_array($e1, $ids($admin), true), 'L\'Administration suit toutes les activités passées par elle');
assert_true(in_array($e1, $ids($ade), true), 'L\'ADE voit ses propres événements');
assert_true(in_array($a8, $ids($rve), true) && in_array($e1, $ids($rve), true), 'La Responsable VE voit les dossiers acceptés par la Vice-Direction');
assert_true(in_array($a1, $ids($rve), true), 'La Responsable VE a la vue d\'ensemble (archives et rapports), y compris les dossiers refusés avant elle');
$a10 = activiteClub('S7 boîte d\'activités', [1], [], 67, false, $president);
changerStatut($a10, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a10, $ade, 'ACCEPTE');
assert_true(in_array($a10, $ids($admin), true) && in_array($a10, $ids($rve), true), 'Un dossier chez la Vice-Direction apparaît dans les archives de la Responsable VE (lecture seule : sa décision n\'est possible qu\'après la Vice-Direction)');
changerStatut($a10, $admin, 'ACCEPTE');
assert_true(in_array($a10, $ids($rve), true), 'Une fois accepté par la Vice-Direction, il apparaît chez la Responsable VE');
$a11 = activiteClub('S8 refus responsable', [1], [5], 68, false, $president);
changerStatut($a11, $parrain1, 'ACCEPTE', null, 1);
changerStatut($a11, $ade, 'ACCEPTE');
changerStatut($a11, $admin, 'ACCEPTE');
$r = changerStatut($a11, $rve, 'REFUSE', 'Affiche non conforme au règlement.');
assert_true($r['ok'] && $r['nouveau_statut'] === 'REFUSEE_RESPONSABLE' && statutsSalles($a11) === ['ANNULEE'], 'Responsable VE refuse -> REFUSEE_RESPONSABLE, salle annulée');

echo "\nTous les tests du workflow ont réussi !\n";
