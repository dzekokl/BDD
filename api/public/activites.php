<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/workflow.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $liste = listerActivitesPourActeur($actor);
    $pdo = db();

    // Enrichir chaque activité avec ses clubs organisateurs et salles réservées
    $stClubs = $pdo->prepare(
        'SELECT c.id_club, c.nom_club, c.sigle, o.est_initiateur
           FROM Organiser o
           JOIN Club c ON c.id_club = o.id_club
          WHERE o.id_activite = :id AND o.reponse <> \'REFUSEE\'
          ORDER BY o.est_initiateur DESC, c.nom_club'
    );
    $stSalles = $pdo->prepare(
        'SELECT s.id_salle, s.code, s.nom_salle, r.date_reservation, r.heure_debut_res, r.heure_fin_res, r.statut_reservation
           FROM Reserver r
           JOIN Salle s ON s.id_salle = r.id_salle
          WHERE r.id_activite = :id'
    );

    foreach ($liste as &$act) {
        $idA = (int)$act['id_activite'];
        $stClubs->execute([':id' => $idA]);
        $act['clubs'] = $stClubs->fetchAll();
        $stSalles->execute([':id' => $idA]);
        $act['salles'] = $stSalles->fetchAll();
    }
    unset($act);

    json_ok(['activites' => $liste]);
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $body = read_json_body();
    if (!verify_csrf($body['csrf'] ?? $_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
        json_error('Jeton CSRF invalide.', 403);
    }

    $action = $body['action'] ?? 'submit';
    if ($action === 'save_draft') {
        $res = creerActivite($body, $actor, true);
    } elseif ($action === 'update_draft') {
        $res = modifierBrouillonActivite((int)($body['id_activite'] ?? 0), $body, $actor);
    } elseif ($action === 'submit_draft') {
        $res = soumettreBrouillonActivite((int)($body['id_activite'] ?? 0), $actor);
    } elseif ($action === 'delete_draft') {
        $res = supprimerBrouillonActivite((int)($body['id_activite'] ?? 0), $actor);
    } elseif ($action === 'submit') {
        // Backward-compatible one-step submission for existing clients.
        $res = creerActivite($body, $actor);
    } else {
        json_error('Action d’activité inconnue.', 400);
    }
    if (!$res['ok']) {
        json_error($res['error'], 400);
    }
    json_ok($res, $action === 'save_draft' || $action === 'submit' ? 201 : 200);
}

json_error('Méthode non autorisée.', 405);
