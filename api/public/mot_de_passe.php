<?php
declare(strict_types=1);
// Mots de passe : changement (connecté), demande de lien et réinitialisation (non connecté).
//  POST {action: changer, actuel, nouveau}        — session + jeton CSRF ; lève l'obligation de changement temporaire
//  POST {action: demander, email}                 — répond toujours pareil (pas d'énumération de comptes)
//  POST {action: confirmer, token, nouveau}       — le jeton (30 min, usage unique) fait office d'authentification
require_once __DIR__ . '/../src/auth.php';
require_once __DIR__ . '/../src/json.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_error('Méthode non autorisée.', 405);
}
$d = read_json_body();
$action = (string)($d['action'] ?? '');
$pdo = db();

const REINIT_VALIDITE_MIN = 30;

function refuser_si_limite(string $type, int $max, int $minutes): void
{
    $attente = rate_limit_attente($type, $max, $minutes);
    if ($attente > 0) {
        header('Retry-After: ' . $attente);
        json_error('Trop de tentatives. Réessayez dans ' . max(1, (int)ceil($attente / 60)) . ' minute(s).', 429);
    }
}

/** Remet le lien à l'utilisateur : fichier journal (dev) ou mail(). */
function envoyer_lien(string $email, string $prenom, string $lien): void
{
    $m = config()['mail'] ?? [];
    $texte = "Bonjour $prenom,\n\nVous avez demandé la réinitialisation de votre mot de passe N7SL ENSET.\n"
           . "Ouvrez ce lien (valable " . REINIT_VALIDITE_MIN . " minutes, usage unique) :\n$lien\n\n"
           . "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.\n";
    if (($m['mode'] ?? 'log') === 'mail') {
        $from = preg_replace('/[\r\n]+/', '', (string)($m['from'] ?? 'no-reply@localhost'));
        @mail($email, '=?UTF-8?B?' . base64_encode('Réinitialisation de votre mot de passe') . '?=', $texte,
              "From: $from\r\nContent-Type: text/plain; charset=UTF-8\r\n");
        return;
    }
    $f = (string)($m['log_file'] ?? (__DIR__ . '/../../storage/mails.log'));
    if (!is_dir(dirname($f))) {
        @mkdir(dirname($f), 0775, true);
    }
    @file_put_contents($f, '[' . date('c') . "] À : $email\n$texte\n----\n", FILE_APPEND | LOCK_EX);
}

if ($action === 'changer') {
    $actor = require_login();
    if (!verify_csrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ($d['csrf'] ?? null))) {
        json_error('Jeton CSRF invalide.', 403);
    }
    refuser_si_limite('chg', 10, 10);
    $actuel = (string)($d['actuel'] ?? ''); $nouveau = (string)($d['nouveau'] ?? '');
    $st = $pdo->prepare('SELECT mot_de_passe_hash FROM Personne WHERE id_personne = ?');
    $st->execute([$actor['id_personne']]);
    if (!password_verify($actuel, (string)$st->fetchColumn())) {
        rate_limit_noter('chg');
        json_error('Le mot de passe actuel est incorrect.', 422, ['field' => 'actuel']);
    }
    if ($p = mdp_probleme($nouveau)) {
        json_error($p, 422, ['field' => 'nouveau']);
    }
    if ($nouveau === $actuel) {
        json_error('Le nouveau mot de passe doit être différent de l\'actuel.', 422, ['field' => 'nouveau']);
    }
    $pdo->prepare('UPDATE Personne SET mot_de_passe_hash = ?, doit_changer_mdp = 0, tentatives_echec = 0, verrouille_jusqua = NULL WHERE id_personne = ?')
        ->execute([password_hash($nouveau, PASSWORD_DEFAULT), $actor['id_personne']]);
    $pdo->prepare('UPDATE Reinit_mdp SET utilise = 1 WHERE id_personne = ?')->execute([$actor['id_personne']]);
    session_regenerate_id(true);
    journal_securite((int)$actor['id_personne'], 'auth.mdp.change');
    json_ok();
}

if ($action === 'demander') {
    refuser_si_limite('reset', 5, 15);
    rate_limit_noter('reset');   // chaque demande compte, qu'elle aboutisse ou non
    $email = trim((string)($d['email'] ?? ''));
    $generique = ['message' => 'Si un compte actif existe pour cette adresse, un lien de réinitialisation vient d\'être envoyé.'];
    if ($email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        json_ok($generique);
    }
    $st = $pdo->prepare('SELECT id_personne, prenom FROM Personne WHERE email = ? AND actif = 1');
    $st->execute([$email]);
    $u = $st->fetch();
    if ($u) {
        // Une demande par compte toutes les 2 minutes (évite d'inonder une boîte mail)
        $st = $pdo->prepare('SELECT COUNT(*) FROM Reinit_mdp WHERE id_personne = ? AND date_creation > (NOW() - INTERVAL 2 MINUTE)');
        $st->execute([$u['id_personne']]);
        if ((int)$st->fetchColumn() === 0) {
            $token = bin2hex(random_bytes(32));
            $pdo->prepare('UPDATE Reinit_mdp SET utilise = 1 WHERE id_personne = ?')->execute([$u['id_personne']]);
            $pdo->prepare('INSERT INTO Reinit_mdp (id_personne, token_hash, date_creation, date_expiration) VALUES (?, ?, NOW(), NOW() + INTERVAL ' . REINIT_VALIDITE_MIN . ' MINUTE)')
                ->execute([$u['id_personne'], hash('sha256', $token)]);
            $base = rtrim((string)(config()['mail']['base_url'] ?? 'http://localhost:8080'), '/');
            envoyer_lien($email, (string)$u['prenom'], $base . '/auth.html#nouveau-mot-de-passe?token=' . $token);
            journal_securite((int)$u['id_personne'], 'auth.reinit.demande');
        }
    }
    json_ok($generique);
}

if ($action === 'confirmer') {
    refuser_si_limite('reset-confirm', 10, 15);
    $token = (string)($d['token'] ?? ''); $nouveau = (string)($d['nouveau'] ?? '');
    if ($p = mdp_probleme($nouveau)) {
        json_error($p, 422, ['field' => 'nouveau']);
    }
    $st = $pdo->prepare('SELECT id_reinit, id_personne FROM Reinit_mdp WHERE token_hash = ? AND utilise = 0 AND date_expiration > NOW()');
    $st->execute([hash('sha256', $token)]);
    $r = $st->fetch();
    if (!$r) {
        rate_limit_noter('reset-confirm');
        json_error('Ce lien est invalide ou a expiré. Demandez un nouveau lien.', 422, ['field' => 'token']);
    }
    $pdo->beginTransaction();
    $pdo->prepare('UPDATE Personne SET mot_de_passe_hash = ?, doit_changer_mdp = 0, tentatives_echec = 0, verrouille_jusqua = NULL WHERE id_personne = ? AND actif = 1')
        ->execute([password_hash($nouveau, PASSWORD_DEFAULT), $r['id_personne']]);
    $pdo->prepare('UPDATE Reinit_mdp SET utilise = 1 WHERE id_personne = ?')->execute([$r['id_personne']]);
    $pdo->commit();
    journal_securite((int)$r['id_personne'], 'auth.reinit.ok');
    json_ok();
}

json_error('Action inconnue.', 422);
