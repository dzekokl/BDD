<?php
declare(strict_types=1);

/**
 * Mise en page commune des documents officiels générés (demande, autorisation, affiche, bilan).
 *
 * Gabarit administratif A4 :
 *   - en-tête à trois logos : ENSET (gauche), club(s) organisateur(s) (centre), ADE (droite) ;
 *   - ligne d'institution, filet bleu et jaune, bandeau de titre avec référence et date d'émission ;
 *   - sections numérotées, tableaux sobres, cadres de visa et de signature ;
 *   - pied de page répété (institution, référence, numéro de page à l'impression).
 * Les logos sont intégrés en data: URI : le document conservé reste lisible tel quel, sans dépendance.
 */

require_once __DIR__ . '/acces.php';
require_once __DIR__ . '/bilan.php';

const DOC_LOGO_ENSET = __DIR__ . '/../../assets/img/logo-enset.png';
const DOC_LOGO_ADE   = __DIR__ . '/../../assets/img/logo-ade.png';

function doc_data_uri(string $chemin): ?string
{
    if (!is_file($chemin) || filesize($chemin) > 3 * 1024 * 1024) return null;
    $mime = (string)(new finfo(FILEINFO_MIME_TYPE))->file($chemin);
    if (!in_array($mime, ['image/png', 'image/jpeg', 'image/webp'], true)) return null;
    return 'data:' . $mime . ';base64,' . base64_encode((string)file_get_contents($chemin));
}

/** Image téléversée (colonne logo) : chemin relatif « storage/photos/xxx », lu seulement dans le dossier des photos. */
function doc_logo_televerse(?string $fichier): ?string
{
    if (!$fichier) return null;
    $dir = realpath(m6_photos_dir());
    $p = $dir ? realpath($dir . '/' . basename($fichier)) : false;
    return ($p && str_starts_with($p, $dir)) ? doc_data_uri($p) : null;
}

function doc_logo_ade(): ?string
{
    $f = db()->query('SELECT logo FROM Profil_ADE WHERE id = 1')->fetchColumn();
    return doc_logo_televerse($f ?: null) ?? doc_data_uri(DOC_LOGO_ADE);
}

/** Logo du club, ou monogramme (sigle) tant qu'aucun logo n'a été téléversé. */
function doc_logo_club_html(array $club): string
{
    $st = db()->prepare('SELECT logo FROM Club WHERE id_club = ?');
    $st->execute([(int)$club['id_club']]);
    $uri = doc_logo_televerse($st->fetchColumn() ?: null);
    if ($uri) return '<img class="lg lg-club" src="' . $uri . '" alt="' . m6_esc($club['nom_club']) . '">';
    return '<div class="mono" title="' . m6_esc($club['nom_club']) . '">' . m6_esc(mb_substr((string)$club['sigle'], 0, 6)) . '</div>';
}

function doc_date(?string $iso): string
{
    if (!$iso || !preg_match('/^(\d{4})-(\d{2})-(\d{2})/', $iso, $m)) return (string)$iso;
    return "{$m[3]}/{$m[2]}/{$m[1]}";
}

function doc_dh(float|string|null $v): string
{
    return number_format((float)$v, 2, ',', ' ') . ' DH';
}

function doc_dh_fr_nbsp(float|string|null $v): string
{
    return str_replace(' ', "\u{202F}", doc_dh($v));
}

/** Ligne « libellé : valeur » d'un tableau d'identification. */
function doc_kv(array $lignes): string
{
    $h = '';
    foreach ($lignes as [$k, $v]) {
        if ($v === null || $v === '') continue;
        $h .= '<tr><th>' . m6_esc($k) . '</th><td>' . $v . '</td></tr>';   // $v est déjà échappé par l'appelant
    }
    return '<table class="kv">' . $h . '</table>';
}

function doc_section(int $n, string $titre, string $contenu): string
{
    return '<section class="sec"><h2><span class="num">' . $n . '</span>' . m6_esc($titre) . '</h2>' . $contenu . '</section>';
}

/** Cadres de signature : [[titre, sous-titre facultatif], ...]. */
function doc_signatures(array $cadres): string
{
    $h = '';
    foreach ($cadres as $c) {
        $h .= '<div class="box"><strong>' . m6_esc($c[0]) . '</strong>'
            . (isset($c[1]) ? '<span class="sub">' . m6_esc($c[1]) . '</span>' : '')
            . '<span class="ligne">Date :</span><span class="zone">Signature et cachet</span></div>';
    }
    return '<div class="signatures">' . $h . '</div>';
}

/**
 * @param array  $opts  clubs (liste Club), reference, libelle (type de document), titre_page
 */
function doc_page(string $titreDoc, string $corps, array $opts = [], string $cssSupp = ''): string
{
    $enset = doc_data_uri(DOC_LOGO_ENSET);
    $ade   = doc_logo_ade();
    $clubs = $opts['clubs'] ?? [];
    $centre = '';
    foreach (array_slice($clubs, 0, 3) as $c) $centre .= doc_logo_club_html($c);
    $ref = (string)($opts['reference'] ?? '');
    $libelle = (string)($opts['libelle'] ?? 'Document officiel');
    $date = doc_date(date('Y-m-d'));
    $t = m6_esc($opts['titre_page'] ?? $titreDoc);
    $imgEnset = $enset ? '<img class="lg lg-enset" src="' . $enset . '" alt="ENSET Mohammedia">' : '<strong>ENSET</strong>';
    $imgAde   = $ade ? '<img class="lg lg-ade" src="' . $ade . '" alt="ADE ENSET Mohammedia">' : '<strong>ADE</strong>';
    $refHtml = $ref !== '' ? '<span>Réf. <strong>' . m6_esc($ref) . '</strong></span>' : '';
    $pied = 'ENSET Mohammedia · Vie Étudiante' . ($ref !== '' ? ' · ' . m6_esc($ref) : '');

    return <<<HTML
<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{$t}</title>
<style>
  :root { --bleu: #0f3d75; --bleu-clair: #e8eef7; --or: #f5b800; --gris: #5b6472; --trait: #c3cad6; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, Helvetica, sans-serif; margin: 0; color: #1c2430; background: #e9ecf1; font-size: 13.5px; line-height: 1.5; }
  .barre { max-width: 794px; margin: 14px auto 0; display: flex; justify-content: flex-end; }
  .barre button { padding: 8px 18px; font-size: 14px; cursor: pointer; border: 0; background: var(--bleu); color: #fff; border-radius: 4px; }
  .page { width: 794px; max-width: 100%; margin: 14px auto 28px; background: #fff; padding: 34px 48px 28px; box-shadow: 0 2px 10px rgba(0,0,0,.18); }
  .entete { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .entete .centre { display: flex; align-items: center; justify-content: center; gap: 14px; flex: 1; }
  .lg { display: block; object-fit: contain; }
  .lg-enset { height: 62px; } .lg-ade { height: 70px; } .lg-club { height: 62px; max-width: 120px; }
  .mono { min-width: 62px; height: 62px; padding: 0 8px; display: flex; align-items: center; justify-content: center; border: 2px solid var(--bleu); border-radius: 50%; color: var(--bleu); font-weight: 800; font-size: 15px; letter-spacing: .5px; }
  .institution { text-align: center; margin-top: 8px; font-size: 10.5px; color: var(--gris); text-transform: uppercase; letter-spacing: .6px; }
  .filet { height: 4px; margin: 8px 0 18px; background: linear-gradient(to right, var(--bleu) 0 82%, var(--or) 82% 100%); border-radius: 2px; }
  .titre { background: var(--bleu); color: #fff; padding: 12px 16px; border-radius: 3px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
  .titre h1 { margin: 0; font-size: 17px; letter-spacing: .8px; text-transform: uppercase; border: 0; padding: 0; color: #fff; }
  .titre .infos { font-size: 11.5px; text-align: right; display: flex; flex-direction: column; gap: 1px; white-space: nowrap; }
  .sujet { margin: 14px 0 4px; font-size: 19px; font-weight: 700; color: var(--bleu); }
  .sec { margin-top: 16px; break-inside: avoid; }
  .sec h2 { display: flex; align-items: center; gap: 8px; font-size: 13.5px; text-transform: uppercase; letter-spacing: .5px; color: var(--bleu); margin: 0 0 7px; padding-bottom: 4px; border-bottom: 1px solid var(--trait); }
  .sec h2 .num { display: inline-flex; width: 21px; height: 21px; border-radius: 50%; background: var(--or); color: #1c2430; font-size: 12px; font-weight: 800; align-items: center; justify-content: center; }
  .sec p { margin: 4px 0; text-align: justify; }
  .sec ul { margin: 4px 0; padding-left: 20px; }
  table { border-collapse: collapse; width: 100%; }
  table.kv th { width: 32%; text-align: left; background: var(--bleu-clair); color: var(--bleu); font-weight: 600; }
  table.kv th, table.kv td { border: 1px solid var(--trait); padding: 5px 10px; vertical-align: top; }
  table.liste th { background: var(--bleu); color: #fff; font-weight: 600; text-align: left; padding: 6px 9px; font-size: 12.5px; }
  table.liste td { border-bottom: 1px solid var(--trait); padding: 5px 9px; }
  table.liste tr:nth-child(even) td { background: #f6f8fb; }
  .chiffres { display: flex; gap: 10px; margin: 4px 0; }
  .chiffres .c { flex: 1; border: 1px solid var(--trait); border-top: 3px solid var(--or); border-radius: 3px; padding: 8px 10px; text-align: center; }
  .chiffres .c b { display: block; font-size: 20px; color: var(--bleu); }
  .chiffres .c span { font-size: 11px; color: var(--gris); text-transform: uppercase; letter-spacing: .4px; }
  .signatures { display: flex; gap: 12px; margin-top: 22px; break-inside: avoid; }
  .box { flex: 1; border: 1px solid var(--bleu); border-radius: 3px; min-height: 112px; padding: 8px 10px; display: flex; flex-direction: column; font-size: 12px; }
  .box strong { color: var(--bleu); } .box .sub { color: var(--gris); font-size: 11px; }
  .box .ligne { margin-top: 10px; color: var(--gris); } .box .zone { margin-top: auto; color: #9aa3b0; font-size: 10.5px; text-align: center; border-top: 1px dashed var(--trait); padding-top: 3px; }
  .lieu-fait { margin-top: 20px; text-align: right; }
  small, .note { color: var(--gris); }
  .pied { margin-top: 22px; padding-top: 6px; border-top: 1px solid var(--trait); font-size: 10.5px; color: var(--gris); display: flex; justify-content: space-between; gap: 12px; }
  {$cssSupp}
  @page { size: A4; margin: 9mm 12mm 14mm; @bottom-right { font-family: Arial, Helvetica, sans-serif; content: "Page " counter(page) " / " counter(pages); font-size: 9pt; color: #5b6472; } }
  @media print {
    body { background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 9.5pt; line-height: 1.4; }
    .barre, .no-print { display: none !important; }
    .page { box-shadow: none; margin: 0; width: auto; padding: 0; }
    .sec { margin-top: 11px; } .sec h2 { font-size: 10.5pt; margin-bottom: 5px; }
    table.kv th, table.kv td { padding: 3px 9px; } table.liste td, table.liste th { padding: 3px 8px; }
    .sujet { margin-top: 10px; font-size: 15pt; } .filet { margin-bottom: 12px; }
    .box { min-height: 78px; } .signatures { margin-top: 10px; } .pied { margin-top: 8px; } .chiffres .c { padding: 5px 8px; } .chiffres .c b { font-size: 16pt; }
    .lg-enset { height: 54px; } .lg-ade { height: 60px; } .lg-club, .mono { height: 54px; }
  }
</style>
</head>
<body>
<div class="barre no-print"><button type="button" onclick="window.print()">Imprimer / enregistrer en PDF</button></div>
<div class="page">
  <header>
    <div class="entete">{$imgEnset}<div class="centre">{$centre}</div>{$imgAde}</div>
    <div class="institution">Université Hassan II · ENSET Mohammedia · Vie Étudiante</div>
    <div class="filet"></div>
    <div class="titre"><h1>{$libelle}</h1><div class="infos">{$refHtml}<span>Émis le {$date}</span></div></div>
  </header>
{$corps}
  <footer class="pied"><span>{$pied}</span><span>Document généré par la plateforme N7SL</span></footer>
</div>
</body>
</html>
HTML;
}

/* ------------------------------------------------------------------ */
/*  Données complémentaires                                            */
/* ------------------------------------------------------------------ */

/** Visas acceptés, dans l'ordre du circuit : [libellé d'étape, nom, date]. */
function doc_visas(int $idActivite): array
{
    $st = db()->prepare(
        "SELECT et.libelle_etape, CONCAT(p.prenom, ' ', p.nom) AS nom, v.date_decision, c.sigle
           FROM Validation v
           JOIN Etape et ON et.id_etape = v.id_etape
           JOIN Personne p ON p.id_personne = v.id_personne
           LEFT JOIN Club c ON c.id_club = v.id_club
          WHERE v.id_activite = ? AND v.decision = 'ACCEPTE'
          ORDER BY et.ordre_etape, v.date_decision"
    );
    $st->execute([$idActivite]);
    return $st->fetchAll();
}

function doc_parrains_clubs(array $clubs): array
{
    if (!$clubs) return [];
    $ids = implode(',', array_map(static fn($c) => (int)$c['id_club'], $clubs));
    return db()->query(
        "SELECT DISTINCT CONCAT(p.prenom, ' ', p.nom) AS nom, pa.grade
           FROM Parrainer pr JOIN Parrain pa ON pa.id_parrain = pr.id_parrain JOIN Personne p ON p.id_personne = pa.id_personne
          WHERE pr.id_club IN ($ids) AND (pr.date_fin_parrainage IS NULL OR pr.date_fin_parrainage >= CURDATE())"
    )->fetchAll();
}

/* ------------------------------------------------------------------ */
/*  Les quatre documents                                               */
/* ------------------------------------------------------------------ */

function doc_periode(array $a): string
{
    $h = substr((string)$a['heure_debut'], 0, 5) . ' – ' . substr((string)$a['heure_fin'], 0, 5);
    return $a['date_debut'] === $a['date_fin']
        ? 'Le ' . doc_date($a['date_debut']) . ', de ' . $h
        : 'Du ' . doc_date($a['date_debut']) . ' au ' . doc_date($a['date_fin']) . ', de ' . $h;
}

function doc_lieu(array $d, bool $court = false): string
{
    $a = $d['activite'];
    $groupes = [];   // salle + créneau horaire => dates
    foreach ($d['salles'] as $s) {
        $cle = $s['code'] . '|' . substr((string)$s['heure_debut_res'], 0, 5) . '|' . substr((string)$s['heure_fin_res'], 0, 5) . '|' . $s['statut_reservation'];
        $groupes[$cle]['s'] = $s;
        $groupes[$cle]['dates'][] = (string)$s['date_reservation'];
    }
    $l = [];
    foreach ($groupes as $g) {
        $s = $g['s'];
        $nom = m6_esc($s['nom_salle']) . (!$court && $s['batiment'] ? ' - ' . m6_esc($s['batiment']) : '');
        if ($court) { $l[] = $nom; continue; }
        $dates = $g['dates'];
        $quand = count($dates) > 1 ? doc_date(min($dates)) . ' au ' . doc_date(max($dates)) : doc_date($dates[0]);
        $etat = $s['statut_reservation'] === 'CONFIRMEE' ? '' : ' · en attente de confirmation';
        $l[] = $nom . ' <small>(' . $quand . ', ' . substr((string)$s['heure_debut_res'], 0, 5) . '–' . substr((string)$s['heure_fin_res'], 0, 5) . $etat . ')</small>';
    }
    if (!empty($a['lieu_autre'])) $l[] = m6_esc($a['lieu_autre']);
    return $l ? implode('<br>', array_unique($l)) : '<small>À confirmer</small>';
}

function doc_clubs_texte(array $clubs): string
{
    if (!$clubs) return 'Association des Étudiants (ADE)';
    return implode('<br>', array_map(static fn($c) => m6_esc($c['nom_club']) . ' <small>[' . m6_esc($c['sigle']) . ']' . ((int)$c['est_initiateur'] ? ' · initiateur' : '') . '</small>', $clubs));
}

function doc_identification(array $d, bool $avecBudget = true): string
{
    $a = $d['activite'];
    return doc_kv([
        ['Intitulé', m6_esc($a['titre'])],
        ['Type d\'activité', m6_esc($a['type'])],
        ['Organisateur(s)', doc_clubs_texte($d['clubs'])],
        ['Date et horaires', m6_esc(doc_periode($a))],
        ['Lieu', doc_lieu($d)],
        ['Public cible', m6_esc((string)($a['public_cible'] ?? ''))],
        ['Effectif prévu', $a['nb_participants_prevus'] !== null ? (int)$a['nb_participants_prevus'] . ' participants' : ''],
        $avecBudget ? ['Budget prévisionnel', m6_esc(doc_dh($a['budget_prevu']))] : ['', ''],
    ]);
}

function doc_opts(array $d, string $libelle, string $titrePage): array
{
    $a = $d['activite'];
    return ['clubs' => $d['clubs'], 'reference' => (string)($a['reference'] ?? ('#' . $a['id_activite'])), 'libelle' => $libelle, 'titre_page' => $titrePage . ' - ' . $a['titre']];
}

/** Tableau « Désignation / Qté / Signature » du modèle d'imprimé (lignes vides ajoutées pour compléter à la main). */
function doc_table_besoins(array $lignes, int $minLignes = 3): string
{
    $h = '';
    foreach ($lignes as $b) {
        $q = (int)$b['quantite'];
        $txt = m6_esc($b['designation']);
        if ($b['approuve'] !== null && (int)$b['approuve'] === 0) { $txt .= ' <small>(non retenu par l\'ADE)</small>'; $q = 0; }
        elseif (isset($b['approuve_admin']) && $b['approuve_admin'] !== null && (int)$b['approuve_admin'] === 0) { $txt .= ' <small>(non accordé par la Responsable VE)</small>'; $q = 0; }
        elseif ($b['approuve'] !== null && $b['quantite_approuvee'] !== null) { $q = (int)$b['quantite_approuvee']; }
        $h .= '<tr><td>' . $txt . '</td><td class="c">' . ($q > 0 ? $q : '-') . '</td><td></td></tr>';
    }
    for ($i = count($lignes); $i < $minLignes; $i++) $h .= '<tr><td>&nbsp;</td><td></td><td></td></tr>';
    return '<table class="liste cadre"><tr><th>Désignation</th><th style="width:70px">Qté</th><th style="width:130px">Signature</th></tr>' . $h . '</table>';
}

function doc_cases(string $actuel, array $choix): string
{
    $h = '';
    foreach ($choix as $k => $lib) $h .= '<span class="case"><i>' . ($k === $actuel ? '&#10003;' : '') . '</i>' . m6_esc($lib) . '</span>';
    return $h;
}

function m6_html_demande(array $d): string
{
    $a = $d['activite'];
    $mat = array_values(array_filter($d['besoins'] ?? [], static fn($b) => $b['categorie'] === 'MATERIEL'));
    $log = array_values(array_filter($d['besoins'] ?? [], static fn($b) => $b['categorie'] === 'LOGISTIQUE'));
    $org = '';
    foreach (($d['organisateurs'] ?? []) as $o) {
        $org .= '<tr><td>' . m6_esc($o['nom']) . '</td><td>' . m6_esc($o['prenom']) . '</td><td>' . m6_esc((string)$o['filiere']) . '</td><td>' . m6_esc((string)$o['niveau']) . '</td><td>' . m6_esc(trim((string)($o['telephone'] ?: $o['email']))) . '</td></tr>';
    }
    for ($i = count($d['organisateurs'] ?? []); $i < 3; $i++) $org .= '<tr><td>&nbsp;</td><td></td><td></td><td></td><td></td></tr>';
    $type = !$d['clubs'] ? 'AUTRE' : 'CLUB';
    $deb = doc_date($a['date_debut']) . ' ' . substr((string)$a['heure_debut'], 0, 5);
    $fin = doc_date($a['date_fin']) . ' ' . substr((string)$a['heure_fin'], 0, 5);
    $nomsClubs = $d['clubs'] ? implode(', ', array_map(static fn($c) => m6_esc($c['nom_club']), $d['clubs'])) : 'Association des Étudiants (ADE)';
    $corps = '<div class="sujet">' . m6_esc($a['titre']) . '</div>'
        . doc_kv([
            ['Nom du Club', $nomsClubs],
            ['Intitulé', m6_esc($a['titre'])],
            ['Date et heure', '<strong>De :</strong> ' . m6_esc($deb) . ' &nbsp; <strong>À :</strong> ' . m6_esc($fin)],
            ['Lieu', doc_lieu($d)],
            ['Programme en pièce jointe', doc_cases('OUI', ['OUI' => 'OUI', 'NON' => 'NON'])],
            ['Organisateur', doc_cases($type, ['CLUB' => 'CLUB', 'PROJET PERSONNEL' => 'PROJET PERSONNEL', 'PROJET INNOVATION' => 'PROJET INNOVATION', 'AUTRE' => 'AUTRE'])],
        ])
        . doc_section(1, 'Objectif', '<p>' . nl2br(m6_esc(trim((string)$a['objectifs']) !== '' ? (string)$a['objectifs'] : (string)$a['description'])) . '</p>')
        . doc_section(2, 'Public cible', '<p>' . m6_esc((string)($a['public_cible'] ?? '')) . ($a['nb_participants_prevus'] !== null ? ' - ' . (int)$a['nb_participants_prevus'] . ' participants prévus' : '') . '</p><p class="note">Joindre la liste de présence avec photo.</p>');
    if (!empty($a['intervenants'])) $corps .= '<p style="margin-top:8px"><strong>Intervenants :</strong> ' . nl2br(m6_esc((string)$a['intervenants'])) . '</p>';
    $corps .= doc_section(3, 'Ressources nécessaires',
        '<h3 class="sous">Matériel</h3>' . doc_table_besoins($mat)
        . '<h3 class="sous">Logistique</h3>' . doc_table_besoins($log)
        . ((int)($a['logistique_requise'] ?? 0) === 1 && trim((string)$a['logistique_detail']) !== '' ? '<p class="note">Autres besoins : ' . m6_esc((string)$a['logistique_detail']) . '</p>' : ''))
        . doc_section(4, 'Remarques supplémentaires', '<div class="remarques">' . (trim((string)($a['description'] ?? '')) !== '' ? nl2br(m6_esc((string)$a['description'])) : '&nbsp;') . '</div>')
        . doc_section(5, 'Organisateurs', '<table class="liste cadre"><tr><th>Nom</th><th>Prénom</th><th>Filière</th><th>Niveau</th><th>Contact</th></tr>' . $org . '</table>');
    $par = doc_parrains_clubs($d['clubs']);
    $cadres = [['Le Président du club'], ['La marraine / Le parrain', $par ? implode(', ', array_column($par, 'nom')) : ''], ['L\'ADE'], ['Le Vice-Directeur', 'Affaires étudiantes']];
    if (!$d['clubs']) $cadres = [['L\'ADE'], ['Le Vice-Directeur', 'Affaires étudiantes']];
    $corps .= doc_section(6, 'Avis et décisions', doc_signatures($cadres));
    $css = '.case { display: inline-flex; align-items: center; gap: 5px; margin-right: 16px; } .case i { display: inline-block; width: 14px; height: 14px; border: 1.5px solid var(--bleu); text-align: center; line-height: 12px; font-style: normal; font-size: 12px; font-weight: 800; color: var(--bleu); }
            h3.sous { margin: 8px 0 4px; font-size: 12.5px; color: var(--bleu); } table.cadre td, table.cadre th { border: 1px solid var(--trait); } td.c { text-align: center; } .remarques { border: 1px solid var(--trait); min-height: 54px; padding: 6px 10px; }';
    return doc_page($a['titre'], $corps, doc_opts($d, 'Imprimé d\'activité', 'Demande'), $css);
}

function m6_html_autorisation(array $d): string
{
    $a = $d['activite'];
    $ref = (string)($a['reference'] ?? ('#' . $a['id_activite']));
    $visas = '';
    foreach (doc_visas((int)$a['id_activite']) as $v) {
        $visas .= '<tr><td>' . m6_esc(preg_replace('/ \(si logistique requise\)/', '', $v['libelle_etape'])) . ($v['sigle'] ? ' <small>(' . m6_esc($v['sigle']) . ')</small>' : '') . '</td><td>' . m6_esc($v['nom']) . '</td><td>' . doc_date((string)$v['date_decision']) . '</td></tr>';
    }
    $corps = '<div class="sujet">Autorisation n° AUT-' . m6_esc($ref) . '</div>'
        . '<p style="margin:10px 0">Vu la demande déposée par ' . ($d['clubs'] ? 'le(s) club(s) organisateur(s)' : 'l\'Association des Étudiants (ADE)')
        . ' et après examen par la chaîne de validation (parrainage, ADE, Responsable de la Vie Estudiantine, Vice-Direction'
        . ((int)($a['logistique_requise'] ?? 0) === 1 ? ', Secrétariat Général' : '') . '), la Direction de l\'ENSET Mohammedia '
        . '<strong>autorise</strong> la tenue de l\'activité désignée ci-dessous, dans les conditions précisées.</p>'
        . doc_section(1, 'Activité autorisée', doc_identification($d, false))
        . ($visas !== '' ? doc_section(2, 'Visas obtenus', '<table class="liste"><tr><th>Étape</th><th>Visé par</th><th>Date</th></tr>' . $visas . '</table>') : '')
        . doc_section($visas !== '' ? 3 : 2, 'Conditions', '<ul><li>Les organisateurs veillent au respect du règlement intérieur et à la sécurité des participants.</li>'
            . '<li>Les locaux sont remis en état à l\'issue de l\'activité.</li>'
            . '<li>Un bilan d\'activité est déposé sur la plateforme après l\'événement.</li></ul>')
        . '<div class="lieu-fait">Fait à Mohammedia, le ' . doc_date(date('Y-m-d')) . '</div>'
        . doc_signatures([['La Vice-Direction Vie Étudiante, Entrepreneuriat et Inclusion', 'Le Vice-Directeur'], ['Cachet de l\'établissement']]);
    return doc_page($a['titre'], $corps, doc_opts($d, 'Autorisation d\'activité', 'Autorisation'));
}

function m6_html_affiche(array $d): string
{
    $a = $d['activite'];
    $clubs = implode(' · ', array_map(static fn($c) => m6_esc($c['nom_club']), $d['clubs'])) ?: 'Association des Étudiants (ADE)';
    $lieu = doc_lieu($d, true);
    $css = '.page { min-height: 1040px; display: flex; flex-direction: column; } @media print { .page { min-height: 245mm; } }
            .affiche { text-align: center; flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 22px; padding: 20px 0; }
            .affiche .org { color: var(--gris); letter-spacing: 3px; text-transform: uppercase; font-size: 13px; }
            .affiche .type { display: inline-block; align-self: center; background: var(--or); color: #1c2430; font-weight: 800; letter-spacing: 2px; text-transform: uppercase; padding: 4px 16px; border-radius: 20px; font-size: 13px; }
            .affiche h2 { font-size: 46px; line-height: 1.1; color: var(--bleu); margin: 0; border: 0; text-transform: none; display: block; }
            .affiche .cartes { display: flex; gap: 14px; justify-content: center; }
            .affiche .carte { flex: 1; max-width: 300px; border: 2px solid var(--bleu); border-radius: 6px; padding: 12px; }
            .affiche .carte small { display: block; text-transform: uppercase; letter-spacing: 1.5px; font-size: 10.5px; margin-bottom: 4px; }
            .affiche .carte b { font-size: 17px; color: var(--bleu); }
            .affiche .desc { font-size: 16px; line-height: 1.55; max-width: 560px; margin: 0 auto; }
            .affiche .public { font-weight: 700; color: var(--bleu); font-size: 16px; }';
    $quand = $a['date_debut'] === $a['date_fin'] ? doc_date($a['date_debut']) : doc_date($a['date_debut']) . ' → ' . doc_date($a['date_fin']);
    $corps = '<div class="affiche">'
        . '<div class="org">' . $clubs . ' présente</div>'
        . '<div class="type">' . m6_esc($a['type']) . '</div>'
        . '<h2>' . m6_esc($a['titre']) . '</h2>'
        . '<div class="cartes"><div class="carte"><small>Date</small><b>' . m6_esc($quand) . '</b></div>'
        . '<div class="carte"><small>Horaire</small><b>' . m6_esc(substr((string)$a['heure_debut'], 0, 5) . ' – ' . substr((string)$a['heure_fin'], 0, 5)) . '</b></div>'
        . '<div class="carte"><small>Lieu</small><b>' . $lieu . '</b></div></div>'
        . '<div class="desc">' . nl2br(m6_esc((string)$a['description'])) . '</div>'
        . ($a['public_cible'] ? '<div class="public">Ouvert à : ' . m6_esc($a['public_cible']) . '</div>' : '')
        . '</div>';
    return doc_page($a['titre'], $corps, doc_opts($d, 'Affiche de l\'activité', 'Affiche'), $css);
}

function m6_html_bilan(array $d): ?string
{
    $a = $d['activite'];
    $b = $d['bilan'];
    if (!$b) return null;
    $ecart = (float)$b['budget_reel'] - (float)$a['budget_prevu'];
    $pres = $d['presences'] ?? [];
    $nbPres = count(array_filter($pres, static fn($p) => (int)$p['present'] === 1));
    $nomsClubs = $d['clubs'] ? implode(', ', array_map(static fn($c) => m6_esc($c['nom_club']), $d['clubs'])) : 'Association des Étudiants (ADE)';
    $par = doc_parrains_clubs($d['clubs']);

    $prix = '';
    foreach ($d['prix'] as $p) {
        $prix .= '<tr><td>' . m6_esc((string)($p['rang'] ?? '')) . '</td><td>' . m6_esc($p['intitule']) . '</td><td>' . m6_esc((string)$p['laureat'])
            . '</td><td>' . ($p['montant'] !== null ? m6_esc(doc_dh($p['montant'])) : '-') . '</td></tr>';
    }
    $org = '';
    foreach (($d['organisateurs'] ?? []) as $o) {
        $org .= '<tr><td>' . m6_esc($o['prenom'] . ' ' . $o['nom']) . '</td><td>' . m6_esc((string)$o['fonction']) . '</td><td>' . m6_esc((string)$o['filiere']) . '</td><td>' . m6_esc((string)$o['niveau']) . '</td></tr>';
    }
    $ressources = '';
    foreach (($d['besoins'] ?? []) as $r) {
        $ressources .= '<tr><td>' . m6_esc($r['designation']) . '</td><td>' . ($r['categorie'] === 'LOGISTIQUE' ? 'Logistique' : 'Matériel') . '</td><td class="c">' . (int)($r['approuve'] !== null && $r['quantite_approuvee'] !== null ? $r['quantite_approuvee'] : $r['quantite']) . '</td></tr>';
    }
    $lignesPres = '';
    foreach ($pres as $i => $p) {
        $lignesPres .= '<tr><td class="c">' . ($i + 1) . '</td><td>' . m6_esc($p['nom'] . ' ' . $p['prenom']) . '</td><td>' . m6_esc((string)$p['cne']) . '</td><td>' . m6_esc((string)$p['filiere']) . '</td><td class="c">' . ((int)$p['present'] === 1 ? 'Présent' : 'Absent') . '</td></tr>';
    }
    $images = '';
    foreach (($d['photos'] ?? []) as $ph) {
        $uri = doc_logo_televerse((string)$ph['fichier']);
        if ($uri) $images .= '<figure><img src="' . $uri . '" alt=""><figcaption>' . m6_esc((string)$ph['legende']) . '</figcaption></figure>';
    }
    $logoClub = $d['clubs'] ? doc_logo_club_html($d['clubs'][0]) : '';
    $enset = doc_data_uri(DOC_LOGO_ENSET); $ade = doc_logo_ade();
    $annee = (int)substr((string)$a['date_debut'], 5, 2) >= 9 ? substr((string)$a['date_debut'], 0, 4) . '/' . ((int)substr((string)$a['date_debut'], 0, 4) + 1) : ((int)substr((string)$a['date_debut'], 0, 4) - 1) . '/' . substr((string)$a['date_debut'], 0, 4);

    $couverture = '<section class="couverture"><div class="logos">' . ($enset ? '<img src="' . $enset . '" alt="">' : '') . $logoClub . ($ade ? '<img src="' . $ade . '" alt="">' : '') . '</div>'
        . '<div class="surtitre">Compte rendu d\'activité</div><h2>' . m6_esc($a['titre']) . '</h2>'
        . '<p class="club">' . $nomsClubs . '</p><p class="annee">Année universitaire ' . m6_esc($annee) . '</p><p class="periode">' . m6_esc(doc_periode($a)) . '</p></section>';

    $tdm = '<ol class="tdm"><li>Introduction générale</li><li>Chapitre 1 - Présentation de l\'activité</li><li>Chapitre 2 - Organisation et déroulement</li><li>Chapitre 3 - Équipe organisatrice et collaboration</li><li>Chapitre 4 - Participation et liste de présence</li><li>Chapitre 5 - Retour en images</li><li>Conclusion générale</li></ol>';

    $corps = $couverture
        . doc_section(1, 'Remerciements', '<p>Les organisateurs remercient la Direction de l\'ENSET Mohammedia, la Vice-Direction chargée des affaires étudiantes, l\'Association des Étudiants'
            . ($par ? ', ' . m6_esc(implode(', ', array_column($par, 'nom'))) . ' (marraine / parrain)' : '') . ' ainsi que toutes les personnes qui ont contribué à la réussite de « ' . m6_esc($a['titre']) . ' ».</p>')
        . doc_section(2, 'Table des matières', $tdm)
        . doc_section(3, 'Introduction générale', '<p>' . nl2br(m6_esc((string)$a['description'])) . '</p>')
        . doc_section(4, 'Chapitre 1 - Présentation de l\'activité', doc_identification($d, false)
            . '<div class="chiffres" style="margin-top:8px"><div class="c"><b>' . (int)$b['nb_participants_reel'] . '</b><span>Participants (prévu : ' . m6_esc((string)($a['nb_participants_prevus'] ?? '-')) . ')</span></div>'
            . '<div class="c"><b>' . (int)$b['nb_invites'] . '</b><span>Invités</span></div>'
            . '<div class="c"><b>' . m6_esc(doc_dh_fr_nbsp($b['budget_reel'])) . '</b><span>Budget réel (prévu : ' . m6_esc(doc_dh_fr_nbsp($a['budget_prevu'])) . ')</span></div>'
            . '<div class="c"><b>' . ($ecart > 0 ? '+' : '') . m6_esc(doc_dh_fr_nbsp($ecart)) . '</b><span>Écart budgétaire</span></div></div>'
            . (trim((string)$a['objectifs']) !== '' ? '<p><strong>Objectifs :</strong> ' . nl2br(m6_esc((string)$a['objectifs'])) . '</p>' : ''))
        . doc_section(5, 'Chapitre 2 - Organisation et déroulement', '<p>' . nl2br(m6_esc((string)$b['resume'])) . '</p>'
            . ($ressources !== '' ? '<h3 class="sous">Ressources mobilisées</h3><table class="liste cadre"><tr><th>Désignation</th><th>Catégorie</th><th style="width:70px">Qté</th></tr>' . $ressources . '</table>' : '')
            . '<h3 class="sous">Points forts</h3><p>' . (trim((string)$b['points_forts']) !== '' ? nl2br(m6_esc((string)$b['points_forts'])) : '-') . '</p>'
            . '<h3 class="sous">Difficultés rencontrées</h3><p>' . (trim((string)$b['difficultes']) !== '' ? nl2br(m6_esc((string)$b['difficultes'])) : '-') . '</p>')
        . doc_section(6, 'Chapitre 3 - Équipe organisatrice et collaboration',
            '<p>Clubs : ' . $nomsClubs . '.</p>' . ($org !== '' ? '<table class="liste cadre"><tr><th>Nom</th><th>Fonction</th><th>Filière</th><th>Niveau</th></tr>' . $org . '</table>' : ''))
        . doc_section(7, 'Chapitre 4 - Participation et liste de présence',
            '<div class="chiffres"><div class="c"><b>' . count($pres) . '</b><span>Inscrits pointés</span></div><div class="c"><b>' . $nbPres . '</b><span>Présents</span></div><div class="c"><b>' . (count($pres) ? round($nbPres * 100 / count($pres)) : 0) . ' %</b><span>Taux de présence</span></div></div>'
            . ($lignesPres !== '' ? '<table class="liste cadre"><tr><th style="width:36px">N°</th><th>Nom et prénom</th><th>CNE</th><th>Filière</th><th style="width:80px">Statut</th></tr>' . $lignesPres . '</table>' : '<p class="note">Aucun pointage enregistré.</p>')
            . ($prix !== '' ? '<h3 class="sous">Prix et récompenses</h3><table class="liste"><tr><th>Rang</th><th>Intitulé</th><th>Lauréat</th><th>Montant</th></tr>' . $prix . '</table>' : ''))
        . doc_section(8, 'Chapitre 5 - Retour en images', $images !== '' ? '<div class="galerie">' . $images . '</div>' : '<p class="note">Aucune photo jointe.</p>')
        . doc_section(9, 'Conclusion générale', '<p>' . nl2br(m6_esc((string)$b['resume'])) . '</p>')
        . '<p class="note" style="margin-top:14px">Compte rendu saisi le ' . doc_date((string)$b['date_saisie']) . '.</p>'
        . doc_signatures($d['clubs'] ? [['Le Président du club'], ['La marraine / Le parrain', $par ? implode(', ', array_column($par, 'nom')) : ''], ['Vie Étudiante', 'Visa de réception']] : [['L\'ADE'], ['Vie Étudiante', 'Visa de réception']]);
    $css = '.couverture { text-align: center; padding: 26px 0 18px; border: 2px solid var(--bleu); border-radius: 6px; margin: 16px 0 6px; break-after: page; }
            .couverture .logos { display: flex; justify-content: center; align-items: center; gap: 28px; margin-bottom: 18px; } .couverture .logos img { height: 78px; object-fit: contain; }
            .couverture .surtitre { text-transform: uppercase; letter-spacing: 3px; color: var(--gris); font-size: 13px; } .couverture h2 { font-size: 32px; color: var(--bleu); margin: 10px 24px; border: 0; display: block; text-transform: none; }
            .couverture .club { font-size: 17px; font-weight: 700; } .couverture .annee, .couverture .periode { color: var(--gris); margin: 4px 0; }
            h3.sous { margin: 10px 0 4px; font-size: 12.5px; color: var(--bleu); } table.cadre td, table.cadre th { border: 1px solid var(--trait); } td.c { text-align: center; }
            ol.tdm { margin: 4px 0; padding-left: 22px; line-height: 1.9; } .galerie { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; } .galerie figure { margin: 0; break-inside: avoid; } .galerie img { width: 100%; height: 120px; object-fit: cover; border: 1px solid var(--trait); } .galerie figcaption { font-size: 10.5px; color: var(--gris); }';
    return doc_page($a['titre'], $corps, doc_opts($d, 'Compte rendu d\'activité', 'Bilan'), $css);
}
