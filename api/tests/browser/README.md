# Scénarios navigateur (Playwright, Python)
Prérequis : base importée (api/sql/schema.sql), `php -S 127.0.0.1:8319 router.php` lancé, `pip install playwright`.
Réimporter le schéma avant chaque script (ils modifient les données). mgmt4.py dépend de mgmt3.py.
- docs.py : documents (upload, generated authorization/dossier/affiche, deletion rules, access)
- place.py : venue without room (lieu_autre) and prize description
- profil.py : own profile, preferences, avatar, ADE profile and logo, historique page access
- security.py : lockout, per-IP rate limit, password change, forced change, reset link, logout CSRF (HTTP level)
- security_ui.py : forced-change dialog, UI logout, reset form (needs storage/mails.log, mail mode 'log')
- hist.py : membership/ADE mandate started and ended the same day stays in history; same-day rejoin
