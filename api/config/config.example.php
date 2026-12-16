<?php
declare(strict_types=1);

return [
    'db' => [
        'host'    => '127.0.0.1',
        'port'    => 3306,
        'name'    => 'n7sl',
        'user'    => 'n7sl_app',
        'pass'    => 'CHANGER_MOI',
        'charset' => 'utf8mb4',
    ],
    'session_name' => 'n7sl_sid',
    'debug'        => false,
    'storage_dir'  => __DIR__ . '/../../storage/documents',
    // --- Module 6 (documents, bilan, archives) ---
    'photos_dir'              => __DIR__ . '/../../storage/photos',
    // true = le bilan peut être saisi avant la date de fin (pratique pour la démonstration) ;
    // mettre false en usage réel : le bilan ne se saisit qu'après l'activité.
    'bilan_avant_fin_autorise' => true,
    // true = au moins une photo est exigée avant de clôturer l'activité.
    'bilan_photo_obligatoire'  => false,
];
