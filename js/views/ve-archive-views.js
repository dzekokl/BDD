/* Vie Étudiante — Archives, statistiques et rapports (Responsable VE).
   Tous les dossiers, filtrés par mandat (année universitaire), mois, club et issue, avec indicateurs,
   accès aux bilans et exports (Excel, CSV, PDF) globaux ou par club. La logique est dans js/report.js. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls, R = N.report;

  N.views.register('historique-archives', (main, ctx) => {
    const today = N.dates.todayISO();
    const all = N.requests.list({ sort: 'date-desc' }).filter((r) => r.status !== 'draft');
    const years = [...new Set(all.map((r) => R.acad(r.date)).concat([R.acad(today)]))].sort().reverse();
    const P = ctx.params || {};
    const y = P.y === 'all' ? 'all' : (years.includes(P.y) ? P.y : R.acad(today));
    const m = y !== 'all' && P.m && R.monthsOf(y).includes(P.m) ? P.m : '';
    const clubIds = []; all.forEach((r) => R.clubIdsOf(r).forEach((id) => { if (!clubIds.includes(id)) clubIds.push(id); }));
    const c = clubIds.includes(P.c) ? P.c : '';
    const g = R.GROUPS.some((x) => x[0] === P.s) ? P.s : 'all';
    const o = { y, m, c, g };

    const scope = all.filter((r) => (y === 'all' || R.acad(r.date) === y) && (!m || String(r.date).slice(0, 7) === m) && (!c || R.clubIdsOf(r).includes(c)));
    const shown = scope.filter((r) => R.inGroup(r, g));
    const S = R.compute(shown);
    const counts = Object.fromEntries(R.GROUPS.map((x) => [x[0], scope.filter((r) => R.inGroup(r, x[0])).length]));
    const clubs = R.clubRows(shown);

    const cell = (r) => `${N.ui.statusBadge(r.status, true)}${r.status === 'refused' && R.refusedAt(r) ? `<span class="block font-label text-label-sm text-light-on-surface-variant mt-1">par ${e(R.STAGE[R.refusedAt(r)] || '')}</span>` : ''}`;
    const rowsHtml = (q) => shown.filter((r) => !q || `${r.title} ${R.clubsOf(r).join(' ')} ${r.type}`.toLowerCase().includes(q)).map((r) => [
      `<span class="whitespace-nowrap">${e(N.dates.short(r.date))}</span>`,
      `<strong>${e(r.title)}</strong><span class="block font-label text-label-sm text-light-on-surface-variant">${e(r.type || '')}</span>`,
      e(R.clubsOf(r).join(', ')), cell(r),
      r.bilan ? String(R.presences(r)) : '—',
      r.bilan ? `${e(R.mad(r.bilan.budgetReal))}<span class="block font-label text-label-sm text-light-on-surface-variant">prévu ${e(R.mad(r.budget))}</span>` : `<span class="whitespace-nowrap">${e(R.mad(r.budget))}</span>`,
      K.actions(K.btn('Voir le dossier', `data-act="open" data-id="${e(r.id)}"`, 'ic', 'visibility') + (r.bilan ? K.btn('Voir le bilan', `data-act="bilan" data-id="${e(r.id)}"`, 'ic', 'description') : '')),
    ]);

    const filters = `<section class="${cls.card} flex flex-col gap-3" aria-label="Filtres">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" data-filters>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mandat</span>${K.combo({ name: 'y', value: y, options: [{ value: 'all', label: 'Tous les mandats' }].concat(years.map((v) => ({ value: v, label: `Mandat ${v}` }))) })}</div>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mois</span>${K.combo({ name: 'm', value: m, placeholder: y === 'all' ? 'Toute la période' : 'Toute l\'année', options: [{ value: '', label: y === 'all' ? 'Toute la période' : 'Toute l\'année' }].concat(y === 'all' ? [] : R.monthsOf(y).map((v) => ({ value: v, label: R.monthLabel(v) }))) })}</div>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Club</span>${K.combo({ name: 'c', value: c, placeholder: 'Tous les clubs', options: [{ value: '', label: 'Tous les clubs' }].concat(clubIds.map((id) => ({ value: id, label: R.clubName(id) })).sort((a, b) => a.label.localeCompare(b.label, 'fr'))) })}</div>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Issue</span>${K.combo({ name: 's', value: g, options: R.GROUPS.map((x) => ({ value: x[0], label: `${x[1]} (${counts[x[0]]})` })) })}</div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3"><input type="search" data-q aria-label="Rechercher une activité" placeholder="Rechercher une activité, un club…" class="${cls.input} max-w-sm"><span class="font-label text-label-md text-light-on-surface-variant">${shown.length} dossier(s) · les exports suivent ces filtres</span></div>
    </section>`;

    const kp = R.kpiTiles(S);
    const clubTable = clubs.length > 1 ? K.table(['Club', 'Dossiers', 'Acceptées', 'Refusées', 'Réalisées', 'Participants', 'Budget réel', 'Rapport du club'], clubs.map((x) => [`<strong>${e(x.name)}</strong>`, String(x.n), String(x.acc), String(x.ref), String(x.done), String(x.part), e(R.mad(x.real)),
      K.actions(K.btn(`Rapport PDF — ${x.name}`, `data-act="clubpdf" data-club="${e(x.id)}"`, 'ic', 'picture_as_pdf') + K.btn(`Excel — ${x.name}`, `data-act="clubxlsx" data-club="${e(x.id)}"`, 'ic', 'table_view'))]), '', { page: 8 }) : '';

    const root = K.mount(main, K.page('Archives & rapports', 'Tous les dossiers par mandat, club et issue, avec bilans, statistiques et exports pour rendre compte à l\'administration',
      `<div class="flex flex-wrap gap-2">${K.btn('Excel', 'data-act="xlsx"', 's', 'table_view')}${K.btn('CSV', 'data-act="csv"', 's', 'download')}${K.btn('Rapport PDF', 'data-act="pdf"', 'p', 'picture_as_pdf')}</div>`,
      filters + K.kpis(kp[0]) + K.kpis(kp[1])
      + `<section class="grid grid-cols-1 lg:grid-cols-2 gap-6">${R.chartsHtml(R.charts(shown, o)) || `<div class="${cls.card} lg:col-span-2">${N.ui.emptyState('Aucun dossier sur cette sélection.')}</div>`}</section>`
      + (clubTable ? `<section class="flex flex-col gap-2"><div class="flex flex-wrap items-end justify-between gap-2"><h2 class="font-headline text-headline-sm">Synthèse par club</h2><span class="font-label text-label-md text-light-on-surface-variant">Un rapport PDF ou Excel par club, prêt à lui être transmis (il est aussi accessible au président du club)</span></div>${clubTable}</section>` : '')
      + `<section class="flex flex-col gap-2"><h2 class="font-headline text-headline-sm">Archive des activités</h2><div data-list></div></section>`));

    const draw = (q) => { root.querySelector('[data-list]').innerHTML = K.table(['Date', 'Activité', 'Club', 'Statut', 'Particip.', 'Budget', ''], rowsHtml(q), 'Aucun dossier ne correspond à ces filtres.', { page: 10 }); };
    draw('');
    root.querySelector('[data-q]').addEventListener('input', (ev) => draw(ev.target.value.trim().toLowerCase()));

    /* Les filtres vivent dans l'adresse (#historique-archives?y=…&m=…) : on peut revenir sur une sélection ou la partager. */
    root.querySelector('[data-filters]').addEventListener('change', (ev) => {
      if (!ev.target.matches || !ev.target.matches('[data-combo]')) return;
      const v = (n) => { const i = root.querySelector(`[data-filters] input[name="${n}"]`); return i ? i.value : ''; };
      const ny = v('y');
      const p = { y: ny, m: ny === y ? v('m') : '', c: v('c'), s: v('s') };
      Object.keys(p).forEach((k) => { if (!p[k] || (k === 's' && p[k] === 'all')) delete p[k]; });
      if (p.y === R.acad(today) && !p.m && !p.c && !p.s) delete p.y;
      if (!p.y && (p.m || p.c || p.s)) p.y = y === 'all' ? 'all' : y;
      ctx.go('historique-archives', p);
    });

    const guard = (l) => { if (l.length) return true; N.toast('Rien à exporter avec ces filtres.', 'error'); return false; };
    const forClub = (id) => ({ list: shown.filter((r) => R.clubIdsOf(r).includes(id)), o: Object.assign({}, o, { c: id }) });
    K.on(root, {
      csv: () => guard(shown) && R.csv(shown, o),
      xlsx: () => guard(shown) && R.xlsx(shown, o),
      pdf: () => guard(shown) && R.pdf(shown, o),
      clubpdf: (b) => { const x = forClub(b.dataset.club); return guard(x.list) && R.pdf(x.list, x.o); },
      clubxlsx: (b) => { const x = forClub(b.dataset.club); return guard(x.list) && R.xlsx(x.list, x.o); },
      open: (b) => ctx.go('activite-detail', { ref: b.dataset.id }),
      bilan: (b) => ctx.go('details-bilan-activite', { id: b.dataset.id }),
    });
  });
})();
