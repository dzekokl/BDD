/* Agenda global (club et parrain) : toutes les activités acceptées de l'établissement, avec lien vers la fiche publique. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

  N.views.register('agenda-global', (main, ctx) => {
    const root = K.mount(main, K.page('Agenda global', 'Toutes les activités acceptées de l\'ENSET', `<a href="./public.html#calendrier-public" target="_blank" rel="noopener" class="${cls.btnS || ''} inline-flex items-center gap-1.5 px-3 py-2 border-2 border-light-outline rounded bg-light-surface-container-lowest font-label text-label-md"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">public</span>Version publique</a>`,
      `<div class="flex flex-wrap gap-3 items-center"><label class="font-label text-label-md" for="ag-club">Club</label><select id="ag-club" class="${cls.input}" style="max-width:22rem"><option value="">Tous les clubs</option></select>
         <div class="flex gap-2" role="tablist"><button type="button" data-ag="avenir" class="px-3 py-2 border-2 border-light-outline rounded font-label text-label-md">À venir</button><button type="button" data-ag="passe" class="px-3 py-2 border-2 border-light-outline rounded font-label text-label-md">Réalisées</button></div></div>
       <div id="ag-list" class="flex flex-col gap-6" aria-live="polite"><p class="font-body text-body-md text-light-on-surface-variant">Chargement…</p></div>`));
    let passe = false, data = [];
    const sel = root.querySelector('#ag-club'), box = root.querySelector('#ag-list');
    const paint = () => {
      root.querySelectorAll('[data-ag]').forEach((b) => { const on = (b.dataset.ag === 'passe') === passe; b.className = 'px-3 py-2 border-2 border-light-outline rounded font-label text-label-md ' + (on ? 'bg-light-secondary-container shadow-brutal-sm' : 'bg-light-surface-container-lowest'); });
      const f = sel.value; const l = data.filter((a) => !f || (a.clubs || []).includes(f));
      if (!l.length) { box.innerHTML = N.ui.emptyState(passe ? 'Aucune activité réalisée.' : 'Aucune activité à venir.'); return; }
      const groups = {}; l.forEach((a) => { const k = a.date_debut.slice(0, 7); (groups[k] = groups[k] || []).push(a); });
      box.innerHTML = Object.keys(groups).sort((a, b) => passe ? b.localeCompare(a) : a.localeCompare(b)).map((k) => {
        const [y, m] = k.split('-');
        return `<section><h2 class="font-headline text-headline-sm mb-2">${MOIS[Number(m) - 1]} ${y}</h2><ul class="flex flex-col gap-2">${groups[k].map((a) =>
          `<li><a href="./evenement.html?ref=${encodeURIComponent(a.reference)}" target="_blank" rel="noopener" class="${cls.card} flex flex-wrap items-center justify-between gap-3 hover:bg-light-surface-container-low"><span><strong class="font-label text-label-lg block">${e(a.titre)}</strong><span class="font-body text-body-md text-light-on-surface-variant">${e((a.clubs || []).join(' · ') || 'ADE')} · ${e(a.lieu || 'Lieu à préciser')}</span></span><span class="font-mono text-label-md tabular-nums">${e(N.dates.short(a.date_debut))} · ${e(a.heure_debut)}–${e(a.heure_fin)}${a.nb_prix ? ' · 🏆 ' + a.nb_prix : ''}</span></a></li>`).join('')}</ul></section>`;
      }).join('');
    };
    const load = () => fetch('./api/public/calendrier_public.php' + (passe ? '?passe=1' : ''), { credentials: 'same-origin' }).then((r) => r.json()).then((d) => {
      data = d.activites || [];
      const names = Array.from(new Set(data.flatMap((a) => a.clubs || []))).sort();
      sel.innerHTML = '<option value="">Tous les clubs</option>' + names.map((n) => `<option>${e(n)}</option>`).join('');
      paint();
    }).catch(() => { box.innerHTML = N.ui.emptyState('Agenda momentanément indisponible.'); });
    sel.addEventListener('change', paint);
    root.querySelectorAll('[data-ag]').forEach((b) => b.addEventListener('click', () => { passe = b.dataset.ag === 'passe'; load(); }));
    load();
  });
})();
