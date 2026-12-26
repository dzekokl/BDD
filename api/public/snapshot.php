<?php
declare(strict_types=1);

require_once __DIR__ . '/../src/snapshot.php';
require_once __DIR__ . '/../src/json.php';

$actor = require_login();
json_ok(['snapshot' => build_snapshot($actor)]);
