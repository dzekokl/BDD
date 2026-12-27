# Scénarios navigateur (Playwright, Python)
Prérequis : base importée (api/sql/schema.sql), `php -S 127.0.0.1:8319 router.php` lancé, `pip install playwright`.
Réimporter le schéma avant chaque script (ils modifient les données). mgmt4.py dépend de mgmt3.py.
- docs.py : documents (upload, generated authorization/dossier/affiche, deletion rules, access)
- place.py : venue without room (lieu_autre) and prize description
