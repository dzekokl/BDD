/* Portail club — rapport d'activités du club (président) : mêmes indicateurs, graphiques et exports que la Responsable VE, limités à son club. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls, R = N.report;

  N.views.register('rapport-club', (main, ctx) => {
    const u = ctx.user, cid = u.clubId, today = N.dates.todayISO();
    const mine = N.requests.list({ sort: 'date-desc' }).filter((r) => r.status !== 'draft' && R.clubIdsOf(r).includes(cid));
    const years = [...new Set(mine.map((r) => R.acad(r.date)).concat([R.acad(today)]))].sort().reverse();
    const P = ctx.params || {};
    const y = P.y === 'all' ? 'all' : (years.includes(P.y) ? P.y : R.acad(today));
    const m = y !== 'all' && P.m && R.monthsOf(y).includes(P.m) ? P.m : '';
    const g = R.GROUPS.some((x) => x[0] === P.s) ? P.s : 'all';
    const o = { y, m, c: cid, g };
    const scope = mine.filter((r) => (y === 'all' || R.acad(r.date) === y) && (!m || String(r.date).slice(0, 7) === m));
    const shown = scope.filter((r) => R.inGroup(r, g));
    const S = R.compute(shown), kp = R.kpiTiles(S);
    const counts = Object.fromEntries(R.GROUPS.map((x) => [x[0], scope.filter((r) => R.inGroup(r, x[0])).length]));
    const club = N.clubs.get(cid);

    const rows = shown.map((r) => [
      `<span class="whitespace-nowrap">${e(N.dates.short(r.date))}</span>`,
      `<strong>${e(r.title)}</strong><span class="block font-label text-label-sm text-light-on-surface-variant">${e(r.type || '')}</span>`,
      `${N.ui.statusBadge(r.status, true)}${r.status === 'refused' && R.refusedAt(r) ? `<span class="block font-label text-label-sm text-light-on-surface-variant mt-1">par ${e(R.STAGE[R.refusedAt(r)] || '')}</span>` : ''}`,
      r.bilan ? String(R.presences(r)) : '—',
      r.bilan ? `${e(R.mad(r.bilan.budgetReal))}<span class="block font-label text-label-sm text-light-on-surface-variant">prévu ${e(R.mad(r.budget))}</span>` : `<span class="whitespace-nowrap">${e(R.mad(r.budget))}</span>`,
      K.actions(K.btn('Voir le dossier', `data-act="open" data-id="${e(r.id)}"`, 'ic', 'visibility') + (r.bilan ? K.btn('Gérer le bilan', `data-act="bilan" data-id="${e(r.id)}"`, 'ic', 'description') : '')),
    ]);
    const filters = `<section class="${cls.card} flex flex-col gap-3" aria-label="Filtres"><div class="grid grid-cols-1 sm:grid-cols-3 gap-3" data-filters>
      <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mandat</span>${K.combo({ name: 'y', value: y, options: [{ value: 'all', label: 'Tous les mandats' }].concat(years.map((v) => ({ value: v, label: `Mandat ${v}` }))) })}</div>
      <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mois</span>${K.combo({ name: 'm', value: m, placeholder: y === 'all' ? 'Toute la période' : 'Toute l\'année', options: [{ value: '', label: y === 'all' ? 'Toute la période' : 'Toute l\'année' }].concat(y === 'all' ? [] : R.monthsOf(y).map((v) => ({ value: v, label: R.monthLabel(v) }))) })}</div>
      <div class="flex flex-col gap-1"><span class="font-label text-label-md">Issue</span>${K.combo({ name: 's', value: g, options: R.GROUPS.map((x) => ({ value: x[0], label: `${x[1]} (${counts[x[0]]})` })) })}</div>
    </div><span class="font-label text-label-md text-light-on-surface-variant">${shown.length} dossier(s) · les exports suivent ces filtres</span></section>`;

    const root = K.mount(main, K.page('Rapport du club', `${club ? club.name : ''} — activités, statistiques et exports à présenter à l'administration`,
      `<div class="flex flex-wrap gap-2">${K.btn('Excel', 'data-act="xlsx"', 's', 'table_view')}${K.btn('CSV', 'data-act="csv"', 's', 'download')}${K.btn('Rapport PDF', 'data-act="pdf"', 'p', 'picture_as_pdf')}</div>`,
      filters + K.kpis(kp[0]) + K.kpis(kp[1])
      + `<section class="grid grid-cols-1 lg:grid-cols-2 gap-6">${R.chartsHtml(R.charts(shown, o)) || `<div class="${cls.card} lg:col-span-2">${N.ui.emptyState('Aucune activité sur cette sélection.')}</div>`}</section>`
      + `<section class="flex flex-col gap-2"><h2 class="font-headline text-headline-sm">Activités du club</h2>${K.table(['Date', 'Activité', 'Statut', 'Particip.', 'Budget', ''], rows, 'Aucune activité sur cette sélection.', { page: 10 })}</section>`));

    root.querySelector('[data-filters]').addEventListener('change', (ev) => {
      if (!ev.target.matches || !ev.target.matches('[data-combo]')) return;
      const v = (n) => { const i = root.querySelector(`[data-filters] input[name="${n}"]`); return i ? i.value : ''; };
      const ny = v('y'), p = { y: ny, m: ny === y ? v('m') : '', s: v('s') };
      Object.keys(p).forEach((k) => { if (!p[k] || (k === 's' && p[k] === 'all')) delete p[k]; });
      if (p.y === R.acad(today) && !p.m && !p.s) delete p.y;
      if (!p.y && (p.m || p.s)) p.y = y === 'all' ? 'all' : y;
      ctx.go('rapport-club', p);
    });
    const guard = () => { if (shown.length) return true; N.toast('Rien à exporter avec ces filtres.', 'error'); return false; };
    K.on(root, {
      csv: () => guard() && R.csv(shown, o), xlsx: () => guard() && R.xlsx(shown, o), pdf: () => guard() && R.pdf(shown, o),
      open: (b) => ctx.go('activite-detail', { ref: b.dataset.id }),
      bilan: (b) => ctx.go('bilans-presences', { id: b.dataset.id }),
    });
  });
})();
