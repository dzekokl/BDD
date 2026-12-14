# N7SL ENSET — Phase 3 (application fonctionnelle côté navigateur)

Ouvrir via un petit serveur statique (ex. `python3 -m http.server`), puis `auth.html`.
Mot de passe de toutes les démos : `Demo@2026` (chips de connexion sur la page).

## Ce qui est réel
* Données persistées dans le navigateur (localStorage, photos en IndexedDB) – `js/store.js`.
* Connexion/déconnexion/session 8 h, blocage après 5 échecs, mot de passe temporaire à changer, réinitialisation par lien (jeton), garde de routes par rôle.
* Circuit complet : Club → Parrain → ADE (subvention vs enveloppe 24 500 MAD) → Vie Étudiante (papier + salle, conflits) → Direction (double visa VD + SG) → Logistique (SG) → Bilan/archivage ; révisions et refus avec motif.
* Compteurs, listes, calendriers, statistiques calculés depuis les données. Exports CSV/PDF réels, import de présences CSV/XLSX, photos de bilan, administration des comptes/clubs/ADE/parrains.
* `public.html` liste les activités validées à venir.

## Limites (à lire)
* Tout est côté client : le hachage de mot de passe est de démonstration, **pas de sécurité réelle** ; les données restent dans le navigateur de chaque utilisateur (pas de partage entre postes), aucun email n'est envoyé (le lien de réinitialisation s'affiche à l'écran).
* Réinitialiser les données de démo : console → `N7SL.store.seedDemo()`.
* Phase 4 (non faite) : API + base de données, authentification serveur, stockage de fichiers, emails.

Tests : voir `tests/` (Playwright, serveur sur le port 8765). Contrat interne : `PHASE3_API.md`.
