/* Session partagée des pages publiques (accueil, agenda, fiche d'événement) :
   si une session est ouverte, « Connexion » devient la pastille profil (photo + nom) et un lien vers l'espace de travail. */
(function () {
  'use strict';
  const HOME = { club: 'club.html', parrain: 'parrain.html', ade: 'ade.html', ve: 'vie-etudiante.html', vd: 'direction.html', sg: 'direction.html' };
  const ROLE = { club: 'Bureau de club', parrain: 'Marraine / Parrain', ade: 'Bureau ADE', ve: 'Vie Étudiante', vd: 'Vice-Direction', sg: 'Secrétariat général' };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  window.N7Session = { actor: null, home: null };
  fetch('./api/public/me.php', { credentials: 'same-origin' }).then((r) => r.json()).then((d) => {
    const a = d && d.actor; if (!a || !a.portal) return;
    const home = HOME[a.portal] || 'auth.html';
    window.N7Session = { actor: a, home, csrf: d.csrf };
    const initials = `${(a.prenom || '?')[0]}${(a.nom || '?')[0]}`.toUpperCase();
    const avatar = a.a_photo ? `<img alt="" src="./api/public/profil.php?photo=${a.id_personne}" class="w-full h-full object-cover">` : `<span class="font-label text-label-md">${esc(initials)}</span>`;
    const chip = `<div class="flex items-center gap-2" data-session-chip>
      <a href="./${home}" class="inline-flex items-center gap-2.5 pl-1.5 pr-3.5 py-1.5 bg-light-surface-container-lowest border-2 border-light-outline rounded shadow-brutal-sm whitespace-nowrap hover:bg-light-surface-container-low" data-tip="Ouvrir mon espace" aria-label="Ouvrir mon espace, connecté en tant que ${esc(a.prenom + ' ' + a.nom)}">
        <span class="w-8 h-8 rounded border-2 border-light-outline bg-light-secondary-container overflow-hidden flex items-center justify-center shrink-0">${avatar}</span>
        <span class="text-left leading-tight"><span class="block font-label text-label-md text-light-on-surface">${esc(a.prenom)} ${esc(a.nom)}</span><span class="block font-label text-label-sm text-light-on-surface-variant">${esc(ROLE[a.portal] || 'Mon espace')}</span></span></a>
      <button type="button" data-session-logout class="n7-ic n7-danger border-2 border-light-outline rounded bg-light-surface-container-lowest" data-tip="Se déconnecter" aria-label="Se déconnecter"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span></button></div>`;
    document.querySelectorAll('[data-session-login="header"]').forEach((el) => { el.outerHTML = chip; });
    document.querySelectorAll('[data-session-login="cta"]').forEach((el) => {
      el.setAttribute('href', './' + home);
      const t = el.querySelector('span:last-child'); if (t) t.textContent = 'Accéder à mon espace';
      const i = el.querySelector('.material-symbols-outlined'); if (i) i.textContent = 'dashboard';
    });
    document.querySelectorAll('[data-session-only]').forEach((el) => { el.classList.remove('hidden'); const l = el.querySelector('a[data-session-home]'); if (l) l.setAttribute('href', './' + home + (l.getAttribute('data-hash') || '')); });
    document.dispatchEvent(new CustomEvent('n7session', { detail: window.N7Session }));
  }).catch(() => { /* page publique : on reste en visiteur */ });
  document.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-session-logout]'); if (!b) return;
    fetch('./api/public/logout.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': (window.N7Session && window.N7Session.csrf) || '' }, body: '{}' }).finally(() => location.reload());
  });
})();
