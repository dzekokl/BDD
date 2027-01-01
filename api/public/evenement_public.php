<?php
declare(strict_types=1);
// Fiche publique d'un événement (sans connexion) : activités ACCEPTÉES ou CLÔTURÉES uniquement.
// GET ?ref=ACT-2026-003 -> {ok, evenement: {...}}
// Exposé : description, objectifs, public cible, dates, lieu, clubs organisateurs, intervenants, effectif prévu ;
//          après clôture : résumé du bilan, points forts, participants réels, prix décernés (intitulé, rang, lauréat).
// Jamais exposé : budget, subvention, logistique, motifs de refus, comptes, documents, présences nominatives, montants des prix.
require __DIR__ . '/../src/db.php';
require __DIR__ . '/../src/json.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_error('Méthode non autorisée.', 405);
}
$ref = trim((string)($_GET['ref'] ?? ''));
if (!preg_match('/^ACT-\d{4}-\d{3,}$/', $ref)) {
    json_error('Référence invalide.', 400);
}
$pdo = db();
$st = $pdo->prepare(
    "SELECT id_activite, reference, titre, type, description, objectifs, public_cible, date_debut, date_fin,
            heure_debut, heure_fin, nb_participants_prevus, intervenants, lieu_autre, statut
       FROM Activite WHERE reference = ? AND statut IN ('ACCEPTEE', 'CLOTUREE')"
);
$st->execute([$ref]);
$a = $st->fetch();
if (!$a) {
    json_error('Événement introuvable.', 404);
}
$id = (int)$a['id_activite'];

$q = $pdo->prepare("SELECT c.nom_club, c.sigle, c.domaine, o.est_initiateur FROM Organiser o JOIN Club c ON c.id_club = o.id_club WHERE o.id_activite = ? AND o.reponse = 'ACCEPTEE' ORDER BY o.est_initiateur DESC, c.nom_club");
$q->execute([$id]);
$clubs = array_map(static fn($r) => ['nom' => $r['nom_club'], 'sigle' => $r['sigle'], 'domaine' => $r['domaine'], 'initiateur' => (int)$r['est_initiateur'] === 1], $q->fetchAll());

$q = $pdo->prepare("SELECT s.nom_salle FROM Reserver r JOIN Salle s ON s.id_salle = r.id_salle WHERE r.id_activite = ? AND r.statut_reservation = 'CONFIRMEE' GROUP BY s.id_salle, s.nom_salle");
$q->execute([$id]);
$salles = array_column($q->fetchAll(), 'nom_salle');

$fin = $a['date_fin'] ?: $a['date_debut'];
$etat = $fin < date('Y-m-d') ? 'realisee' : ($a['date_debut'] > date('Y-m-d') ? 'a_venir' : 'en_cours');

$out = [
    'reference' => $a['reference'], 'titre' => $a['titre'], 'type' => $a['type'], 'description' => $a['description'],
    'objectifs' => $a['objectifs'], 'public_cible' => $a['public_cible'], 'intervenants' => $a['intervenants'],
    'date_debut' => $a['date_debut'], 'date_fin' => $a['date_fin'],
    'heure_debut' => substr((string)$a['heure_debut'], 0, 5), 'heure_fin' => substr((string)$a['heure_fin'], 0, 5),
    'nb_participants_prevus' => $a['nb_participants_prevus'] === null ? null : (int)$a['nb_participants_prevus'],
    'lieu' => $salles ? implode(', ', $salles) : (string)($a['lieu_autre'] ?? ''),
    'clubs' => $clubs, 'etat' => $etat, 'bilan' => null, 'prix' => [],
];
if ($a['statut'] === 'CLOTUREE') {
    $q = $pdo->prepare('SELECT resume, points_forts, nb_participants_reel FROM Bilan WHERE id_activite = ?');
    $q->execute([$id]);
    if ($b = $q->fetch()) {
        $out['bilan'] = ['resume' => $b['resume'], 'points_forts' => $b['points_forts'], 'participants' => (int)$b['nb_participants_reel']];
    }
}
$q = $pdo->prepare('SELECT intitule, rang, laureat, description FROM Prix WHERE id_activite = ? ORDER BY COALESCE(rang, 99), intitule');
$q->execute([$id]);
$out['prix'] = array_map(static fn($r) => ['intitule' => $r['intitule'], 'rang' => $r['rang'] === null ? null : (int)$r['rang'], 'laureat' => $r['laureat'], 'description' => $r['description']], $q->fetchAll());

header('Cache-Control: public, max-age=60');
json_ok(['evenement' => $out]);
