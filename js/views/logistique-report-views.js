/* Secrétariat général — rapport logistique : dossiers avec besoins logistiques, éléments demandés/accordés, décisions du SG, exports. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls, R = N.report, L = R.log;

  N.views.register('rapport-logistique', (main, ctx) => {
    const today = N.dates.todayISO();
    const all = N.requests.list({ sort: 'date-desc' }).filter((r) => L.needs(r) && L.group(r));
    const years = [...new Set(all.map((r) => R.acad(r.date)).concat([R.acad(today)]))].sort().reverse();
    const P = ctx.params || {};
    const y = P.y === 'all' ? 'all' : (years.includes(P.y) ? P.y : R.acad(today));
    const m = y !== 'all' && P.m && R.monthsOf(y).includes(P.m) ? P.m : '';
    const clubIds = []; all.forEach((r) => R.clubIdsOf(r).forEach((id) => { if (!clubIds.includes(id)) clubIds.push(id); }));
    const c = clubIds.includes(P.c) ? P.c : '';
    const g = L.GROUPS.some((x) => x[0] === P.s) ? P.s : 'all';
    const o = { y, m, c, g };
    const scope = all.filter((r) => (y === 'all' || R.acad(r.date) === y) && (!m || String(r.date).slice(0, 7) === m) && (!c || R.clubIdsOf(r).includes(c)));
    const shown = scope.filter((r) => g === 'all' || L.group(r) === g);
    const S = L.compute(shown), kp = L.kpiTiles(S);
    const counts = Object.fromEntries(L.GROUPS.map((x) => [x[0], scope.filter((r) => x[0] === 'all' || L.group(r) === x[0]).length]));
    const tone = { todo: 'Warn', done: 'Ok', refused: 'Bad' };

    const items = L.itemRows(S);
    const itemTable = items.length ? K.table(['Élément', 'Demandé', 'Accordé', 'Non accordé', 'Dossiers'], items.map((x) => [`<strong>${e(x[0])}</strong>`, String(x[1]), String(x[2]), String(x[3]), String(x[4])]), '', { page: 8 }) : '';
    const rows = (q) => shown.filter((r) => !q || `${r.title} ${R.clubsOf(r).join(' ')} ${L.needsTxt(r)}`.toLowerCase().includes(q)).map((r) => [
      `<span class="whitespace-nowrap">${e(N.dates.short(r.date))}</span>`, `<strong>${e(r.title)}</strong>`, e(R.clubsOf(r).join(', ')), e(L.needsTxt(r) || '—'),
      `${K.pill(L.label[L.group(r)])}${L.group(r) === 'refused' && R.refusalNote(r) ? `<span class="block font-label text-label-sm text-light-on-surface-variant mt-1">${e(R.refusalNote(r))}</span>` : ''}`,
      K.actions(K.btn('Voir le dossier', `data-act="open" data-id="${e(r.id)}"`, 'ic', 'visibility')),
    ]);
    const filters = `<section class="${cls.card} flex flex-col gap-3" aria-label="Filtres"><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" data-filters>
      <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mandat</span>${K.combo({ name: 'y', value: y, options: [{ value: 'all', label: 'Tous les mandats' }].concat(years.map((v) => ({ value: v, label: `Mandat ${v}` }))) })}</div>
      <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mois</span>${K.combo({ name: 'm', value: m, placeholder: y === 'all' ? 'Toute la période' : 'Toute l\'année', options: [{ value: '', label: y === 'all' ? 'Toute la période' : 'Toute l\'année' }].concat(y === 'all' ? [] : R.monthsOf(y).map((v) => ({ value: v, label: R.monthLabel(v) }))) })}</div>
      <div class="flex flex-col gap-1"><span class="font-label text-label-md">Club</span>${K.combo({ name: 'c', value: c, placeholder: 'Tous les clubs', options: [{ value: '', label: 'Tous les clubs' }].concat(clubIds.map((id) => ({ value: id, label: R.clubName(id) })).sort((a, b) => a.label.localeCompare(b.label, 'fr'))) })}</div>
      <div class="flex flex-col gap-1"><span class="font-label text-label-md">Décision</span>${K.combo({ name: 's', value: g, options: L.GROUPS.map((x) => ({ value: x[0], label: `${x[1]} (${counts[x[0]]})` })) })}</div>
    </div><div class="flex flex-wrap items-center justify-between gap-3"><input type="search" data-q aria-label="Rechercher" placeholder="Rechercher une activité, un club, un élément…" class="${cls.input} max-w-sm"><span class="font-label text-label-md text-light-on-surface-variant">${shown.length} dossier(s) · les exports suivent ces filtres</span></div></section>`;

    const root = K.mount(main, K.page('Rapport logistique', 'Besoins logistiques des activités, éléments demandés et accordés, décisions du Secrétariat général',
      `<div class="flex flex-wrap gap-2">${K.btn('Excel', 'data-act="xlsx"', 's', 'table_view')}${K.btn('CSV', 'data-act="csv"', 's', 'download')}${K.btn('Rapport PDF', 'data-act="pdf"', 'p', 'picture_as_pdf')}</div>`,
      filters + K.kpis(kp[0]) + K.kpis(kp[1])
      + `<section class="grid grid-cols-1 lg:grid-cols-2 gap-6">${R.chartsHtml(L.charts(shown, o)) || `<div class="${cls.card} lg:col-span-2">${N.ui.emptyState('Aucun dossier avec logistique sur cette sélection.', 'local_shipping')}</div>`}</section>`
      + (itemTable ? `<section class="flex flex-col gap-2"><h2 class="font-headline text-headline-sm">Éléments logistiques</h2>${itemTable}</section>` : '')
      + `<section class="flex flex-col gap-2"><h2 class="font-headline text-headline-sm">Dossiers</h2><div data-list></div></section>`));

    const draw = (q) => { root.querySelector('[data-list]').innerHTML = K.table(['Date', 'Activité', 'Club', 'Besoins', 'Décision', ''], rows(q), 'Aucun dossier avec logistique sur cette sélection.', { page: 10 }); };
    draw('');
    root.querySelector('[data-q]').addEventListener('input', (ev) => draw(ev.target.value.trim().toLowerCase()));
    root.querySelector('[data-filters]').addEventListener('change', (ev) => {
      if (!ev.target.matches || !ev.target.matches('[data-combo]')) return;
      const v = (n) => { const i = root.querySelector(`[data-filters] input[name="${n}"]`); return i ? i.value : ''; };
      const ny = v('y'), p = { y: ny, m: ny === y ? v('m') : '', c: v('c'), s: v('s') };
      Object.keys(p).forEach((k) => { if (!p[k] || (k === 's' && p[k] === 'all')) delete p[k]; });
      if (p.y === R.acad(today) && !p.m && !p.c && !p.s) delete p.y;
      if (!p.y && (p.m || p.c || p.s)) p.y = y === 'all' ? 'all' : y;
      ctx.go('rapport-logistique', p);
    });
    const guard = () => { if (shown.length) return true; N.toast('Rien à exporter avec ces filtres.', 'error'); return false; };
    K.on(root, { csv: () => guard() && L.csv(shown, o), xlsx: () => guard() && L.xlsx(shown, o), pdf: () => guard() && L.pdf(shown, o), open: (b) => ctx.go('activite-detail', { ref: b.dataset.id }) });
  });
})();
