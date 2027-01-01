<?php
declare(strict_types=1);

/**
 * Contrôles serveur des données d'une activité : types, longueurs, dates réelles, plages de valeurs, salles.
 * Objectif : refuser proprement (message clair en français) avant que la base ne réponde par une erreur technique.
 */

require_once __DIR__ . '/db.php';

const VAL_HORAIRE_SALLE_DEBUT = '07:00';
const VAL_HORAIRE_SALLE_FIN   = '22:00';
const VAL_MAX_PARTICIPANTS    = 100000;
const VAL_MAX_BUDGET          = 10000000;

function val_len(string $s): int
{
    return function_exists('mb_strlen') ? mb_strlen($s, 'UTF-8') : strlen($s);
}

/** Date AAAA-MM-JJ réelle (le 30 février est refusé). */
function val_date_ok(string $s): bool
{
    $d = DateTime::createFromFormat('!Y-m-d', $s);
    return $d !== false && $d->format('Y-m-d') === $s;
}

/** HH:MM ou HH:MM:SS valide -> HH:MM:SS, sinon null. */
function val_heure(string $s): ?string
{
    if (!preg_match('/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/', $s, $m)) {
        return null;
    }
    return sprintf('%s:%s:%s', $m[1], $m[2], $m[3] ?? '00');
}

/** Texte facultatif : scalaire uniquement, longueur maximale. Renvoie [valeur|null, erreur|null]. */
function val_texte(mixed $v, string $libelle, int $max, bool $obligatoire = false, int $min = 0): array
{
    if ($v !== null && !is_scalar($v)) {
        return [null, "{$libelle} : valeur invalide."];
    }
    $t = trim((string)($v ?? ''));
    if ($t === '') {
        return $obligatoire ? [null, "{$libelle} est obligatoire."] : [null, null];
    }
    $n = val_len($t);
    if ($n < $min) {
        return [null, "{$libelle} : {$min} caractères minimum."];
    }
    if ($n > $max) {
        return [null, "{$libelle} : {$max} caractères maximum (actuellement {$n})."];
    }
    return [$t, null];
}

/**
 * Valide et normalise les données communes d'une activité (club, ADE ou brouillon).
 * Renvoie ['ok'=>true,'v'=>[...]] ou ['ok'=>false,'error'=>'...','errors'=>[champ=>message]].
 */
function val_activite(array $data, bool $brouillon = false, bool $passeAutorise = false): array
{
    $e = [];
    [$titre, $err] = val_texte($data['titre'] ?? null, 'Le titre', 150, true, 3);
    if ($err) $e['titre'] = $err;
    [$type, $err] = val_texte($data['type'] ?? null, 'Le type', 50, true);
    if ($err) $e['type'] = $err;
    [$desc, $err] = val_texte($data['description'] ?? null, 'La description', 5000, !$brouillon, $brouillon ? 0 : 20);
    if ($err) $e['description'] = $err;
    [$obj, $err] = val_texte($data['objectifs'] ?? null, 'Les objectifs', 5000);
    if ($err) $e['objectifs'] = $err;
    [$pub, $err] = val_texte($data['public_cible'] ?? null, 'Le public cible', 100);
    if ($err) $e['public_cible'] = $err;
    [$interv, $err] = val_texte($data['intervenants'] ?? null, 'Les intervenants', 2000);
    if ($err) $e['intervenants'] = $err;
    [$lieu, $err] = val_texte($data['lieu_autre'] ?? null, 'Le lieu', 120);
    if ($err) $e['lieu_autre'] = $err;
    [$logiDetail, $err] = val_texte($data['logistique_detail'] ?? null, 'Le détail logistique', 1000);
    if ($err) $e['logistique_detail'] = $err;

    $dd = $data['date_debut'] ?? null;
    $df = $data['date_fin'] ?? $dd;
    $dateDebut = is_scalar($dd) ? trim((string)$dd) : '';
    $dateFin = is_scalar($df) ? trim((string)$df) : '';
    $aujourdhui = date('Y-m-d');
    if ($dateDebut === '') {
        $e['date_debut'] = 'La date de début est obligatoire.';
    } elseif (!val_date_ok($dateDebut)) {
        $e['date_debut'] = 'Date de début invalide (format AAAA-MM-JJ, jour existant).';
    } elseif (!$passeAutorise && $dateDebut < $aujourdhui) {
        $e['date_debut'] = 'La date de début ne peut pas être dans le passé.';
    } elseif ($dateDebut > date('Y-m-d', strtotime('+2 years'))) {
        $e['date_debut'] = 'La date de début est trop lointaine (2 ans maximum).';
    }
    if (!isset($e['date_debut'])) {
        if ($dateFin === '' || !val_date_ok($dateFin)) {
            $e['date_fin'] = 'Date de fin invalide (format AAAA-MM-JJ, jour existant).';
        } elseif ($dateFin < $dateDebut) {
            $e['date_fin'] = 'La date de fin doit être postérieure ou égale à la date de début.';
        } elseif ($dateFin > date('Y-m-d', strtotime($dateDebut . ' +1 year'))) {
            $e['date_fin'] = 'Une activité ne peut pas durer plus d\'un an.';
        }
    }

    $hdIn = $data['heure_debut'] ?? '09:00';
    $hfIn = $data['heure_fin'] ?? '18:00';
    $hd = is_scalar($hdIn) ? val_heure(trim((string)$hdIn)) : null;
    $hf = is_scalar($hfIn) ? val_heure(trim((string)$hfIn)) : null;
    if ($hd === null) $e['heure_debut'] = 'Heure de début invalide (format HH:MM).';
    if ($hf === null) $e['heure_fin'] = 'Heure de fin invalide (format HH:MM).';
    if ($hd !== null && $hf !== null && $dateFin === $dateDebut && $hf <= $hd) {
        $e['heure_fin'] = 'L\'heure de fin doit suivre l\'heure de début.';
    }

    $np = $data['nb_participants_prevus'] ?? null;
    $participants = null;
    if ($np !== null && $np !== '') {
        if (!is_scalar($np) || !is_numeric($np) || (float)$np != floor((float)$np) || (float)$np < 0 || (float)$np > VAL_MAX_PARTICIPANTS) {
            $e['nb_participants_prevus'] = 'Nombre de participants : entier entre 0 et ' . number_format(VAL_MAX_PARTICIPANTS, 0, ',', ' ') . '.';
        } else {
            $participants = (int)$np;
        }
    }
    $bd = $data['budget_prevu'] ?? 0;
    $budget = 0.0;
    if ($bd !== null && $bd !== '') {
        if (!is_scalar($bd) || !is_numeric($bd) || (float)$bd < 0 || (float)$bd > VAL_MAX_BUDGET) {
            $e['budget_prevu'] = 'Budget prévu : montant entre 0 et ' . number_format(VAL_MAX_BUDGET, 0, ',', ' ') . ' MAD.';
        } else {
            $budget = round((float)$bd, 2);
        }
    }

    if ($e) {
        return ['ok' => false, 'error' => reset($e), 'errors' => $e];
    }
    $logi = !empty($data['logistique_requise']) ? 1 : 0;
    return ['ok' => true, 'v' => [
        'titre' => $titre, 'type' => $type, 'description' => $desc, 'objectifs' => $obj, 'public_cible' => $pub,
        'intervenants' => $interv, 'lieu_autre' => $lieu, 'logistique_detail' => $logiDetail, 'logistique_requise' => $logi,
        'date_debut' => $dateDebut, 'date_fin' => $dateFin, 'heure_debut' => $hd, 'heure_fin' => $hf,
        'nb_participants_prevus' => $participants, 'budget_prevu' => $budget,
    ]];
}

/**
 * Salles demandées : identifiants entiers, salle existante et disponible, capacité, plage horaire d'ouverture,
 * et absence de conflit avec une réservation déjà CONFIRMÉE ou un créneau bloqué (avec propositions de salles libres).
 * Renvoie un message d'erreur, ou null si tout est correct.
 */
function val_salles(PDO $pdo, mixed $salles, string $date, string $hd, string $hf, ?int $participants, int $sauf = 0): ?string
{
    if ($salles === null || $salles === []) {
        return null;
    }
    if (!is_array($salles) || count($salles) > 10) {
        return 'Liste de salles invalide.';
    }
    $ids = [];
    foreach ($salles as $s) {
        if (!is_scalar($s) || !ctype_digit((string)$s) || (int)$s <= 0) {
            return 'Salle invalide.';
        }
        $ids[(int)$s] = true;
    }
    if (substr($hd, 0, 5) < VAL_HORAIRE_SALLE_DEBUT || substr($hf, 0, 5) > VAL_HORAIRE_SALLE_FIN) {
        return 'Les salles se réservent entre ' . VAL_HORAIRE_SALLE_DEBUT . ' et ' . VAL_HORAIRE_SALLE_FIN . '.';
    }
    $st = $pdo->prepare('SELECT id_salle, nom_salle, capacite, disponible FROM Salle WHERE id_salle = ?');
    foreach (array_keys($ids) as $id) {
        $st->execute([$id]);
        $sa = $st->fetch();
        if (!$sa) {
            return 'Salle introuvable.';
        }
        if (!(int)$sa['disponible']) {
            return "La salle {$sa['nom_salle']} est indisponible.";
        }
        if ($participants !== null && $participants > (int)$sa['capacite']) {
            return "La salle {$sa['nom_salle']} accueille {$sa['capacite']} personnes au maximum ({$participants} prévues).";
        }
        $c = salle_conflit($pdo, $id, $date, $hd, $hf, $sauf);
        if ($c !== null) {
            $prop = salles_libres_proches($pdo, $id, $date, $hd, $hf, $participants, $sauf);
            return "La salle {$sa['nom_salle']} n'est pas libre le {$date} : {$c}."
                . ($prop ? ' Salles libres sur ce créneau : ' . implode(', ', array_map(fn($p) => "{$p['nom_salle']} ({$p['capacite']} places)", $prop)) . '.' : ' Aucune autre salle n\'est libre sur ce créneau : choisissez un autre horaire.');
        }
    }
    return null;
}

/** Raison pour laquelle la salle est occupée sur [hd, hf[ (réservation confirmée ou créneau bloqué), sinon null. */
function salle_conflit(PDO $pdo, int $idSalle, string $date, string $hd, string $hf, int $sauf = 0): ?string
{
    $st = $pdo->prepare(
        "SELECT r.heure_debut_res, r.heure_fin_res FROM Reserver r
          WHERE r.id_salle = ? AND r.date_reservation = ? AND r.statut_reservation = 'CONFIRMEE' AND r.id_activite <> ?
            AND r.heure_debut_res < ? AND r.heure_fin_res > ? LIMIT 1"
    );
    $st->execute([$idSalle, $date, $sauf, $hf, $hd]);
    if ($r = $st->fetch()) {
        return 'déjà réservée de ' . substr((string)$r['heure_debut_res'], 0, 5) . ' à ' . substr((string)$r['heure_fin_res'], 0, 5);
    }
    $st = $pdo->prepare('SELECT heure_debut, heure_fin, motif FROM Creneau_bloque WHERE id_salle = ? AND date_blocage = ? AND heure_debut < ? AND heure_fin > ? LIMIT 1');
    $st->execute([$idSalle, $date, $hf, $hd]);
    if ($r = $st->fetch()) {
        return 'bloquée de ' . substr((string)$r['heure_debut'], 0, 5) . ' à ' . substr((string)$r['heure_fin'], 0, 5) . ' (' . $r['motif'] . ')';
    }
    return null;
}

/** Salles libres sur le créneau, de capacité suffisante, classées par proximité de capacité avec la salle demandée. */
function salles_libres_proches(PDO $pdo, int $idSalleDemandee, string $date, string $hd, string $hf, ?int $participants, int $sauf = 0): array
{
    $st = $pdo->prepare('SELECT capacite FROM Salle WHERE id_salle = ?');
    $st->execute([$idSalleDemandee]);
    $capRef = (int)$st->fetchColumn();
    $res = [];
    foreach ($pdo->query('SELECT id_salle, nom_salle, capacite FROM Salle WHERE disponible = 1')->fetchAll() as $s) {
        if ((int)$s['id_salle'] === $idSalleDemandee) continue;
        if ($participants !== null && $participants > (int)$s['capacite']) continue;
        if (salle_conflit($pdo, (int)$s['id_salle'], $date, $hd, $hf, $sauf) !== null) continue;
        $s['ecart'] = abs((int)$s['capacite'] - max($capRef, (int)$participants));
        $res[] = $s;
    }
    usort($res, fn($a, $b) => $a['ecart'] <=> $b['ecart']);
    return array_slice($res, 0, 3);
}
