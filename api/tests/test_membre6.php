<?php
declare(strict_types=1);

/**
 * Tests automatisés du module 6 (documents, bilan, photos, archives, indicateurs).
 * Prérequis : api/sql/schema.sql (script unique avec données de démonstration) importé,
 *             api/config/config.php créé à partir de config.example.php.
 * Exécution : php api/tests/test_membre6.php
 * ATTENTION : ce test MODIFIE la base. Réimporter schema.sql avant de le relancer.
 */

require_once __DIR__ . '/../src/bilan.php';
require_once __DIR__ . '/../src/indicateurs.php';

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

// Comptes du jeu de démonstration (Personne.id_personne)
$presInfoIA = 18; // président du club Informatique & IA (club 2), organisateur de l'activité 10
$presRobo   = 1;  // président du club Robotique (club 1), NON organisateur de l'activité 10
$parrain1   = 3;  // parrain du club Robotique
$resp       = 7;  // responsable des activités
$rve        = 8;  // vice-directeur (RVE)

$ATELIER = 10;    // « Workshop Python » : ACCEPTEE, club 2

echo "=== Scénario 1 : affiches et versions ===\n";
$r1 = genererDocument($ATELIER, $presInfoIA, 'AFFICHE');
assert_true($r1['ok'] === true && $r1['document']['version'] === 1, 'Affiche v1 générée par le président du club organisateur');
$r2 = genererDocument($ATELIER, $presInfoIA, 'AFFICHE');
assert_true($r2['ok'] === true && $r2['document']['version'] === 2, 'Affiche v2 générée (nouvelle version)');
$docs = array_filter(listerDocumentsActivite($ATELIER), static fn($d) => $d['type'] === 'AFFICHE');
assert_true(count($docs) === 2, 'Les deux versions de l\'affiche restent consultables');
$last = array_values(array_filter($docs, static fn($d) => $d['derniere_version']));
assert_true(count($last) === 1 && (int)$last[0]['version'] === 2, 'Seule la v2 est marquée dernière version');
assert_true(is_file(m6_storage_dir() . '/affiche_10_v1.html') && is_file(m6_storage_dir() . '/affiche_10_v2.html'), 'Les deux fichiers existent sur le disque');
$rx = genererDocument($ATELIER, $presRobo, 'AFFICHE');
assert_true($rx['ok'] === false, 'Un président d\'un autre club ne peut pas générer l\'affiche');
$rx = genererDocument($ATELIER, $parrain1, 'AFFICHE');
assert_true($rx['ok'] === false, 'Un parrain ne peut pas générer l\'affiche');
$rx = genererDocument($ATELIER, $presInfoIA, 'BILAN');
assert_true($rx['ok'] === false, 'Pas de rapport de bilan tant qu\'aucun bilan n\'existe');

$d = m6_donnees_activite($ATELIER);
$html = m6_html_affiche($d);
assert_true(str_contains($html, 'Workshop Python') && str_contains($html, '@media print') && str_contains($html, 'display: none'), 'L\'affiche reprend le titre et masque les boutons à l\'impression');
$evil = doc_page('<script>x</script>', '<p>' . m6_esc('<script>alert(1)</script>') . '</p>', ['titre_page' => '<script>x</script>', 'reference' => '<b>r</b>']);
assert_true(!str_contains($evil, '<script>alert(1)</script>') && !str_contains($evil, '<title><script>') && !str_contains($evil, '<strong><b>r'), 'Les contenus sont échappés (pas d\'injection HTML)');
assert_true(substr_count($html, 'data:image/png;base64,') >= 2 && str_contains($html, 'logo-ade') === false && str_contains($html, 'lg-enset') && str_contains($html, 'lg-ade'), 'Les documents portent les logos ENSET et ADE (intégrés)');

echo "=== Scénario 2 : bilan, correction et clôture ===\n";
$base = [
    'id_activite' => $ATELIER, 'resume' => 'Atelier réussi, salle pleine et participants actifs.',
    'points_forts' => 'Bonne ambiance', 'difficultes' => 'Wifi lent',
    'nb_participants_reel' => 24, 'nb_invites' => 2, 'budget_reel' => 480.5,
];
$bad = enregistrerBilan(array_merge($base, ['nb_participants_reel' => -3, 'budget_reel' => '']), $presInfoIA);
assert_true($bad['ok'] === false && isset($bad['errors']['nb_participants_reel']) && isset($bad['errors']['budget_reel']), 'Valeurs invalides refusées avec les erreurs par champ');
$bad = enregistrerBilan($base, $presRobo);
assert_true($bad['ok'] === false, 'Un président d\'un autre club ne peut pas saisir le bilan');
$bad = enregistrerBilan(array_merge($base, ['id_activite' => 3]), $presInfoIA);
assert_true($bad['ok'] === false, 'Pas de bilan pour une activité non acceptée');

$ok = enregistrerBilan($base, $presInfoIA);
assert_true($ok['ok'] === true && $ok['cloturee'] === false, 'Bilan enregistré sans clôture');
$ok = enregistrerBilan(array_merge($base, ['nb_participants_reel' => 25, 'prix' => [['intitule' => 'Meilleur projet', 'rang' => 1, 'laureat' => 'Équipe A', 'montant' => 300]]]), $presInfoIA);
assert_true($ok['ok'] === true, 'Bilan corrigé (25 participants) + un prix');
$n = (int)$pdo->query('SELECT COUNT(*) AS n FROM Bilan WHERE id_activite = ' . $ATELIER)->fetch()['n'];
assert_true($n === 1, 'La correction met à jour l\'unique bilan (pas de doublon)');
$ok = enregistrerBilan(array_merge($base, ['nb_participants_reel' => 24, 'prix' => [['intitule' => 'Meilleur projet', 'rang' => 1, 'laureat' => 'Équipe A', 'montant' => 300]]]), $presInfoIA);
$b = $pdo->query('SELECT * FROM Bilan WHERE id_activite = ' . $ATELIER)->fetch();
assert_true((int)$b['nb_participants_reel'] === 24 && (float)$b['budget_reel'] === 480.5, 'Bilan final : 24 participants réels, 480,50 DH');
$nbBilanDocs = count(array_filter(listerDocumentsActivite($ATELIER), static fn($d) => $d['type'] === 'BILAN'));
assert_true($nbBilanDocs === 3, 'Chaque enregistrement conserve une version du rapport de bilan (3 versions)');

$avant = (int)$pdo->query("SELECT COUNT(*) AS n FROM Validation WHERE id_activite = {$ATELIER}")->fetch()['n'];
$cl = enregistrerBilan(array_merge($base, ['cloturer' => true]), $presInfoIA);
assert_true($cl['ok'] === true && $cl['cloturee'] === true, 'Clôture réussie');
$statut = $pdo->query("SELECT statut FROM Activite WHERE id_activite = {$ATELIER}")->fetch()['statut'];
assert_true($statut === 'CLOTUREE', 'Le statut passe à CLOTUREE');
$cl2 = enregistrerBilan(array_merge($base, ['cloturer' => true]), $presInfoIA);
assert_true($cl2['ok'] === false && str_contains((string)$cl2['error'], 'clôturé'), 'Bilan clôturé verrouillé : toute modification est refusée');
$apres = (int)$pdo->query("SELECT COUNT(*) AS n FROM Validation WHERE id_activite = {$ATELIER}")->fetch()['n'];
assert_true($apres === $avant + 1, 'Une double clôture ne produit qu\'un seul changement de statut tracé');
$notif = (int)$pdo->query("SELECT COUNT(*) AS n FROM Notification WHERE id_activite = {$ATELIER} AND type = 'bilan'")->fetch()['n'];
assert_true($notif >= 2, 'Le responsable et la vie étudiante sont notifiés');

$vue = getBilanActivite($ATELIER, load_actor_by_personne_id($resp));
assert_true($vue['ok'] === true && $vue['bilan'] !== null && count($vue['prix']) === 1 && $vue['peut_modifier'] === false, 'Lecture du bilan par le responsable (lecture seule)');
$vue = getBilanActivite($ATELIER, load_actor_by_personne_id($presRobo));
assert_true($vue['ok'] === false, 'Un président d\'un autre club ne voit pas ce bilan');

echo "=== Scénario 3 : photos ===\n";
$png = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==');
$tmp = sys_get_temp_dir() . '/m6_test.png';
file_put_contents($tmp, $png);
$p = ajouterPhoto($ATELIER, $presInfoIA, $tmp, 'Vue de la salle', false);
assert_true($p['ok'] === false, 'Bilan clôturé : aucune photo ne peut plus être ajoutée');
assert_true(rouvrirBilan($ATELIER, $presInfoIA, 'Correction demandée par le club')['ok'] === false, 'Un président ne peut pas rouvrir un bilan clôturé');
assert_true(rouvrirBilan($ATELIER, 7, 'court')['ok'] === false, 'La réouverture exige un motif d\'au moins 10 caractères');
assert_true(rouvrirBilan($ATELIER, 7, 'Photos oubliées par le club, réouverture exceptionnelle.')['ok'] === true, 'La Responsable VE rouvre le bilan (motif tracé)');
$p = ajouterPhoto($ATELIER, $presInfoIA, $tmp, 'Vue de la salle', false);
assert_true($p['ok'] === true, 'Photo PNG ajoutée');
$fake = sys_get_temp_dir() . '/m6_fake.png';
file_put_contents($fake, '<?php echo "pwned"; ?>');
$pf = ajouterPhoto($ATELIER, $presInfoIA, $fake, null, false);
assert_true($pf['ok'] === false, 'Un faux fichier .png (contenu PHP) est refusé');
$pf = ajouterPhoto($ATELIER, $presRobo, $tmp, null, false);
assert_true($pf['ok'] === false, 'Photo refusée pour un président d\'un autre club');
$ch = cheminPhoto($p['id_photo'], load_actor_by_personne_id($rve));
assert_true($ch['ok'] === true && $ch['mime'] === 'image/png', 'Le RVE peut consulter la photo');
$ch = cheminPhoto($p['id_photo'], load_actor_by_personne_id($presRobo));
assert_true($ch['ok'] === false && $ch['status'] === 403, 'Autre club : accès à la photo refusé');
$del = supprimerPhoto($p['id_photo'], $presInfoIA);
assert_true($del['ok'] === true && !isset(cheminPhoto($p['id_photo'], load_actor_by_personne_id($rve))['path']), 'Photo supprimée');
assert_true(enregistrerBilan(array_merge($base, ['cloturer' => true]), $presInfoIA)['ok'] === true, 'Bilan clôturé de nouveau après correction');

echo "=== Scénario 4 : archives et indicateurs ===\n";
$rveActor = load_actor_by_personne_id($rve);
$arch = listerArchives($rveActor);
$ids = array_map('intval', array_column($arch['archives'], 'id_activite'));
sort($ids);
assert_true($ids === [1, $ATELIER], 'Archives : les deux activités clôturées (démo + atelier)');
$parClub = listerArchives($rveActor, 2);
assert_true(count($parClub['archives']) === 1 && (int)$parClub['archives'][0]['id_activite'] === $ATELIER, 'Archives filtrées par club (Info & IA)');
$anneeCourante = m6_annee_universitaire(date('Y-m-d')); // les activités de démonstration sont datées autour d'aujourd'hui
$parAnnee = listerArchives($rveActor, null, $anneeCourante);
assert_true(count($parAnnee['archives']) === 2, "Archives filtrées par année universitaire ({$anneeCourante})");
assert_true($parAnnee['annees'] === [$anneeCourante], 'La liste des années proposées pour le filtre est correcte');
$aucune = listerArchives($rveActor, null, '2019-2020');
assert_true($aucune['archives'] === [], 'Aucune archive pour une année sans activité');
$presA = listerArchives(load_actor_by_personne_id($presRobo));
assert_true(array_map('intval', array_column($presA['archives'], 'id_activite')) === [1], 'Un président ne voit que les archives de son club');
$raised = false;
try {
    listerArchives($rveActor, null, "2025-2026' OR 1=1");
} catch (InvalidArgumentException $e) {
    $raised = true;
}
assert_true($raised, 'Année au format invalide refusée (pas d\'injection)');

$ind = calculerIndicateurs($rveActor);
$t = $ind['totaux'];
assert_true($t['realisees'] === 2 && $t['cloturees'] === 2, 'Tableau de bord : 2 activités réalisées (l\'atelier ne compte qu\'une fois)');
assert_true($t['participants_reels'] === 96 + 24, 'Participants réels : 96 + 24 = 120');
assert_true(abs($t['budget_reel'] - (3200 + 480.5)) < 0.001, 'Budget réel : 3200 + 480,50');
$attDocs = (int)$pdo->query('SELECT COUNT(*) AS n FROM Document')->fetch()['n'];
$attActs = (int)$pdo->query('SELECT COUNT(DISTINCT id_activite) AS n FROM Document')->fetch()['n'];
assert_true($t['nb_documents'] === $attDocs && $t['nb_activites_avec_documents'] === $attActs && $attDocs > $attActs, 'Plusieurs documents par activité : documents comptés = lignes, activités comptées sans doublon');
$robo = array_values(array_filter($ind['par_club'], static fn($c) => $c['sigle'] !== null && (int)$c['id_club'] === 1));
assert_true(count($robo) === 1 && $robo[0]['realisees'] === 1, 'Club Robotique : 1 activité réalisée (malgré ses 5 documents)');
$totalApprox = array_sum(array_column($ind['par_annee'], 'realisees'));
assert_true($totalApprox === $t['realisees'], 'Total par année = total général');
$indRobo = calculerIndicateurs(load_actor_by_personne_id($presRobo));
assert_true($indRobo['totaux']['realisees'] === 1 && $indRobo['totaux']['participants_reels'] === 96, 'Un président ne voit que les chiffres de son club');
$interdit = calculerIndicateurs(load_actor_by_personne_id($presRobo), 2);
assert_true($interdit['totaux']['realisees'] === 0, 'Filtrer sur le club d\'un autre ne révèle rien');

echo "\nTous les tests du module 6 sont passés.\n";
