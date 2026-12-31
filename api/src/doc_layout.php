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
        $nom = m6_esc($s['nom_salle']) . (!$court && $s['batiment'] ? ' — ' . m6_esc($s['batiment']) : '');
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
    return ['clubs' => $d['clubs'], 'reference' => (string)($a['reference'] ?? ('#' . $a['id_activite'])), 'libelle' => $libelle, 'titre_page' => $titrePage . ' — ' . $a['titre']];
}

function m6_html_demande(array $d): string
{
    $a = $d['activite'];
    $corps = '<div class="sujet">' . m6_esc($a['titre']) . '</div>'
        . doc_section(1, 'Identification de l\'activité', doc_identification($d))
        . doc_section(2, 'Description', '<p>' . nl2br(m6_esc((string)$a['description'])) . '</p>')
        . doc_section(3, 'Objectifs', '<p>' . nl2br(m6_esc((string)$a['objectifs'])) . '</p>');
    $n = 4;
    if (!empty($a['intervenants'])) $corps .= doc_section($n++, 'Intervenants', '<p>' . nl2br(m6_esc((string)$a['intervenants'])) . '</p>');
    if ((int)($a['logistique_requise'] ?? 0) === 1) {
        $corps .= doc_section($n++, 'Besoins logistiques', '<p>' . nl2br(m6_esc((string)($a['logistique_detail'] ?: 'Soutien logistique requis du Secrétariat Général.'))) . '</p>');
    }
    $par = doc_parrains_clubs($d['clubs']);
    $cadres = [['Le Président du club'], ['La marraine / Le parrain', $par ? implode(', ', array_column($par, 'nom')) : ''], ['L\'ADE'], ['Le Vice-Directeur', 'Affaires étudiantes']];
    if (!$d['clubs']) $cadres = [['L\'ADE'], ['Le Vice-Directeur', 'Affaires étudiantes']];
    $corps .= doc_section($n, 'Avis et décisions', doc_signatures($cadres));
    return doc_page($a['titre'], $corps, doc_opts($d, 'Demande d\'activité parauniversitaire', 'Demande'));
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
    $prix = '';
    foreach ($d['prix'] as $p) {
        $prix .= '<tr><td>' . m6_esc((string)($p['rang'] ?? '')) . '</td><td>' . m6_esc($p['intitule']) . '</td><td>' . m6_esc((string)$p['laureat'])
            . '</td><td>' . ($p['montant'] !== null ? m6_esc(doc_dh($p['montant'])) : '—') . '</td></tr>';
    }
    $corps = '<div class="sujet">' . m6_esc($a['titre']) . '</div>'
        . '<p class="note">' . m6_esc(doc_periode($a)) . '</p>'
        . doc_section(1, 'Chiffres clés',
            '<div class="chiffres">'
            . '<div class="c"><b>' . (int)$b['nb_participants_reel'] . '</b><span>Participants (prévu : ' . m6_esc((string)($a['nb_participants_prevus'] ?? '—')) . ')</span></div>'
            . '<div class="c"><b>' . (int)$b['nb_invites'] . '</b><span>Invités</span></div>'
            . '<div class="c"><b>' . m6_esc(doc_dh_fr_nbsp($b['budget_reel'])) . '</b><span>Budget réel (prévu : ' . m6_esc(doc_dh_fr_nbsp($a['budget_prevu'])) . ')</span></div>'
            . '<div class="c"><b>' . ($ecart > 0 ? '+' : '') . m6_esc(doc_dh_fr_nbsp($ecart)) . '</b><span>Écart budgétaire</span></div></div>')
        . doc_section(2, 'Identification', doc_identification($d, false))
        . doc_section(3, 'Résumé de l\'activité', '<p>' . nl2br(m6_esc((string)$b['resume'])) . '</p>')
        . doc_section(4, 'Points forts', '<p>' . (trim((string)$b['points_forts']) !== '' ? nl2br(m6_esc((string)$b['points_forts'])) : '—') . '</p>')
        . doc_section(5, 'Difficultés rencontrées', '<p>' . (trim((string)$b['difficultes']) !== '' ? nl2br(m6_esc((string)$b['difficultes'])) : '—') . '</p>');
    $n = 6;
    if ($prix !== '') $corps .= doc_section($n++, 'Prix et récompenses', '<table class="liste"><tr><th>Rang</th><th>Intitulé</th><th>Lauréat</th><th>Montant</th></tr>' . $prix . '</table>');
    $par = doc_parrains_clubs($d['clubs']);
    $corps .= '<p class="note" style="margin-top:14px">Bilan saisi le ' . doc_date((string)$b['date_saisie']) . '.</p>'
        . doc_signatures($d['clubs'] ? [['Le Président du club'], ['La marraine / Le parrain', $par ? implode(', ', array_column($par, 'nom')) : ''], ['Vie Étudiante', 'Visa de réception']] : [['L\'ADE'], ['Vie Étudiante', 'Visa de réception']]);
    return doc_page($a['titre'], $corps, doc_opts($d, 'Bilan d\'activité', 'Bilan'));
}
