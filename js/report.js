/* N7SL — rapports d'activités (mandat / mois / club) : indicateurs, graphiques, exports PDF · Excel · CSV.
   Partagé par la Responsable VE (archives, vue d'ensemble) et le président du club (rapport de son club). */
(function () {
  'use strict';
  const N = window.N7SL = window.N7SL || {};
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const MSHORT = ['Janv.', 'Févr.', 'Mars', 'Avr.', 'Mai', 'Juin', 'Juil.', 'Août', 'Sept.', 'Oct.', 'Nov.', 'Déc.'];
  const STAGE = { parrain: 'Marraine / Parrain', ade: 'Bureau ADE', direction: 'Vice-Direction', ve: 'Responsable VE', logistics: 'Secrétariat général' };
  const RAW_STAGE = { REFUSEE_PARRAIN: 'parrain', REFUSEE_ADE: 'ade', REFUSEE_ADMINISTRATION: 'direction', REFUSEE_RESPONSABLE: 've', REFUSEE_SG: 'logistics' };
  const GROUPS = [['all', 'Toutes les issues'], ['accepted', 'Acceptées'], ['done', 'Réalisées (bilan déposé)'], ['due', 'Bilan attendu'], ['inflight', 'En cours de validation'], ['refused', 'Refusées']];
  const PENDING = ['pending_parrain', 'pending_ade', 'pending_direction', 'pending_ve', 'pending_logistics', 'revision'];
  const PAL = { blue: [15, 61, 117], green: [22, 130, 93], red: [192, 48, 43], gold: [245, 184, 0], grey: [140, 150, 165] };
  const rgb = (k) => `rgb(${PAL[k].join(',')})`;

  const R = {
    MONTHS, MSHORT, STAGE, GROUPS, PENDING, PAL,
    acad(iso) { const y = Number(String(iso).slice(0, 4)), m = Number(String(iso).slice(5, 7)); return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`; },
    monthsOf(year) { const [a, b] = year.split('-').map(Number); return [9, 10, 11, 12, 1, 2, 3, 4, 5, 6, 7, 8].map((m) => `${m >= 9 ? a : b}-${String(m).padStart(2, '0')}`); },
    monthLabel(ym) { return `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`; },
    /* jsPDF (Helvetica) ne sait pas afficher les espaces insécables fines : on formate à la main. */
    mad(n) { return `${Math.round(Number(n) || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} MAD`; },
    clubName(id) { if (id == null || id === 'ADE') return 'ADE ENSET'; const c = N.clubs.get(id); return c ? c.name : id; },
    clubIdsOf(r) { return (r.clubIds && r.clubIds.length) ? r.clubIds : [r.clubId]; },
    clubsOf(r) { return R.clubIdsOf(r).map(R.clubName); },
    refusedAt(r) { const s = RAW_STAGE[r.rawStatus]; if (s) return s; const l = (r.log || []).filter((x) => x.action === 'refused').pop(); return l ? l.stage : null; },
    refusalNote(r) { return r.note || ((r.log || []).filter((x) => x.action === 'refused').pop() || {}).note || ''; },
    isDone: (r) => r.status === 'archived',
    isAccepted: (r) => r.status === 'validated' || r.status === 'archived',
    isDue: (r) => r.status === 'validated' && r.date <= N.dates.todayISO(),
    inGroup(r, g) { return g === 'all' || (g === 'accepted' && R.isAccepted(r)) || (g === 'done' && R.isDone(r)) || (g === 'due' && R.isDue(r)) || (g === 'inflight' && PENDING.includes(r.status)) || (g === 'refused' && r.status === 'refused'); },
    presences(r) { return (r.bilan ? (r.bilan.attendance && r.bilan.attendance.count ? r.bilan.attendance.count : r.bilan.participants) : 0) || 0; },
    statusTxt(r) { return N.requests.statusMeta(r.status).label + (r.status === 'refused' && R.refusedAt(r) ? ` (${STAGE[R.refusedAt(r)]})` : ''); },

    compute(list) {
      const acc = list.filter(R.isAccepted), ref = list.filter((r) => r.status === 'refused'), done = list.filter(R.isDone);
      const decided = acc.length + ref.length;
      const by = (fn) => { const o = {}; list.forEach((r) => [].concat(fn(r)).forEach((k) => { if (k) o[k] = (o[k] || 0) + 1; })); return o; };
      return {
        total: list.length, accepted: acc.length, refused: ref.length, inflight: list.filter((r) => PENDING.includes(r.status)).length,
        done: done.length, due: list.filter(R.isDue).length,
        rate: decided ? Math.round((acc.length / decided) * 100) : null,
        participants: done.reduce((s, r) => s + R.presences(r), 0),
        budget: acc.reduce((s, r) => s + (Number(r.budget) || 0), 0),
        budgetReal: done.reduce((s, r) => s + (r.bilan ? Number(r.bilan.budgetReal) || 0 : 0), 0),
        subvention: acc.reduce((s, r) => s + (r.ade ? Number(r.ade.subvention) || 0 : 0), 0),
        byStage: by((r) => (r.status === 'refused' ? R.refusedAt(r) : null)),
        byType: by((r) => r.type || 'Autre'),
        byMonth: by((r) => String(r.date).slice(0, 7)),
      };
    },
    clubRows(list) {
      const ids = []; list.forEach((r) => R.clubIdsOf(r).forEach((id) => { if (!ids.includes(id)) ids.push(id); }));
      return ids.map((id) => {
        const l = list.filter((r) => R.clubIdsOf(r).includes(id)), s = R.compute(l);
        return { id, name: R.clubName(id), list: l, n: l.length, acc: s.accepted, ref: s.refused, done: s.done, part: s.participants, budget: s.budget, real: s.budgetReal, sub: s.subvention };
      }).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name, 'fr'));
    },

    /** Période choisie -> libellés. o = {y, m, c, g} */
    meta(o) {
      const kind = o.m ? 'mensuel' : (o.y === 'all' ? 'global' : 'annuel');
      const period = o.y === 'all' ? 'Tous les mandats' : (o.m ? R.monthLabel(o.m) : `Mandat ${o.y}`);
      const club = o.c ? R.clubName(o.c) : '';
      const grp = o.g && o.g !== 'all' ? GROUPS.find((x) => x[0] === o.g)[1] : '';
      return { kind, period, club, title: club ? `Rapport ${kind} · ${club}` : `Rapport ${kind} d'activités`, subtitle: [period, club, grp].filter(Boolean).join(' · ') };
    },

    /** Définition des graphiques (affichage écran + PDF). */
    charts(list, o) {
      const S = R.compute(list), out = [];
      const months = o.y === 'all' ? Object.keys(S.byMonth).sort() : (o.m ? [] : R.monthsOf(o.y));
      if (months.length > 1 && months.some((k) => S.byMonth[k])) {
        out.push({ title: 'Dossiers par mois', kind: 'columns', wide: true, items: months.map((k) => ({ label: o.y === 'all' ? `${k.slice(5)}/${k.slice(2, 4)}` : MSHORT[Number(k.slice(5, 7)) - 1], value: S.byMonth[k] || 0, color: 'blue' })) });
      }
      const issue = [['Acceptées', S.accepted, 'green'], ['Refusées', S.refused, 'red'], ['En cours', S.inflight, 'gold']].filter((x) => x[1]);
      if (issue.length) out.push({ title: 'Issue des dossiers', kind: 'bars', items: issue.map((x) => ({ label: x[0], value: x[1], color: x[2] })) });
      const stage = Object.keys(S.byStage).filter((k) => S.byStage[k]);
      if (stage.length) out.push({ title: 'Refus par étape', kind: 'bars', items: stage.map((k) => ({ label: STAGE[k] || k, value: S.byStage[k], color: 'red' })) });
      const types = Object.entries(S.byType).sort((a, b) => b[1] - a[1]).slice(0, 8);
      if (types.length) out.push({ title: "Par type d'activité", kind: 'bars', items: types.map((x) => ({ label: x[0], value: x[1], color: 'blue' })) });
      const clubs = R.clubRows(list);
      if (!o.c && clubs.length > 1) out.push({ title: 'Par club', kind: 'bars', items: clubs.slice(0, 8).map((x) => ({ label: x.name, value: x.n, color: 'gold' })) });
      return out;
    },
    chartsHtml(defs) {
      const e = N.esc;
      const bars = (items) => { const max = Math.max(1, ...items.map((i) => i.value)); return `<ul class="flex flex-col gap-2">${items.map((i) => `<li class="grid grid-cols-[minmax(6rem,11rem)_1fr_auto] items-center gap-3 font-body text-body-md"><span class="truncate" title="${e(i.label)}">${e(i.label)}</span><span class="h-4 border-2 border-light-outline rounded-sm bg-light-surface-container-low overflow-hidden"><span class="block h-full" style="width:${Math.round((i.value / max) * 100)}%;background:${rgb(i.color)}"></span></span><strong class="font-label text-label-md tabular-nums">${i.value}</strong></li>`).join('')}</ul>`; };
      const cols = (items) => { const max = Math.max(1, ...items.map((i) => i.value)); return `<div class="flex items-end gap-1.5 h-44 pt-5">${items.map((i) => `<div class="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1"><strong class="font-label text-label-sm tabular-nums">${i.value || ''}</strong><span class="w-full rounded-t-sm" style="height:${Math.max(i.value ? 4 : 1, Math.round((i.value / max) * 100))}%;background:${rgb(i.color)}"></span></div>`).join('')}</div><div class="flex gap-1.5 mt-1">${items.map((i) => `<span class="flex-1 min-w-0 text-center font-label text-label-sm text-light-on-surface-variant truncate">${e(i.label)}</span>`).join('')}</div>`; };
      return defs.map((d) => `<div class="${N.kit.cls.card} ${d.wide ? 'lg:col-span-2' : ''}"><h2 class="font-headline text-headline-sm mb-3">${e(d.title)}</h2>${d.kind === 'columns' ? cols(d.items) : bars(d.items)}</div>`).join('');
    },
    kpiTiles(S) {
      return [
        [['Dossiers', String(S.total)], ['Acceptées', String(S.accepted), S.rate == null ? 'aucune décision' : `taux d'acceptation ${S.rate} %`], ['Refusées', String(S.refused)], ['En cours de validation', String(S.inflight)]],
        [['Activités réalisées', String(S.done), S.due ? `${S.due} bilan(s) attendu(s)` : 'bilans à jour'], ['Participants', String(S.participants), 'selon les bilans déposés'], ['Budget réel', R.mad(S.budgetReal), `prévu : ${R.mad(S.budget)}`], ['Subvention ADE accordée', R.mad(S.subvention)]],
      ];
    },

    /* ---------- tableaux communs aux exports ---------- */
    activityHead: ['Référence', 'Date', 'Fin', 'Activité', 'Type', 'Club(s)', 'Statut', 'Motif de refus', 'Budget prévu', 'Subvention ADE', 'Participants (bilan)', 'Invités', 'Budget réel', 'Résumé du bilan', 'Points forts', 'Difficultés'],
    activityRow(r) {
      return [r.id, N.dates.short(r.date), r.endDate && r.endDate !== r.date ? N.dates.short(r.endDate) : '', r.title, r.type || '', R.clubsOf(r).join(' + '), R.statusTxt(r), r.status === 'refused' ? R.refusalNote(r) : '',
        Number(r.budget) || 0, r.ade ? Number(r.ade.subvention) || 0 : 0, r.bilan ? R.presences(r) : '', r.bilan ? Number(r.bilan.guests) || 0 : '', r.bilan ? Number(r.bilan.budgetReal) || 0 : '', r.bilan ? r.bilan.summary || '' : '', r.bilan ? r.bilan.strengths || '' : '', r.bilan ? r.bilan.difficulties || '' : ''];
    },
    monthRows(list, o) {
      const S = R.compute(list);
      const ks = o.y === 'all' ? Object.keys(S.byMonth).sort() : (o.m ? [o.m] : R.monthsOf(o.y));
      return ks.filter((k) => S.byMonth[k]).map((k) => { const s = R.compute(list.filter((r) => String(r.date).slice(0, 7) === k)); return [R.monthLabel(k), s.total, s.accepted, s.refused, s.done, s.participants, s.budget, s.budgetReal]; });
    },
    fileName(o, ext) { const m = R.meta(o); return `rapport-${m.kind}-${o.c ? R.clubName(o.c).replace(/\s+/g, '-') + '-' : ''}${o.y === 'all' ? 'tous-mandats' : o.y}${o.m ? '-' + o.m : ''}`; },

    csv(list, o) { N.export.csv(R.fileName(o).replace('rapport', 'archives'), [R.activityHead].concat(list.map(R.activityRow))); },

    async pdf(list, o) {
      const M = R.meta(o), S = R.compute(list), P = R.mad;
      const club = o.c ? N.clubs.get(o.c) : null;
      const sections = [{ heading: 'Indicateurs clés', kpis: R.kpiTiles(S) }];
      const defs = R.charts(list, o);
      if (defs.length) sections.push({ heading: 'Statistiques', charts: defs });
      const clubs = R.clubRows(list);
      if (!o.c && clubs.length > 1) sections.push({ heading: 'Synthèse par club', columns: ['Club', 'Dossiers', 'Acceptées', 'Refusées', 'Réalisées', 'Particip.', 'Budget réel', 'Subvention'], align: [0, 1, 1, 1, 1, 1, 1, 1], rows: clubs.map((x) => [x.name, x.n, x.acc, x.ref, x.done, x.part, P(x.real), P(x.sub)]) });
      sections.push({ heading: 'Liste des activités', columns: ['Date', 'Activité', 'Club(s)', 'Statut', 'Particip.', 'Budget réel'], rows: list.map((r) => [N.dates.short(r.date), r.title, R.clubsOf(r).join(' + '), R.statusTxt(r), r.bilan ? R.presences(r) : '', r.bilan ? P(r.bilan.budgetReal) : '']) });
      const refused = list.filter((r) => r.status === 'refused');
      if (refused.length) sections.push({ heading: 'Dossiers refusés et motifs', columns: ['Activité', 'Club(s)', 'Refusé par', 'Motif'], rows: refused.map((r) => [r.title, R.clubsOf(r).join(' + '), STAGE[R.refusedAt(r)] || '', R.refusalNote(r) || '—']) });
      const done = list.filter((r) => r.bilan);
      if (done.length) sections.push({ heading: 'Bilans des activités réalisées', columns: ['Activité', 'Particip.', 'Résumé', 'Difficultés rencontrées'], rows: done.map((r) => [`${r.title}\n${N.dates.short(r.date)}`, R.presences(r), r.bilan.summary || '', r.bilan.difficulties || '—']) });
      return N.export.pdf({ report: true, title: M.title, subtitle: M.subtitle, filename: R.fileName(o), club: club ? { short: club.short, name: club.name, logo: club.logo } : null, sections });
    },

    async xlsx(list, o) {
      const M = R.meta(o), S = R.compute(list), clubs = R.clubRows(list);
      const head = (t) => [[t], [M.subtitle], []];
      const kpi = (s) => [['Indicateur', 'Valeur'], ['Dossiers déposés', s.total], ['Acceptées', s.accepted], ["Taux d'acceptation (%)", s.rate == null ? '' : s.rate], ['Refusées', s.refused], ['En cours de validation', s.inflight], ['Activités réalisées (bilan déposé)', s.done], ['Bilans attendus', s.due], ['Participants (bilans)', s.participants], ['Budget prévu (activités acceptées)', s.budget], ['Budget réel (bilans)', s.budgetReal], ['Subvention ADE accordée', s.subvention]];
      const sheets = [{ name: 'Synthèse', rows: head(M.title).concat(kpi(S)), widths: [38, 16] }];
      const mr = R.monthRows(list, o);
      if (mr.length > 1 || (mr.length === 1 && !o.m)) sheets.push({ name: 'Par mois', rows: [['Mois', 'Dossiers', 'Acceptées', 'Refusées', 'Réalisées', 'Participants', 'Budget prévu', 'Budget réel']].concat(mr), widths: [18, 10, 11, 10, 10, 13, 13, 13] });
      if (!o.c && clubs.length) sheets.push({ name: 'Par club', rows: [['Club', 'Dossiers', 'Acceptées', 'Refusées', 'Réalisées', 'Participants', 'Budget prévu', 'Budget réel', 'Subvention ADE']].concat(clubs.map((x) => [x.name, x.n, x.acc, x.ref, x.done, x.part, x.budget, x.real, x.sub])), widths: [32, 10, 11, 10, 10, 13, 13, 13, 15] });
      sheets.push({ name: 'Activités', rows: [R.activityHead].concat(list.map(R.activityRow)), widths: [16, 12, 12, 34, 16, 30, 26, 34, 13, 14, 16, 9, 13, 50, 40, 40] });
      const refused = list.filter((r) => r.status === 'refused');
      if (refused.length) sheets.push({ name: 'Refus', rows: [['Activité', 'Club(s)', 'Refusé par', 'Motif']].concat(refused.map((r) => [r.title, R.clubsOf(r).join(' + '), STAGE[R.refusedAt(r)] || '', R.refusalNote(r)])), widths: [34, 30, 22, 60] });
      const done = list.filter((r) => r.bilan);
      if (done.length) sheets.push({ name: 'Bilans', rows: [['Activité', 'Date', 'Participants', 'Invités', 'Budget réel', 'Résumé', 'Points forts', 'Difficultés']].concat(done.map((r) => [r.title, N.dates.short(r.date), R.presences(r), Number(r.bilan.guests) || 0, Number(r.bilan.budgetReal) || 0, r.bilan.summary || '', r.bilan.strengths || '', r.bilan.difficulties || ''])), widths: [34, 12, 13, 9, 13, 60, 40, 40] });
      /* Un onglet par club : le rapport de chaque club, prêt à lui être transmis. */
      if (!o.c && clubs.length > 1) {
        clubs.forEach((x) => {
          const s = R.compute(x.list);
          sheets.push({ name: x.name, widths: [16, 12, 12, 34, 16, 30, 26, 34, 13, 14, 16, 9, 13, 50, 40, 40],
            rows: head(`Rapport · ${x.name}`).concat(kpi(s), [[]], [R.activityHead], x.list.map(R.activityRow)) });
        });
      }
      return N.export.xlsx(R.fileName(o), sheets);
    },
  };

  /* ---------- Rapport logistique (Secrétariat général) ---------- */
  R.log = {
    GROUPS: [['all', 'Tous les dossiers'], ['todo', 'À viser'], ['done', 'Visés'], ['refused', 'Refusés par le SG']],
    needs: (r) => !!(r.logistics && r.logistics.needed),
    group(r) { if (r.status === 'pending_logistics') return 'todo'; if (r.status === 'validated' || r.status === 'archived') return 'done'; if (r.status === 'refused' && R.refusedAt(r) === 'logistics') return 'refused'; return null; },
    items(r) { return (r.resources || []).filter((x) => x.kind === 'LOGISTIQUE').map((x) => ({ name: x.name, qty: Number(x.qty) || 1, granted: x.adminApproved != null ? !!x.adminApproved : x.approved !== false })); },
    label: { todo: 'À viser', done: 'Visé', refused: 'Refusé par le SG' },
    compute(list) {
      const byItem = {}, byClub = {}, byMonth = {}; let req = 0, granted = 0;
      list.forEach((r) => {
        R.log.items(r).forEach((it) => { const o = byItem[it.name] || (byItem[it.name] = { req: 0, granted: 0, dossiers: 0 }); o.req += it.qty; o.dossiers += 1; req += it.qty; if (it.granted) { o.granted += it.qty; granted += it.qty; } });
        R.clubIdsOf(r).forEach((id) => { byClub[id] = (byClub[id] || 0) + 1; });
        const k = String(r.date).slice(0, 7); byMonth[k] = (byMonth[k] || 0) + 1;
      });
      const g = (k) => list.filter((r) => R.log.group(r) === k).length;
      return { total: list.length, todo: g('todo'), done: g('done'), refused: g('refused'), req, granted, budget: list.reduce((s, r) => s + (Number(r.budget) || 0), 0), byItem, byClub, byMonth };
    },
    kpiTiles(S) {
      return [[['Dossiers avec logistique', String(S.total)], ['À viser', String(S.todo), 'en attente du SG'], ['Visés', String(S.done)], ['Refusés par le SG', String(S.refused)]],
        [['Éléments demandés', String(S.req), 'quantités cumulées'], ['Éléments accordés', String(S.granted), S.req ? `${Math.round((S.granted / S.req) * 100)} % des demandes` : ''], ['Clubs concernés', String(Object.keys(S.byClub).length)], ['Budget des dossiers', R.mad(S.budget)]]];
    },
    charts(list, o) {
      const S = R.log.compute(list), out = [];
      const months = o.y === 'all' ? Object.keys(S.byMonth).sort() : (o.m ? [] : R.monthsOf(o.y));
      if (months.length > 1 && months.some((k) => S.byMonth[k])) out.push({ title: 'Dossiers avec logistique par mois', kind: 'columns', wide: true, items: months.map((k) => ({ label: o.y === 'all' ? `${k.slice(5)}/${k.slice(2, 4)}` : MSHORT[Number(k.slice(5, 7)) - 1], value: S.byMonth[k] || 0, color: 'blue' })) });
      const st = [['À viser', S.todo, 'gold'], ['Visés', S.done, 'green'], ['Refusés', S.refused, 'red']].filter((x) => x[1]);
      if (st.length) out.push({ title: 'Décisions du SG', kind: 'bars', items: st.map((x) => ({ label: x[0], value: x[1], color: x[2] })) });
      const items = Object.entries(S.byItem).sort((a, b) => b[1].req - a[1].req).slice(0, 8);
      if (items.length) out.push({ title: 'Éléments les plus demandés', kind: 'bars', items: items.map((x) => ({ label: x[0], value: x[1].req, color: 'blue' })) });
      const clubs = Object.entries(S.byClub).sort((a, b) => b[1] - a[1]).slice(0, 8);
      if (!o.c && clubs.length > 1) out.push({ title: 'Par club', kind: 'bars', items: clubs.map((x) => ({ label: R.clubName(x[0]), value: x[1], color: 'gold' })) });
      return out;
    },
    needsTxt(r) { const it = R.log.items(r); return it.length ? it.map((x) => `${x.name} ×${x.qty}${x.granted ? '' : ' (non accordé)'}`).join(', ') : ((r.logistics && r.logistics.detail) || ''); },
    meta(o) { const m = R.meta(o); return { kind: m.kind, period: m.period, title: m.club ? `Rapport logistique ${m.kind} · ${m.club}` : `Rapport logistique ${m.kind}`, subtitle: [m.period, m.club, o.g && o.g !== 'all' ? R.log.GROUPS.find((x) => x[0] === o.g)[1] : ''].filter(Boolean).join(' · ') }; },
    fileName(o) { return `rapport-logistique-${R.log.meta(o).kind}-${o.y === 'all' ? 'tous-mandats' : o.y}${o.m ? '-' + o.m : ''}`; },
    itemRows(S) { return Object.entries(S.byItem).sort((a, b) => b[1].req - a[1].req).map((x) => [x[0], x[1].req, x[1].granted, x[1].req - x[1].granted, x[1].dossiers]); },
    dossierHead: ['Référence', 'Date', 'Activité', 'Club(s)', 'Besoins logistiques', 'Précisions', 'Statut SG', 'Motif de refus', 'Budget'],
    dossierRow: (r) => [r.id, N.dates.short(r.date), r.title, R.clubsOf(r).join(' + '), R.log.needsTxt(r), (r.logistics && r.logistics.detail) || '', R.log.label[R.log.group(r)] || '', R.log.group(r) === 'refused' ? R.refusalNote(r) : '', Number(r.budget) || 0],
    csv(list, o) { N.export.csv(R.log.fileName(o), [R.log.dossierHead].concat(list.map(R.log.dossierRow))); },
    async pdf(list, o) {
      const M = R.log.meta(o), S = R.log.compute(list);
      const sections = [{ heading: 'Indicateurs clés', kpis: R.log.kpiTiles(S) }];
      const defs = R.log.charts(list, o); if (defs.length) sections.push({ heading: 'Statistiques', charts: defs });
      const ir = R.log.itemRows(S);
      if (ir.length) sections.push({ heading: 'Éléments logistiques', columns: ['Élément', 'Demandé', 'Accordé', 'Non accordé', 'Dossiers'], align: [0, 1, 1, 1, 1], rows: ir });
      sections.push({ heading: 'Dossiers', columns: ['Date', 'Activité', 'Club(s)', 'Besoins', 'Statut SG'], rows: list.map((r) => [N.dates.short(r.date), r.title, R.clubsOf(r).join(' + '), R.log.needsTxt(r) || '—', R.log.label[R.log.group(r)] || '']) });
      const refused = list.filter((r) => R.log.group(r) === 'refused');
      if (refused.length) sections.push({ heading: 'Refus et motifs', columns: ['Activité', 'Club(s)', 'Motif'], rows: refused.map((r) => [r.title, R.clubsOf(r).join(' + '), R.refusalNote(r) || '—']) });
      return N.export.pdf({ report: true, title: M.title, subtitle: M.subtitle, filename: R.log.fileName(o), club: o.c && N.clubs.get(o.c) ? { short: N.clubs.get(o.c).short, name: N.clubs.get(o.c).name, logo: N.clubs.get(o.c).logo } : null, sections });
    },
    async xlsx(list, o) {
      const M = R.log.meta(o), S = R.log.compute(list), k = S;
      const sheets = [{ name: 'Synthèse', widths: [38, 16], rows: [[M.title], [M.subtitle], [], ['Indicateur', 'Valeur'], ['Dossiers avec logistique', k.total], ['À viser', k.todo], ['Visés', k.done], ['Refusés par le SG', k.refused], ['Éléments demandés', k.req], ['Éléments accordés', k.granted], ['Clubs concernés', Object.keys(k.byClub).length], ['Budget des dossiers', k.budget]] },
        { name: 'Éléments', widths: [34, 11, 11, 13, 11], rows: [['Élément', 'Demandé', 'Accordé', 'Non accordé', 'Dossiers']].concat(R.log.itemRows(S)) },
        { name: 'Par club', widths: [32, 12], rows: [['Club', 'Dossiers']].concat(Object.entries(S.byClub).sort((a, b) => b[1] - a[1]).map((x) => [R.clubName(x[0]), x[1]])) },
        { name: 'Dossiers', widths: [16, 12, 34, 30, 50, 40, 16, 40, 12], rows: [R.log.dossierHead].concat(list.map(R.log.dossierRow)) }];
      return N.export.xlsx(R.log.fileName(o), sheets);
    },
  };
  N.report = R;
})();
