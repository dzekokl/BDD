<?php
declare(strict_types=1);

require_once __DIR__ . '/workflow.php';
require_once __DIR__ . '/acces.php';

/**
 * Instantané des données visibles par l'acteur connecté : sert à alimenter le front (js/api.js).
 * Les droits sont ceux de l'API : listerActivitesPourActeur() filtre déjà selon le rôle.
 */
function build_snapshot(array $actor): array
{
    $pdo = db();

    // Clubs avec bureau actif et parrains actifs
    $clubs = $pdo->query(
        "SELECT c.id_club, c.nom_club, c.sigle, c.domaine, c.description, c.email, c.statut, c.date_creation, (c.logo IS NOT NULL) AS a_logo,
                (SELECT COUNT(*) FROM Adhesion a WHERE a.id_club = c.id_club AND (a.date_fin IS NULL OR a.date_fin >= CURDATE())) AS nb_membres
           FROM Club c ORDER BY c.nom_club"
    )->fetchAll();
    $bureau = $pdo->query(
        "SELECT dc.id_club, dc.poste, dc.annee_poste_club, dc.date_debut_poste,
                e.id_etudiant, e.cne, e.filiere, e.niveau, p.id_personne, p.nom, p.prenom, p.email, (p.photo IS NOT NULL) AS a_photo
           FROM Diriger_club dc
           JOIN Etudiant e ON e.id_etudiant = dc.id_etudiant
           JOIN Personne p ON p.id_personne = e.id_personne
          WHERE dc.date_debut_poste <= CURDATE() AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())"
    )->fetchAll();
    $parrains = $pdo->query(
        "SELECT pr.id_club, pa.id_parrain, pa.grade, pa.departement, pa.bureau, p.id_personne, p.nom, p.prenom, p.email, (p.photo IS NOT NULL) AS a_photo
           FROM Parrainer pr
           JOIN Parrain pa ON pa.id_parrain = pr.id_parrain
           JOIN Personne p ON p.id_personne = pa.id_personne
          WHERE pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE()"
    )->fetchAll();
    $voitTout = in_array('RVE', $actor['roles'] ?? [], true) || in_array('ADE', $actor['roles'] ?? [], true);
    $miens = array_map(fn($c) => (int)$c['id_club'], $actor['clubs_diriges'] ?? []);
    foreach ($bureau as &$bb) {
        if (!$voitTout && !in_array((int)$bb['id_club'], $miens, true)) $bb['cne'] = null;
    }
    unset($bb);
    foreach ($clubs as &$c) {
        $c['bureau']   = array_values(array_filter($bureau, fn($b) => (int)$b['id_club'] === (int)$c['id_club']));
        $c['parrains'] = array_values(array_filter($parrains, fn($b) => (int)$b['id_club'] === (int)$c['id_club']));
    }
    unset($c);

    $budgets = $pdo->query('SELECT * FROM Budget_ADE ORDER BY date_debut DESC')->fetchAll();
    $salles = $pdo->query('SELECT id_salle, code, nom_salle, capacite, `type` AS type_salle, batiment, equipements, disponible FROM Salle ORDER BY nom_salle')->fetchAll();
    $catalogue = $pdo->query('SELECT id_materiel, categorie, designation, actif FROM Materiel ORDER BY categorie, designation')->fetchAll();

    // Activités du rôle, enrichies
    if (in_array('PARRAIN', $actor['roles'] ?? [], true) && !empty($actor['id_parrain'])) {
        // Le parrain suit tous les dossiers (hors brouillons) des clubs qu'il parraine ; sa boîte d'avis est calculée côté front.
        $stP = $pdo->prepare(
            "SELECT DISTINCT a.*, e.code_etape, e.libelle_etape
               FROM Activite a
               JOIN Etape e ON e.id_etape = a.id_etape_courante
               JOIN Organiser o ON o.id_activite = a.id_activite AND o.reponse = 'ACCEPTEE'
               JOIN Parrainer pr ON pr.id_club = o.id_club AND pr.id_parrain = :idp
                    AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE())
              WHERE a.statut <> 'BROUILLON'
              ORDER BY a.date_soumission DESC, a.id_activite DESC"
        );
        $stP->execute([':idp' => $actor['id_parrain']]);
        $acts = $stP->fetchAll();
    } else {
        $acts = listerActivitesPourActeur($actor);
    }
    $ids = array_map(fn($a) => (int)$a['id_activite'], $acts);
    $byAct = ['clubs' => [], 'salles' => [], 'validations' => [], 'besoins' => []];
    if ($ids) {
        $in = implode(',', $ids);
        foreach ($pdo->query("SELECT o.id_activite, c.id_club, c.nom_club, c.sigle, o.est_initiateur, o.reponse, o.motif_reponse FROM Organiser o JOIN Club c ON c.id_club = o.id_club WHERE o.id_activite IN ($in) ORDER BY o.est_initiateur DESC") as $r) {
            $byAct['clubs'][(int)$r['id_activite']][] = $r;
        }
        foreach ($pdo->query("SELECT id_activite, id_salle, date_reservation, heure_debut_res, heure_fin_res, statut_reservation FROM Reserver WHERE id_activite IN ($in) ORDER BY date_reservation, heure_debut_res") as $r) {
            $byAct['salles'][(int)$r['id_activite']][] = $r;
        }
        foreach ($pdo->query("SELECT b.id_activite, b.id_materiel, m.designation, m.categorie, b.quantite, b.approuve, b.quantite_approuvee, b.approuve_admin FROM Besoin_activite b JOIN Materiel m ON m.id_materiel = b.id_materiel WHERE b.id_activite IN ($in) ORDER BY m.categorie, m.designation") as $r) {
            $byAct['besoins'][(int)$r['id_activite']][] = $r;
        }
        foreach ($pdo->query(
            "SELECT v.id_activite, v.decision, v.motif_refus, v.date_decision, v.ancien_statut, v.nouveau_statut, v.id_club, v.id_personne,
                    e.code_etape, p.nom, p.prenom
               FROM Validation v JOIN Etape e ON e.id_etape = v.id_etape JOIN Personne p ON p.id_personne = v.id_personne
              WHERE v.id_activite IN ($in) ORDER BY v.date_decision, v.id_validation"
        ) as $r) {
            $byAct['validations'][(int)$r['id_activite']][] = $r;
        }
    }
    foreach ($acts as &$a) {
        $i = (int)$a['id_activite'];
        $a['clubs'] = $byAct['clubs'][$i] ?? [];
        $a['salles'] = $byAct['salles'][$i] ?? [];
        $a['validations'] = $byAct['validations'][$i] ?? [];
        $a['besoins'] = $byAct['besoins'][$i] ?? [];
    }
    unset($a);

    // Occupation des salles (anonymisée) pour détecter les conflits dans les formulaires
    $reservations = $pdo->query(
        "SELECT r.id_activite, r.id_salle, r.date_reservation, r.heure_debut_res, r.heure_fin_res, r.statut_reservation
           FROM Reserver r WHERE r.statut_reservation <> 'ANNULEE' AND r.date_reservation >= CURDATE() - INTERVAL 7 DAY"
    )->fetchAll();

    $blocages = $pdo->query('SELECT id_blocage, id_salle, date_blocage, heure_debut, heure_fin, motif FROM Creneau_bloque WHERE date_blocage >= CURDATE() - INTERVAL 7 DAY ORDER BY date_blocage, heure_debut')->fetchAll();

    $st = $pdo->prepare('SELECT id_notification, id_activite, type, message, lu, date_creation FROM Notification WHERE id_personne = :p ORDER BY date_creation DESC, id_notification DESC LIMIT 60');
    $st->execute([':p' => $actor['id_personne']]);

    $journal = [];
    if (in_array('RVE', $actor['roles'] ?? [], true)) {
        $journal = $pdo->query("SELECT j.id_journal, j.date_evenement, j.action, j.cible, j.detail, CONCAT(p.prenom, ' ', p.nom) AS auteur
                                  FROM Journal_audit j LEFT JOIN Personne p ON p.id_personne = j.id_personne
                                 ORDER BY j.date_evenement DESC, j.id_journal DESC LIMIT 300")->fetchAll();
    }

    // Données de gestion : tout pour le RVE ; les clubs dirigés pour un président / vice-président ; l'ADE pour son bureau
    $roles = $actor['roles'] ?? [];
    $isRve = in_array('RVE', $roles, true);
    $isAde = in_array('ADE', $roles, true);
    $mesClubs = array_map(fn($c) => (int)$c['id_club'], $actor['clubs_diriges'] ?? []);
    $etudiants = []; $adhesions = []; $mandats = []; $comptes = []; $bureauHist = [];
    $inClubs = $mesClubs ? implode(',', $mesClubs) : '0';
    if ($isRve || $mesClubs) {
        $cl = $isRve ? '1=1' : "id_club IN ($inClubs)";
        $adhesions = $pdo->query("SELECT id_adhesion, id_etudiant, id_club, fonction, date_adhesion, date_fin FROM Adhesion WHERE $cl")->fetchAll();
        $bureauHist = $pdo->query("SELECT id_club, id_etudiant, poste, annee_poste_club, date_debut_poste, date_fin_poste FROM Diriger_club WHERE $cl AND date_fin_poste IS NOT NULL AND date_fin_poste < CURDATE()")->fetchAll();
    }
    if ($isRve || $isAde) {
        $mandats = $pdo->query("SELECT m.id_mandat_ade, m.id_etudiant, m.poste, m.annee_universitaire, m.date_debut, m.date_fin, e.id_personne, (p.photo IS NOT NULL) AS a_photo FROM Mandat_ADE m JOIN Etudiant e ON e.id_etudiant = m.id_etudiant JOIN Personne p ON p.id_personne = e.id_personne")->fetchAll();
    }
    // Bilans, prix, photos (visibles avec l'activité) ; présences nominatives : RVE et bureau du club organisateur
    $bilans = []; $prix = []; $photos = []; $presences = [];
    $idsClos = [];
    foreach ($acts as $a) if (in_array($a['statut'], ['ACCEPTEE', 'CLOTUREE'], true)) $idsClos[] = (int)$a['id_activite'];
    if ($idsClos) {
        $in = implode(',', $idsClos);
        $bilans = $pdo->query("SELECT * FROM Bilan WHERE id_activite IN ($in)")->fetchAll();
        $prix = $pdo->query("SELECT id_prix, id_activite, intitule, rang, laureat, id_etudiant, montant, description FROM Prix WHERE id_activite IN ($in)")->fetchAll();
        $photos = $pdo->query("SELECT id_photo, id_activite, legende FROM Photo WHERE id_activite IN ($in)")->fetchAll();
        $vis = $isRve ? $idsClos : array_values(array_filter($idsClos, fn($i) => array_intersect(m6_clubs_activite($i), $mesClubs)));
        if ($vis) $presences = $pdo->query('SELECT id_activite, id_etudiant, present, date_pointage FROM Participer WHERE id_activite IN (' . implode(',', $vis) . ')')->fetchAll();
    }

    // Documents de toutes les activités visibles
    $documents = [];
    $idsAll = array_map(fn($a) => (int)$a['id_activite'], $acts);
    if ($idsAll) {
        $documents = $pdo->query(
            'SELECT id_document, id_activite, type, fichier, mime, taille, version, date_generation, id_etudiant_deposant
               FROM Document WHERE id_activite IN (' . implode(',', $idsAll) . ') ORDER BY date_generation DESC, id_document DESC'
        )->fetchAll();
    }

    if ($isRve) {
        $where = '1=1';
    } else {
        $ids = array_unique(array_merge(
            array_map('intval', array_column($adhesions, 'id_etudiant')),
            array_map('intval', array_column($bureauHist, 'id_etudiant')),
            array_map('intval', array_column($mandats, 'id_etudiant')),
            array_map('intval', array_column($presences, 'id_etudiant')),
            array_map('intval', array_filter(array_column($prix, 'id_etudiant')))
        ));
        $where = $ids ? 'e.id_etudiant IN (' . implode(',', $ids) . ')' : '0=1';
    }
    if ($isRve || $mesClubs || $isAde) {
        // Minimisation des données : un club ne reçoit le détail (e-mail, téléphone, CNE, CIN, naissance) que de ses propres membres.
        // Les étudiants d'un club co-organisateur n'apparaissent que par leur nom (pointage des présences d'une activité commune).
        $propres = $isRve || $isAde ? null : array_flip(array_map('intval', array_merge(array_column($adhesions, 'id_etudiant'), array_column($bureauHist, 'id_etudiant'))));
        foreach ($bureau as $b) {
            if ($propres !== null && in_array((int)$b['id_club'], $mesClubs, true)) $propres[(int)$b['id_etudiant']] = true;
        }
        $etudiants = $pdo->query("SELECT e.id_etudiant, e.cne, e.filiere, e.niveau, e.annee_universitaire, p.id_personne, p.nom, p.prenom, p.email, p.telephone, p.sexe, p.date_naissance, p.cin, p.actif
                                    FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE $where ORDER BY p.nom, p.prenom")->fetchAll();
        if ($propres !== null) {
            foreach ($etudiants as &$et) {
                if (!isset($propres[(int)$et['id_etudiant']])) {
                    foreach (['cne', 'filiere', 'niveau', 'annee_universitaire', 'email', 'telephone', 'sexe', 'date_naissance', 'cin'] as $k) $et[$k] = null;
                }
            }
            unset($et);
        }
    }
    if ($isRve) {
        $comptes = $pdo->query("SELECT p.id_personne, p.nom, p.prenom, p.email, p.telephone, p.actif, p.derniere_connexion, p.doit_changer_mdp,
                                       e.id_etudiant, pa.id_parrain, pa.grade, pa.departement, pa.bureau AS bureau_parrain,
                                       pe.role_workflow, pe.fonction, pe.service, pe.bureau AS bureau_personnel, pe.telephone_interne,
                                       (SELECT pr.id_club FROM Parrainer pr WHERE pr.id_parrain = pa.id_parrain AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE()) LIMIT 1) AS id_club_parraine,
                                       (SELECT d.id_club FROM Diriger_club d WHERE d.id_etudiant = e.id_etudiant AND d.poste IN ('Président','Vice-président') AND d.date_debut_poste <= CURDATE() AND (d.date_fin_poste IS NULL OR d.date_fin_poste >= CURDATE()) LIMIT 1) AS id_club_dirige
                                  FROM Personne p
                                  LEFT JOIN Etudiant e ON e.id_personne = p.id_personne
                                  LEFT JOIN Parrain pa ON pa.id_personne = p.id_personne
                                  LEFT JOIN Personnel_administratif pe ON pe.id_personne = p.id_personne
                                 WHERE p.actif = 1 OR e.id_etudiant IS NULL ORDER BY p.nom, p.prenom")->fetchAll();
    }

    // Fiche personnelle de l'acteur (profil, préférences, photo) et fiche de l'ADE
    $st = $pdo->prepare('SELECT p.sexe, p.date_naissance, p.cin, p.telephone, (p.photo IS NOT NULL) AS a_photo, p.preferences,
                                pa.grade, pa.departement, pa.bureau AS bureau_parrain,
                                pe.fonction, pe.service, pe.bureau AS bureau_personnel, pe.telephone_interne
                           FROM Personne p LEFT JOIN Parrain pa ON pa.id_personne = p.id_personne
                           LEFT JOIN Personnel_administratif pe ON pe.id_personne = p.id_personne WHERE p.id_personne = :p');
    $st->execute([':p' => $actor['id_personne']]);
    $moi = $st->fetch() ?: [];
    $adeProfil = $pdo->query('SELECT nom, sigle, annee_mandat, email, description, (logo IS NOT NULL) AS a_logo FROM Profil_ADE WHERE id = 1')->fetch() ?: null;

    return [
        'moi'           => $moi,
        'blocages'      => $blocages,
        'ade_profil'    => $adeProfil,
        'bilans'        => $bilans,
        'prix'          => $prix,
        'photos'        => $photos,
        'documents'     => $documents,
        'presences'     => $presences,
        'etudiants'     => $etudiants,
        'adhesions'     => $adhesions,
        'mandats_ade'   => $mandats,
        'comptes'       => $comptes,
        'bureau_historique' => $bureauHist,
        'journal'       => $journal,
        'actor'         => $actor,
        'csrf'          => csrf_token(),
        'clubs'         => $clubs,
        'salles'        => $salles,
        'catalogue'     => $catalogue,
        'budgets'       => $budgets,
        'activites'     => $acts,
        'reservations'  => $reservations,
        'notifications' => $st->fetchAll(),
        'today'         => date('Y-m-d'),
    ];
}
