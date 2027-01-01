<?php
declare(strict_types=1);
// Calendrier public (sans connexion) : activités ACCEPTÉES à venir, champs publics uniquement.
// GET [?passe=1] -> {ok, activites: [{reference, titre, type, description, date_debut, date_fin, heure_debut, heure_fin,
//                          nb_participants_prevus, clubs, lieu}]}
// Jamais exposés : budget, logistique, intervenants, motifs de refus, personnes, documents.
require __DIR__ . '/../src/db.php';
require __DIR__ . '/../src/json.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_error('Méthode non autorisée.', 405);
}
$pdo = db();
$rows = $pdo->query(
    "SELECT a.id_activite, a.reference, a.titre, a.type, a.description, a.date_debut, a.date_fin,
            a.heure_debut, a.heure_fin, a.nb_participants_prevus, a.lieu_autre
       FROM Activite a
      WHERE " . (isset($_GET['passe'])
            ? "(a.statut = 'CLOTUREE' OR (a.statut = 'ACCEPTEE' AND COALESCE(a.date_fin, a.date_debut) < CURDATE())) ORDER BY a.date_debut DESC, a.heure_debut"
            : "a.statut = 'ACCEPTEE' AND COALESCE(a.date_fin, a.date_debut) >= CURDATE() ORDER BY a.date_debut, a.heure_debut") . "
      LIMIT 200"
)->fetchAll();

$clubs = []; $salles = []; $prix = [];
if ($rows) {
    $in = implode(',', array_map(fn($r) => (int)$r['id_activite'], $rows));
    foreach ($pdo->query("SELECT o.id_activite, c.nom_club FROM Organiser o JOIN Club c ON c.id_club = o.id_club WHERE o.reponse = 'ACCEPTEE' AND o.id_activite IN ($in) ORDER BY o.est_initiateur DESC") as $r) {
        $clubs[(int)$r['id_activite']][] = $r['nom_club'];
    }
    foreach ($pdo->query("SELECT id_activite, COUNT(*) AS n FROM Prix WHERE id_activite IN ($in) GROUP BY id_activite") as $r) {
        $prix[(int)$r['id_activite']] = (int)$r['n'];
    }
    foreach ($pdo->query("SELECT r.id_activite, s.nom_salle FROM Reserver r JOIN Salle s ON s.id_salle = r.id_salle WHERE r.statut_reservation = 'CONFIRMEE' AND r.id_activite IN ($in) GROUP BY r.id_activite, s.nom_salle") as $r) {
        $salles[(int)$r['id_activite']][] = $r['nom_salle'];
    }
}
$out = [];
foreach ($rows as $r) {
    $i = (int)$r['id_activite'];
    $out[] = [
        'reference' => $r['reference'], 'titre' => $r['titre'], 'type' => $r['type'], 'description' => $r['description'],
        'date_debut' => $r['date_debut'], 'date_fin' => $r['date_fin'],
        'heure_debut' => substr((string)$r['heure_debut'], 0, 5), 'heure_fin' => substr((string)$r['heure_fin'], 0, 5),
        'nb_participants_prevus' => $r['nb_participants_prevus'] === null ? null : (int)$r['nb_participants_prevus'],
        'clubs' => $clubs[$i] ?? [],
        'nb_prix' => $prix[$i] ?? 0,
        'lieu' => !empty($salles[$i]) ? implode(', ', $salles[$i]) : (string)($r['lieu_autre'] ?? ''),
    ];
}
header('Cache-Control: public, max-age=60');
json_ok(['activites' => $out]);
