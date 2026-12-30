<?php
declare(strict_types=1);
// Aides communes aux endpoints de gestion (bureau ADE, bureau de club, adhésions, comptes).
require_once __DIR__ . '/salles_lib.php';

const POSTES_UNIQUES = ['Président', 'Vice-président', 'Secrétaire général', 'Trésorier'];
const BUREAU_MAX = 7;

function annee_universitaire(?string $date = null): string {
    $t = $date ? strtotime($date) : time();
    $y = (int)date('Y', $t);
    return (int)date('n', $t) >= 9 ? "$y-" . ($y + 1) : ($y - 1) . "-$y";
}

function mdp_provisoire(): string { return 'N7-' . strtoupper(bin2hex(random_bytes(4))); }

function message_trigger(PDOException $e, string $defaut): string {
    $info = $e->errorInfo ?? [];
    if (($info[0] ?? '') === '45000' && !empty($info[2])) return (string)$info[2];
    if (str_contains($e->getMessage(), 'Duplicate')) return 'Cette information existe déjà (doublon).';
    return $defaut;
}

function poste_valide(mixed $p): string {
    $p = trim((string)$p);
    if ($p === '' || mb_strlen($p) > 50) repondre(['ok' => false, 'error' => 'Le poste est obligatoire.', 'field' => 'poste'], 422);
    return $p;
}

/**
 * Retrouve l'étudiant (par id_etudiant ou CNE) ou crée sa fiche (Personne inactive) si le CNE est inconnu.
 * Renvoie ['id_etudiant', 'id_personne', 'actif', 'cree'].
 */
function etudiant_ou_creer(PDO $pdo, array $d, bool $autoriserCreation = true): array {
    $row = null;
    if (!empty($d['id_etudiant'])) {
        $s = $pdo->prepare('SELECT e.id_etudiant, e.id_personne, p.actif FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE e.id_etudiant = ?');
        $s->execute([(int)$d['id_etudiant']]); $row = $s->fetch();
        if (!$row) repondre(['ok' => false, 'error' => 'Étudiant introuvable.'], 404);
    } else {
        $cne = strtoupper(trim((string)($d['cne'] ?? '')));
        if ($cne === '') repondre(['ok' => false, 'error' => 'Le CNE est obligatoire.', 'field' => 'cne'], 422);
        $s = $pdo->prepare('SELECT e.id_etudiant, e.id_personne, p.actif FROM Etudiant e JOIN Personne p ON p.id_personne = e.id_personne WHERE e.cne = ?');
        $s->execute([$cne]); $row = $s->fetch();
        if (!$row) {
            if (!preg_match('/^[A-Z0-9]{8,12}$/', $cne)) repondre(['ok' => false, 'error' => 'CNE invalide (8 à 12 caractères, lettres et chiffres).', 'field' => 'cne'], 422);
            $nom = trim((string)($d['nom'] ?? '')); $prenom = trim((string)($d['prenom'] ?? ''));
            $email = strtolower(trim((string)($d['email'] ?? '')));
            if ($nom === '' || $prenom === '') repondre(['ok' => false, 'error' => 'CNE inconnu : le nom de l’étudiant est requis pour créer sa fiche.', 'field' => 'name'], 422);
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) repondre(['ok' => false, 'error' => 'Adresse e-mail invalide.', 'field' => 'email'], 422);
            try {
                $pdo->prepare('INSERT INTO Personne (nom, prenom, email, telephone, mot_de_passe_hash, actif, doit_changer_mdp) VALUES (?,?,?,?,?,0,1)')
                    ->execute([$nom, $prenom, $email, trim((string)($d['telephone'] ?? '')) ?: null, password_hash(bin2hex(random_bytes(16)), PASSWORD_DEFAULT)]);
                $pid = (int)$pdo->lastInsertId();
                $pdo->prepare('INSERT INTO Etudiant (id_personne, cne, filiere, niveau, annee_universitaire) VALUES (?,?,?,?,?)')
                    ->execute([$pid, $cne, trim((string)($d['filiere'] ?? '')) ?: null, trim((string)($d['niveau'] ?? '')) ?: null, annee_universitaire()]);
            } catch (PDOException $e) {
                repondre(['ok' => false, 'error' => str_contains($e->getMessage(), 'Duplicate') ? 'Cette adresse e-mail est déjà utilisée.' : 'Création de la fiche impossible.', 'field' => 'email'], 409);
            }
            return ['id_etudiant' => (int)$pdo->lastInsertId(), 'id_personne' => $pid, 'actif' => 0, 'cree' => true];
        }
    }
    return ['id_etudiant' => (int)$row['id_etudiant'], 'id_personne' => (int)$row['id_personne'], 'actif' => (int)$row['actif'], 'cree' => false];
}

function est_rve(array $u): bool { return in_array('RVE', $u['roles'] ?? [], true); }

/** Peut gérer le club (RVE, ou président / vice-président actif de CE club). */
function peut_gerer_club(array $u, int $idClub): bool {
    if (est_rve($u)) return true;
    foreach ($u['clubs_diriges'] ?? [] as $c) if ((int)$c['id_club'] === $idClub) return true;
    return false;
}

const SQL_DIRIGER_ACTIF = "(date_debut_poste <= CURDATE() AND (date_fin_poste IS NULL OR date_fin_poste >= CURDATE()))";
