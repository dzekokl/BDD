<?php
declare(strict_types=1);

/**
 * Notifications du circuit : informe l'acteur suivant et le club à chaque changement de statut.
 * Appelées dans la transaction de la décision (une erreur annule donc aussi la décision).
 */

function notifier_personnes(PDO $pdo, array $idsPersonnes, ?int $idActivite, string $type, string $message): void
{
    $ins = $pdo->prepare("INSERT INTO Notification (id_personne, id_activite, type, message, lu, date_creation) VALUES (?, ?, ?, ?, 0, NOW())");
    foreach (array_unique(array_map('intval', $idsPersonnes)) as $idp) {
        if ($idp > 0) {
            $ins->execute([$idp, $idActivite, $type, mb_substr($message, 0, 255)]);
        }
    }
}

function personnes_role_workflow(PDO $pdo, string $role): array
{
    $st = $pdo->prepare('SELECT id_personne FROM Personnel_administratif WHERE role_workflow = ?');
    $st->execute([$role]);
    return $st->fetchAll(PDO::FETCH_COLUMN);
}

/** Présidents et vice-présidents actifs des clubs organisateurs. */
function personnes_bureau_organisateurs(PDO $pdo, int $idActivite): array
{
    $st = $pdo->prepare(
        "SELECT DISTINCT e.id_personne
           FROM Organiser o
           JOIN Diriger_club dc ON dc.id_club = o.id_club AND dc.poste IN ('Président', 'Vice-président')
                AND dc.date_debut_poste <= CURDATE() AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())
           JOIN Etudiant e ON e.id_etudiant = dc.id_etudiant
          WHERE o.id_activite = ? AND o.reponse = 'ACCEPTEE'"
    );
    $st->execute([$idActivite]);
    return $st->fetchAll(PDO::FETCH_COLUMN);
}

/** Parrains actifs d'un club. */
function parrains_du_club(PDO $pdo, int $idClub): array
{
    $st = $pdo->prepare(
        "SELECT DISTINCT pa.id_personne FROM Parrainer pr JOIN Parrain pa ON pa.id_parrain = pr.id_parrain
          WHERE pr.id_club = ? AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE())"
    );
    $st->execute([$idClub]);
    return $st->fetchAll(PDO::FETCH_COLUMN);
}

/** Invitation à collaborer : prévient les présidents et vice-présidents des clubs invités (réponse en attente). */
function notifier_invitations(PDO $pdo, int $idActivite): void
{
    $st = $pdo->prepare('SELECT a.titre, c.nom_club FROM Activite a JOIN Organiser o ON o.id_activite = a.id_activite AND o.est_initiateur = 1 JOIN Club c ON c.id_club = o.id_club WHERE a.id_activite = ?');
    $st->execute([$idActivite]);
    $a = $st->fetch();
    if (!$a) return;
    $st = $pdo->prepare(
        "SELECT DISTINCT e.id_personne
           FROM Organiser o
           JOIN Diriger_club dc ON dc.id_club = o.id_club AND dc.poste IN ('Président', 'Vice-président')
                AND dc.date_debut_poste <= CURDATE() AND (dc.date_fin_poste IS NULL OR dc.date_fin_poste >= CURDATE())
           JOIN Etudiant e ON e.id_etudiant = dc.id_etudiant
          WHERE o.id_activite = ? AND o.reponse = 'EN_ATTENTE'"
    );
    $st->execute([$idActivite]);
    notifier_personnes($pdo, $st->fetchAll(PDO::FETCH_COLUMN), $idActivite, 'collaboration',
        "Invitation à collaborer : « {$a['titre']} » ({$a['nom_club']}). Acceptez ou refusez depuis votre espace club.");
}

/** Parrains actifs des clubs organisateurs qui n'ont pas encore donné leur avis. */
function parrains_a_solliciter(PDO $pdo, int $idActivite): array
{
    $st = $pdo->prepare(
        "SELECT DISTINCT pa.id_personne
           FROM Organiser o
           JOIN Parrainer pr ON pr.id_club = o.id_club AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE())
           JOIN Parrain pa ON pa.id_parrain = pr.id_parrain
          WHERE o.id_activite = ? AND o.reponse = 'ACCEPTEE'
            AND NOT EXISTS (SELECT 1 FROM Validation v JOIN Etape e ON e.id_etape = v.id_etape
                             WHERE v.id_activite = o.id_activite AND v.id_club = o.id_club
                               AND e.code_etape = 'AVIS_PARRAIN' AND v.decision = 'ACCEPTE')"
    );
    $st->execute([$idActivite]);
    return $st->fetchAll(PDO::FETCH_COLUMN);
}

function notifier_transition(PDO $pdo, int $idActivite, string $nouveauStatut, ?string $motif = null): void
{
    $st = $pdo->prepare('SELECT titre FROM Activite WHERE id_activite = ?');
    $st->execute([$idActivite]);
    $titre = (string)$st->fetchColumn();
    $club = static fn() => personnes_bureau_organisateurs($pdo, $idActivite);
    $suffixe = $motif ? " Motif : {$motif}" : '';

    switch ($nouveauStatut) {
        case 'EN_ATTENTE_PARRAINS':
            notifier_personnes($pdo, parrains_a_solliciter($pdo, $idActivite), $idActivite, 'workflow', "Avis demandé : « {$titre} ».");
            break;
        case 'EN_ATTENTE_ADE':
            notifier_personnes($pdo, personnes_role_workflow($pdo, 'ADE'), $idActivite, 'workflow', "Dossier à vérifier : « {$titre} ».");
            notifier_personnes($pdo, $club(), $idActivite, 'workflow', "« {$titre} » a reçu l'accord des parrains et passe à l'ADE.");
            break;
        case 'EN_ATTENTE_ADMINISTRATION':
            notifier_personnes($pdo, personnes_role_workflow($pdo, 'ADMINISTRATION'), $idActivite, 'workflow', "Dossier à valider (matériel et salles) : « {$titre} ».");
            notifier_personnes($pdo, $club(), $idActivite, 'workflow', "« {$titre} » a été vérifié par l'ADE et passe à la Vice-Direction.");
            break;
        case 'EN_ATTENTE_RESPONSABLE':
            notifier_personnes($pdo, personnes_role_workflow($pdo, 'RVE'), $idActivite, 'workflow', "Dossier accepté par la Vice-Direction, décision finale attendue : « {$titre} ».");
            notifier_personnes($pdo, $club(), $idActivite, 'workflow', "« {$titre} » a été accepté par la Vice-Direction et passe à la Responsable de la Vie Estudiantine.");
            break;
        case 'EN_ATTENTE_SG':
            notifier_personnes($pdo, personnes_role_workflow($pdo, 'SG'), $idActivite, 'workflow', "Visa logistique demandé : « {$titre} ».");
            notifier_personnes($pdo, $club(), $idActivite, 'workflow', "« {$titre} » a été accepté par la Responsable de la Vie Estudiantine et passe au Secrétariat général (logistique).");
            break;
        case 'ACCEPTEE':
            notifier_personnes($pdo, $club(), $idActivite, 'validation', "« {$titre} » est acceptée.");
            break;
        case 'REFUSEE_PARRAIN':
        case 'REFUSEE_ADE':
        case 'REFUSEE_RESPONSABLE':
        case 'REFUSEE_ADMINISTRATION':
        case 'REFUSEE_SG':
            notifier_personnes($pdo, $club(), $idActivite, 'refus', "« {$titre} » a été refusée." . $suffixe);
            break;
    }
}
