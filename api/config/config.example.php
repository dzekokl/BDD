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
];
