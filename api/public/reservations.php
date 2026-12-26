<?php
// GET reservations.php[?id_salle=&du=&au=&statut=&id_activite=]
require __DIR__ . '/../src/salles_lib.php';
require_login();
repondre(['ok' => true, 'reservations' => reservations($_GET)]);
