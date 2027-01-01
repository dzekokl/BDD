@echo off
rem Lancement local sous Windows (XAMPP ou PHP dans le PATH) : double-clic ou "start.bat"
rem Première exécution : installe la base. Ensuite : sert le site sur http://127.0.0.1:8080
cd /d "%~dp0"
where php >nul 2>nul
if errorlevel 1 (
  if exist "C:\xampp\php\php.exe" ( set "PATH=C:\xampp\php;C:\xampp\mysql\bin;%PATH%" ) else (
    echo PHP 8.2+ est introuvable. Installez XAMPP ^(https://www.apachefriends.org^) ou ajoutez PHP au PATH.
    pause & exit /b 1
  )
)
if not exist "api\config\config.php" (
  echo Premiere execution : installation de la base...
  echo ^(MySQL doit etre demarre : XAMPP Control Panel, bouton Start de MySQL^)
  php install.php %*
  if errorlevel 1 ( pause & exit /b 1 )
)
echo Site : http://127.0.0.1:8080/auth.html   ^(Ctrl+C pour arreter^)
start "" "http://127.0.0.1:8080/auth.html"
php -S 127.0.0.1:8080 router.php
