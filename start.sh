#!/bin/sh
# Lancement local : installe la base au premier démarrage puis sert le site sur http://127.0.0.1:8080
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-8080}"
command -v php >/dev/null 2>&1 || { echo "PHP 8.2+ est introuvable. Installez-le (https://www.php.net) ou ajoutez-le au PATH."; exit 1; }
if [ ! -f api/config/config.php ]; then
  echo "Première exécution : installation de la base…"
  php install.php "$@" || exit 1
fi
echo "Site : http://127.0.0.1:$PORT/auth.html   (Ctrl+C pour arrêter)"
( sleep 1; (xdg-open "http://127.0.0.1:$PORT/auth.html" || open "http://127.0.0.1:$PORT/auth.html") >/dev/null 2>&1 ) &
exec php -S 127.0.0.1:"$PORT" router.php
