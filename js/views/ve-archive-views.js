/* Vie Étudiante — Archives, statistiques et rapports (Responsable VE).
   Tous les dossiers, filtrés par mandat (année universitaire), mois, club et issue, avec indicateurs,
   accès aux bilans et exports CSV / PDF (mensuel, annuel ou toute autre sélection). */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const STAGE = { parrain: 'Marraine / Parrain', ade: 'Bureau ADE', direction: 'Vice-Direction', ve: 'Responsable VE', logistics: 'Secrétariat général' };
  const RAW_STAGE = { REFUSEE_PARRAIN: 'parrain', REFUSEE_ADE: 'ade', REFUSEE_ADMINISTRATION: 'direction', REFUSEE_RESPONSABLE: 've', REFUSEE_SG: 'logistics' };
  const GROUPS = [['all', 'Toutes les issues'], ['accepted', 'Acceptées'], ['done', 'Réalisées (bilan déposé)'], ['due', 'Bilan attendu'], ['inflight', 'En cours de validation'], ['refused', 'Refusées']];
  const PENDING = ['pending_parrain', 'pending_ade', 'pending_direction', 'pending_ve', 'pending_logistics', 'revision'];

  const acad = (iso) => { const y = Number(String(iso).slice(0, 4)); const m = Number(String(iso).slice(5, 7)); return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`; };
  const monthsOf = (year) => { const [a, b] = year.split('-').map(Number); return [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8].map((m) => `${m >= 9 ? a : b}-${String(m).padStart(2, '0')}`); };
  const monthLabel = (ym) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
  /* jsPDF (Helvetica) ne sait pas afficher les espaces insécables fines : on formate à la main. */
  const mad = (n) => `${Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} MAD`;
  const refusedAt = (r) => {
    const s = RAW_STAGE[r.rawStatus];
    if (s) return s;
    const l = (r.log || []).filter((x) => x.action === 'refused').pop();
    return l ? l.stage : null;
  };
  const refusalNote = (r) => r.note || ((r.log || []).filter((x) => x.action === 'refused').pop() || {}).note || '';
  const clubsOf = (r) => ((r.clubIds && r.clubIds.length) ? r.clubIds : [r.clubId]).map((id) => K.clubName(id));
  const isDone = (r) => r.status === 'archived';
  const isAccepted = (r) => r.status === 'validated' || r.status === 'archived';
  const isDue = (r) => r.status === 'validated' && r.date <= N.dates.todayISO();
  const inGroup = (r, g) => g === 'all' || (g === 'accepted' && isAccepted(r)) || (g === 'done' && isDone(r)) || (g === 'due' && isDue(r)) || (g === 'inflight' && PENDING.includes(r.status)) || (g === 'refused' && r.status === 'refused');
  const presences = (r) => (r.bilan ? (r.bilan.attendance && r.bilan.attendance.count ? r.bilan.attendance.count : r.bilan.participants) : 0) || 0;

  function compute(list) {
    const acc = list.filter(isAccepted), ref = list.filter((r) => r.status === 'refused'), done = list.filter(isDone);
    const decided = acc.length + ref.length;
    const by = (keyFn, init) => { const o = {}; (init || []).forEach((k) => { o[k] = 0; }); list.forEach((r) => [].concat(keyFn(r)).forEach((k) => { if (k) o[k] = (o[k] || 0) + 1; })); return o; };
    return {
      total: list.length, accepted: acc.length, refused: ref.length, inflight: list.filter((r) => PENDING.includes(r.status)).length,
      done: done.length, due: list.filter(isDue).length,
      rate: decided ? Math.round((acc.length / decided) * 100) : null,
      participants: done.reduce((s, r) => s + presences(r), 0),
      budget: list.filter(isAccepted).reduce((s, r) => s + (Number(r.budget) || 0), 0),
      budgetReal: done.reduce((s, r) => s + (r.bilan ? Number(r.bilan.budgetReal) || 0 : 0), 0),
      subvention: acc.reduce((s, r) => s + (r.ade ? Number(r.ade.subvention) || 0 : 0), 0),
      byStage: by((r) => (r.status === 'refused' ? refusedAt(r) : null)),
      byType: by((r) => r.type || 'Autre'),
      byMonth: by((r) => String(r.date).slice(0, 7)),
    };
  }

  function clubRows(list) {
    const ids = []; list.forEach((r) => ((r.clubIds && r.clubIds.length) ? r.clubIds : [r.clubId]).forEach((id) => { if (!ids.includes(id)) ids.push(id); }));
    return ids.map((id) => {
      const l = list.filter((r) => ((r.clubIds && r.clubIds.length) ? r.clubIds : [r.clubId]).includes(id));
      const s = compute(l);
      return { id, name: K.clubName(id), n: l.length, acc: s.accepted, ref: s.refused, done: s.done, part: s.participants, budget: s.budget, real: s.budgetReal, sub: s.subvention };
    }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'fr'));
  }

  const bars = (items) => { const max = Math.max(1, ...items.map((i) => i[1])); return `<ul class="flex flex-col gap-2">${items.map((i) => `<li class="grid grid-cols-[minmax(6rem,11rem)_1fr_auto] items-center gap-3 font-body text-body-md"><span class="truncate" title="${e(i[0])}">${e(i[0])}</span><span class="h-4 border-2 border-light-outline rounded-sm bg-light-surface-container-low overflow-hidden"><span class="block h-full bg-light-primary" style="width:${Math.round((i[1] / max) * 100)}%"></span></span><strong class="font-label text-label-md tabular-nums">${e(i[2] != null ? i[2] : i[1])}</strong></li>`).join('')}</ul>`; };

  N.views.register('historique-archives', (main, ctx) => {
    const today = N.dates.todayISO();
    const all = N.requests.list({ sort: 'date-desc' }).filter((r) => r.status !== 'draft');
    const years = [...new Set(all.map((r) => acad(r.date)).concat([acad(today)]))].sort().reverse();
    const P = ctx.params || {};
    const y = P.y === 'all' ? 'all' : (years.includes(P.y) ? P.y : acad(today));
    const m = y !== 'all' && P.m && monthsOf(y).includes(P.m) ? P.m : '';
    const clubIds = []; all.forEach((r) => ((r.clubIds && r.clubIds.length) ? r.clubIds : [r.clubId]).forEach((id) => { if (!clubIds.includes(id)) clubIds.push(id); }));
    const c = clubIds.includes(P.c) ? P.c : '';
    const g = GROUPS.some((x) => x[0] === P.s) ? P.s : 'all';

    const inPeriod = (r) => (y === 'all' || acad(r.date) === y) && (!m || String(r.date).slice(0, 7) === m);
    const inClub = (r) => !c || ((r.clubIds && r.clubIds.length) ? r.clubIds : [r.clubId]).includes(c);
    const scope = all.filter((r) => inPeriod(r) && inClub(r));
    const shown = scope.filter((r) => inGroup(r, g));
    const S = compute(shown);
    const counts = Object.fromEntries(GROUPS.map((x) => [x[0], scope.filter((r) => inGroup(r, x[0])).length]));

    const periodLabel = y === 'all' ? 'Tous les mandats' : (m ? monthLabel(m) : `Mandat ${y}`);
    const kind = m ? 'mensuel' : (y === 'all' ? 'global' : 'annuel');
    const clubLabel = c ? K.clubName(c) : '';
    const title = `Rapport ${kind} d'activités`;
    const subtitle = [periodLabel, clubLabel, g !== 'all' ? GROUPS.find((x) => x[0] === g)[1] : ''].filter(Boolean).join(' · ');

    const months = y === 'all' ? [] : (m ? [m] : monthsOf(y));
    const monthBars = y === 'all'
      ? Object.keys(S.byMonth).sort().map((k) => [monthLabel(k), S.byMonth[k]])
      : months.map((k) => [MONTHS[Number(k.slice(5, 7)) - 1], S.byMonth[k] || 0]);
    const clubs = clubRows(shown);
    const stageItems = Object.keys(S.byStage).filter((k) => S.byStage[k]).map((k) => [STAGE[k] || k, S.byStage[k]]);
    const typeItems = Object.entries(S.byType).sort((a, b) => b[1] - a[1]).map((x) => [x[0], x[1]]);
    const issue = [['Acceptées', S.accepted], ['Refusées', S.refused], ['En cours', S.inflight]].filter((x) => x[1]);

    const cell = (r) => {
      const by = r.status === 'refused' && refusedAt(r) ? `<span class="block font-label text-label-sm text-light-on-surface-variant mt-1">par ${e(STAGE[refusedAt(r)] || '')}</span>` : '';
      return `${N.ui.statusBadge(r.status, true)}${by}`;
    };
    const rowsHtml = (q) => shown.filter((r) => !q || `${r.title} ${clubsOf(r).join(' ')} ${r.type}`.toLowerCase().includes(q)).map((r) => [
      `<span class="whitespace-nowrap">${e(N.dates.short(r.date))}</span>`,
      `<strong>${e(r.title)}</strong><span class="block font-label text-label-sm text-light-on-surface-variant">${e(r.type || '')}</span>`,
      e(clubsOf(r).join(', ')), cell(r),
      r.bilan ? String(presences(r)) : '—',
      r.bilan ? `${e(mad(r.bilan.budgetReal))}<span class="block font-label text-label-sm text-light-on-surface-variant">prévu ${e(mad(r.budget))}</span>` : `<span class="whitespace-nowrap">${e(mad(r.budget))}</span>`,
      K.actions(K.btn('Voir le dossier', `data-act="open" data-id="${e(r.id)}"`, 'ic', 'visibility') + (r.bilan ? K.btn('Voir le bilan', `data-act="bilan" data-id="${e(r.id)}"`, 'ic', 'description') : '')),
    ]);

    const opt = (arr) => arr.map((x) => ({ value: x[0], label: x[1] }));
    const filters = `<section class="${cls.card} flex flex-col gap-3" aria-label="Filtres">
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" data-filters>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mandat</span>${K.combo({ name: 'y', value: y, options: [{ value: 'all', label: 'Tous les mandats' }].concat(years.map((v) => ({ value: v, label: `Mandat ${v}` }))) })}</div>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Mois</span>${K.combo({ name: 'm', value: m, placeholder: y === 'all' ? 'Toute la période' : 'Toute l\'année', options: [{ value: '', label: y === 'all' ? 'Toute la période' : 'Toute l\'année' }].concat(y === 'all' ? [] : monthsOf(y).map((v) => ({ value: v, label: monthLabel(v) }))) })}</div>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Club</span>${K.combo({ name: 'c', value: c, placeholder: 'Tous les clubs', options: [{ value: '', label: 'Tous les clubs' }].concat(clubIds.map((id) => ({ value: id, label: K.clubName(id) })).sort((a, b) => a.label.localeCompare(b.label, 'fr'))) })}</div>
        <div class="flex flex-col gap-1"><span class="font-label text-label-md">Issue</span>${K.combo({ name: 's', value: g, options: GROUPS.map((x) => ({ value: x[0], label: `${x[1]} (${counts[x[0]]})` })) })}</div>
      </div>
      <div class="flex flex-wrap items-center justify-between gap-3"><input type="search" data-q aria-label="Rechercher une activité" placeholder="Rechercher une activité, un club…" class="${cls.input} max-w-sm"><span class="font-label text-label-md text-light-on-surface-variant">${shown.length} dossier(s) · les exports suivent ces filtres</span></div>
    </section>`;

    const kpi1 = K.kpis([['Dossiers', String(S.total), subtitle || 'toutes périodes'], ['Acceptées', String(S.accepted), S.rate == null ? 'aucune décision' : `taux d'acceptation ${S.rate} %`], ['Refusées', String(S.refused)], ['En cours de validation', String(S.inflight)]]);
    const kpi2 = K.kpis([['Activités réalisées', String(S.done), S.due ? `${S.due} bilan(s) attendu(s)` : 'bilans à jour'], ['Participants', String(S.participants), 'selon les bilans déposés'], ['Budget réel', mad(S.budgetReal), `prévu : ${mad(S.budget)}`], ['Subvention ADE accordée', mad(S.subvention)]]);

    const clubTable = clubs.length ? K.table(['Club', 'Dossiers', 'Acceptées', 'Refusées', 'Réalisées', 'Participants', 'Budget réel'], clubs.map((x) => [`<strong>${e(x.name)}</strong>`, String(x.n), String(x.acc), String(x.ref), String(x.done), String(x.part), e(mad(x.real))]), '', { page: 8 }) : '';

    const root = K.mount(main, K.page('Archives & rapports', 'Tous les dossiers par mandat, club et issue, avec bilans, statistiques et exports pour rendre compte à l\'administration',
      `<div class="flex flex-wrap gap-2">${K.btn('Exporter CSV', 'data-act="csv"', 's', 'download')}${K.btn('Rapport PDF', 'data-act="pdf"', 'p', 'picture_as_pdf')}</div>`,
      filters + kpi1 + kpi2
      + `<section class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-3">Dossiers par mois</h2>${monthBars.some((x) => x[1]) ? bars(monthBars) : N.ui.emptyState('Aucun dossier sur la période.')}</div>
          <div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-3">Issue des dossiers</h2>${issue.length ? bars(issue) : N.ui.emptyState('Aucun dossier.')}${stageItems.length ? `<h3 class="font-label text-label-md uppercase mt-4 mb-2">Refus par étape</h3>${bars(stageItems)}` : ''}</div>
          <div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-3">Par type d'activité</h2>${typeItems.length ? bars(typeItems) : N.ui.emptyState('Aucun dossier.')}</div>
          <div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-3">Par club</h2>${clubs.length ? bars(clubs.slice(0, 8).map((x) => [x.name, x.n, `${x.n} · ${x.done} réalisée(s)`])) : N.ui.emptyState('Aucun dossier.')}</div>
        </section>`
      + (clubTable ? `<section class="flex flex-col gap-2"><h2 class="font-headline text-headline-sm">Synthèse par club</h2>${clubTable}</section>` : '')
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
      if (p.y === acad(today) && !p.m && !p.c && !p.s) delete p.y;
      if (!p.y && (p.m || p.c || p.s)) p.y = y === 'all' ? 'all' : y;
      ctx.go('historique-archives', p);
    });

    /* ---------- exports ---------- */
    const statusTxt = (r) => N.requests.statusMeta(r.status).label + (r.status === 'refused' && refusedAt(r) ? ` (${STAGE[refusedAt(r)]})` : '');
    const guard = () => { if (shown.length) return true; N.toast('Rien à exporter avec ces filtres.', 'error'); return false; };
    const csv = () => {
      if (!guard()) return;
      N.export.csv(`archives-${kind}`, [['Référence', 'Date', 'Fin', 'Activité', 'Type', 'Club(s)', 'Statut', 'Motif de refus', 'Budget prévu', 'Subvention ADE', 'Participants (bilan)', 'Invités', 'Budget réel', 'Résumé du bilan', 'Points forts', 'Difficultés']]
        .concat(shown.map((r) => [r.id, N.dates.short(r.date), r.endDate && r.endDate !== r.date ? N.dates.short(r.endDate) : '', r.title, r.type || '', clubsOf(r).join(' + '), statusTxt(r), r.status === 'refused' ? refusalNote(r) : '', r.budget || 0, r.ade ? r.ade.subvention || 0 : 0,
          r.bilan ? presences(r) : '', r.bilan ? r.bilan.guests || 0 : '', r.bilan ? r.bilan.budgetReal : '', r.bilan ? r.bilan.summary : '', r.bilan ? r.bilan.strengths : '', r.bilan ? r.bilan.difficulties : ''])));
    };
    const pdf = () => {
      if (!guard()) return;
      const sections = [
        { heading: 'Indicateurs clés', columns: ['Indicateur', 'Valeur'], rows: [
          ['Dossiers déposés', S.total], ['Acceptées', `${S.accepted}${S.rate == null ? '' : ` (taux d'acceptation ${S.rate} %)`}`], ['Refusées', S.refused], ['En cours de validation', S.inflight],
          ['Activités réalisées (bilan déposé)', S.done], ['Bilans attendus', S.due], ['Participants (bilans)', S.participants], ['Budget prévu (activités acceptées)', mad(S.budget)], ['Budget réel (bilans)', mad(S.budgetReal)], ['Subvention ADE accordée', mad(S.subvention)]] },
      ];
      if (months.length > 1 && months.some((k) => S.byMonth[k])) sections.push({ heading: 'Répartition par mois', columns: ['Mois', 'Dossiers', 'Acceptées', 'Refusées', 'Réalisées', 'Participants', 'Budget réel'], rows: months.filter((k) => S.byMonth[k]).map((k) => { const s = compute(shown.filter((r) => String(r.date).slice(0, 7) === k)); return [monthLabel(k), s.total, s.accepted, s.refused, s.done, s.participants, mad(s.budgetReal)]; }) });
      if (clubs.length) sections.push({ heading: 'Synthèse par club', columns: ['Club', 'Dossiers', 'Acceptées', 'Refusées', 'Réalisées', 'Participants', 'Budget prévu', 'Budget réel', 'Subvention ADE'], rows: clubs.map((x) => [x.name, x.n, x.acc, x.ref, x.done, x.part, mad(x.budget), mad(x.real), mad(x.sub)]) });
      sections.push({ heading: 'Liste des activités', columns: ['Date', 'Activité', 'Club(s)', 'Statut', 'Particip.', 'Budget réel'], rows: shown.map((r) => [N.dates.short(r.date), r.title, clubsOf(r).join(' + '), statusTxt(r), r.bilan ? presences(r) : '', r.bilan ? mad(r.bilan.budgetReal) : '']) });
      const refused = shown.filter((r) => r.status === 'refused');
      if (refused.length) sections.push({ heading: 'Dossiers refusés et motifs', columns: ['Activité', 'Club(s)', 'Refusé par', 'Motif'], rows: refused.map((r) => [r.title, clubsOf(r).join(' + '), STAGE[refusedAt(r)] || '', refusalNote(r) || '—']) });
      const done = shown.filter((r) => r.bilan);
      if (done.length) sections.push({ heading: 'Bilans des activités réalisées', columns: ['Activité', 'Particip.', 'Résumé', 'Difficultés rencontrées'], rows: done.map((r) => [`${r.title}\n${N.dates.short(r.date)}`, presences(r), r.bilan.summary || '', r.bilan.difficulties || '—']) });
      return N.export.pdf({ title, subtitle, filename: `rapport-${kind}-${y === 'all' ? 'tous-mandats' : y}${m ? '-' + m : ''}`, landscape: true, sections });
    };
    K.on(root, {
      csv, pdf,
      open: (b) => ctx.go('activite-detail', { ref: b.dataset.id }),
      bilan: (b) => ctx.go('details-bilan-activite', { id: b.dataset.id }),
    });
  });
})();
