<?php
declare(strict_types=1);
// POST JSON {id_notification?}  : marque comme lue(s) les notifications DE L'UTILISATEUR (toutes si pas d'id).
require __DIR__ . '/../src/salles_lib.php';
$u = require_login();
$d = corps_poste();
$id = (int)($d['id_notification'] ?? 0);
$sql = 'UPDATE Notification SET lu = 1 WHERE id_personne = ?' . ($id > 0 ? ' AND id_notification = ?' : '');
$st = db()->prepare($sql);
$st->execute($id > 0 ? [(int)$u['id_personne'], $id] : [(int)$u['id_personne']]);
repondre(['ok' => true, 'modifiees' => $st->rowCount()]);
