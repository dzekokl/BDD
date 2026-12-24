<?php try { new PDO("mysql:host=127.0.0.1;port=3306;dbname=n7sl;charset=utf8mb4","n7sl_app","0000"); echo "CONNEXION OK"; } catch (Throwable $e) { echo $e->getMessage(); }
