/* Vie Étudiante — workflow views. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  const bars = (items, fmt) => { const max = Math.max(1, ...items.map((i) => i[1])); return `<ul class="flex flex-col gap-2">${items.map((i) => `<li class="grid grid-cols-[minmax(7rem,12rem)_1fr_auto] items-center gap-3 font-body text-body-md"><span class="truncate">${e(i[0])}</span><span class="h-4 border-2 border-light-outline rounded bg-light-surface-container"><span class="block h-full bg-light-primary" style="width:${Math.round((i[1] / max) * 100)}%"></span></span><span class="tabular-nums font-label text-label-md">${e(fmt ? fmt(i[1]) : i[1])}</span></li>`).join('')}</ul>`; };

  /* ---------- tableau-de-bord ---------- */
  N.views.register('tableau-de-bord', (main, ctx) => {
    const u = ctx.user, g = N.stats.global(), by = N.stats.byStatus(), env = N.stats.adeEnvelope();
    const inbox = N.workflow.inbox(u);
    const upcoming = N.requests.list({ status: 'validated', from: N.dates.todayISO() }).slice(0, 6);
    const notifs = N.notifications.list(u, { limit: 6 });
    const perClub = N.clubs.list().map((c) => [c.short || c.name, N.requests.list({ clubId: c.id }).length]).sort((a, b) => b[1] - a[1]);
    K.mount(main, K.page('Tableau de bord', 'Vue d\'ensemble de la vie étudiante', K.btn('Ouvrir la boîte', 'data-act="box"', 'p', 'inbox'),
      K.kpis([['Activités réalisées', String(g.archived), 'bilans déposés'], ['Activités validées', String(g.validated), 'à venir ou à clôturer'], ['Dossiers en cours', String(g.inFlight), 'dans le circuit'], ['Dossiers refusés', String(N.requests.list({ status: 'refused' }).length), 'au total'], ['Prix décernés', String(N.prizes.list().length), 'toutes activités'], ['Clubs actifs', String(g.clubs), `${N.money(env.used)} de subventions engagées`]])
      + `<section class="grid grid-cols-1 lg:grid-cols-2 gap-6"><div class="${cls.card} flex flex-col gap-3"><h2 class="font-headline text-headline-sm">Dossiers par statut</h2>${bars(Object.keys(by).map((s) => [N.requests.statusMeta(s).short || N.requests.statusMeta(s).label, by[s]]))}</div><div class="${cls.card} flex flex-col gap-3"><h2 class="font-headline text-headline-sm">Dossiers par club</h2>${bars(perClub)}</div></section>`
      + `<section class="${cls.card}"><h2 class="font-headline text-headline-sm mb-2">Derniers prix décernés</h2>${K.table(['Activité', 'Prix', 'Rang', 'Lauréat'], N.prizes.list().slice(0, 5).map((p) => [e(p.activity), `<strong>${e(p.title)}</strong>`, p.rank ? String(p.rank) : '—', e(p.winner || '—')]), 'Aucun prix enregistré.')}</section>`
      + `<section class="grid grid-cols-1 lg:grid-cols-2 gap-6"><div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-2">Prochaines activités validées</h2>${upcoming.length ? `<ul class="flex flex-col gap-2">${upcoming.map((r) => `<li class="font-body text-body-md"><strong>${e(N.dates.dayMonth(r.date))}</strong> — ${e(r.title)} <span class="text-light-on-surface-variant">(${e(K.clubName(r.clubId))}, ${e(K.where(r))})</span></li>`).join('')}</ul>` : N.ui.emptyState('Aucune activité validée à venir.')}</div><div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-2">Notifications</h2>${notifs.length ? `<ul class="flex flex-col gap-2">${notifs.map((n) => `<li class="font-body text-body-md">${e(N.dates.ts(n.at))} — ${e(n.text)}</li>`).join('')}</ul>` : N.ui.emptyState('Aucune notification.')}</div></section>`));
    main.querySelector('[data-act=box]').addEventListener('click', () => ctx.go('boite-activites', {}));
  });

  /* ---------- boite-activites ---------- */
  N.views.register('boite-activites', (main, ctx) => {
    const u = ctx.user;
    const tab = ctx.params.t || (ctx.user.wf === 'RVE' ? 'todo' : 'all');
    const sortDir = ctx.params.sort === 'asc' ? 'asc' : 'desc';
    const todo = N.workflow.inbox(u);
    const all = N.requests.list({});
    const listing = (tab === 'todo' ? todo : tab === 'all' ? all : all.filter((r) => r.status === tab))
      .slice()
      .sort((a, b) => sortDir === 'desc' ? (b.createdAt || 0) - (a.createdAt || 0) : (a.createdAt || 0) - (b.createdAt || 0));
    const pickId = ctx.params.id && all.find((r) => r.id === ctx.params.id) ? ctx.params.id : (listing[0] || {}).id;
    const cur = all.find((r) => r.id === pickId);
    const mineStage = !!(cur && cur.status === 'pending_ve' && N.store.serverMode && u.wf === 'RVE');
    const panelExtra = cur ? (mineStage ? `
      <div class="pt-2 flex flex-col gap-3">${(cur.resources || []).length ? `<div class="flex flex-col gap-1.5"><span class="font-label text-label-md">Ressources demandées — la Responsable VE a le dernier mot : décochez ce qui n'est pas accordé</span>${cur.resources.map((x) => `<label class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-2 border-light-outline rounded bg-light-surface-container-low cursor-pointer"><span class="flex items-center gap-3 min-w-0"><input type="checkbox" data-ven="${e(x.id)}" ${x.approved === false ? '' : 'checked'} class="w-5 h-5 shrink-0"><span class="font-body text-body-md">${e(x.name)} <span class="text-light-on-surface-variant">× ${x.qtyApproved || x.qty} · ${x.kind === 'LOGISTIQUE' ? 'logistique' : 'matériel'}</span></span></span><span class="font-label text-label-sm text-light-on-surface-variant">ADE : ${x.approved == null ? '—' : (x.approved ? 'retenu' : 'non retenu')}</span></label>`).join('')}</div>` : ''}<label class="font-label text-label-md" for="vnote">Motif (obligatoire pour un refus, 10 caractères minimum)</label><textarea id="vnote" rows="2" maxlength="600" class="${cls.input}"></textarea>
        <div class="flex flex-wrap justify-end gap-3">${K.btn('Refuser', 'data-act="refuse"', 'd', 'block')}${K.btn('Valider et transmettre à la Vice-Direction', 'data-act="approve"', 'p', 'check_circle')}</div></div>` : '') : '';
    const root = K.mount(main, K.page('Boîte d\'activités', 'Dossiers reçus après l\'ADE : contrôle puis transmission à la Vice-Direction', K.pill(`${all.length} dossiers`),
      `${K.tabs([['todo', `À traiter (${todo.length})`], ['all', 'Tous'], ['pending_ade', 'Chez l’ADE'], ['pending_ve', 'À contrôler'], ['pending_direction', 'Vice-Direction'], ['pending_logistics', 'SG'], ['validated', 'Acceptées'], ['refused', 'Refusées']], tab)}
      <section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"><div class="lg:col-span-5 flex flex-col gap-3"><div class="flex gap-2"><button type="button" data-sort class="px-3 py-2 border-2 border-light-outline rounded bg-light-surface-container-lowest font-label text-label-sm shrink-0">${sortDir === 'desc' ? 'Tri : Plus récents' : 'Tri : Plus anciens'}</button><input type="search" data-q aria-label="Rechercher" placeholder="Rechercher une activité…" class="${cls.input}"></div><div data-queue class="flex flex-col gap-3">${listing.length ? listing.map((r) => `<div data-it>${K.item(r, r.id === pickId, N.requests.statusMeta(r.status).short || N.requests.statusMeta(r.status).label)}</div>`).join('') : N.ui.emptyState('Aucun dossier.', 'task_alt')}</div></div>
      ${cur ? `<article class="lg:col-span-7 ${cls.card} flex flex-col gap-5">${K.detail(cur, panelExtra && !mineStage ? '' : '')}${panelExtra}</article>` : `<div class="lg:col-span-7">${N.ui.emptyState('Sélectionnez un dossier.')}</div>`}</section>`));
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => ctx.go('boite-activites', { t: b.dataset.tab, sort: sortDir })));
    root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => ctx.go('boite-activites', { t: tab, sort: sortDir, id: b.dataset.pick })));
    const sortBtn = root.querySelector('[data-sort]');
    if (sortBtn) sortBtn.addEventListener('click', () => ctx.go('boite-activites', { t: tab, sort: sortDir === 'desc' ? 'asc' : 'desc', id: pickId }));
    root.querySelector('[data-q]').addEventListener('input', (ev) => { const q = ev.target.value.trim().toLowerCase(); root.querySelectorAll('[data-it]').forEach((d) => { d.style.display = !q || d.textContent.toLowerCase().includes(q) ? '' : 'none'; }); });
    if (!cur || !mineStage) return;
    const decide = (decision, msg) => { const needs = Array.from(root.querySelectorAll('[data-ven]')).map((c) => ({ id: c.getAttribute('data-ven'), approved: c.checked, qty: 1 })); const r = N.workflow.decide(cur.id, u, { decision, note: root.querySelector('#vnote').value, needs }); if (N.ui.report(r, msg)) { N.ui.updateBadges(); ctx.go('boite-activites', { t: tab }); } };
    K.on(root, {
      approve: () => N.ui.ask({ title: 'Transmettre à la Vice-Direction ?', text: `« ${cur.title} » sera transmis à la Vice-Direction pour les salles et la décision.`, submit: 'Valider et transmettre', icon: 'check_circle' }, () => { decide('approve', 'Dossier transmis à la Vice-Direction.'); }),
      refuse: () => N.ui.ask({ title: 'Refuser ce dossier ?', text: 'Le motif sera transmis au club.', submit: 'Refuser', danger: true }, () => { decide('refuse', 'Dossier refusé.'); }),
    });
  });

  /* ---------- calendrier-salles ---------- */
  N.views.register('calendrier-salles', (main, ctx) => {
    const today = N.dates.todayISO();
    const ym = /^\d{4}-\d{2}$/.test(ctx.params.m || '') ? ctx.params.m : today.slice(0, 7);
    const room = ctx.params.room || 'all';
    const [Y, M] = ym.split('-').map(Number);
    const nDays = new Date(Y, M, 0).getDate(), lead = (N.dates.parse(`${ym}-01`).getDay() + 6) % 7;
    const bk = N.bookings.list({ from: `${ym}-01`, to: `${ym}-${String(nDays).padStart(2, '0')}` }).filter((b) => room === 'all' || b.roomId === room);
    const shift = (n) => { const d = new Date(Y, M - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
    const cells = []; for (let i = 0; i < lead; i++) cells.push('<div class="hidden md:block"></div>');
    for (let d = 1; d <= nDays; d++) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`; const day = bk.filter((b) => b.date === iso).sort((a, c) => a.start.localeCompare(c.start));
      cells.push(`<div class="min-h-[96px] border-2 ${iso === today ? 'border-light-primary' : 'border-light-outline'} rounded bg-light-surface-container-lowest p-1.5 flex flex-col gap-1 ${day.length ? '' : 'hidden md:flex'}"><span class="font-label text-label-sm text-light-on-surface-variant"><span class="md:hidden">${e(N.dates.weekday(iso))} </span>${d}</span>${day.map((b) => { const r = b.requestId ? N.requests.get(b.requestId) : null; return `<span title="${e(K.roomName(b.roomId))}" class="px-1.5 py-1 rounded border-2 border-light-outline font-label text-label-sm truncate ${b.status === 'blocked' ? 'bg-light-error-container' : b.status === 'confirmed' ? 'bg-light-secondary-container' : 'bg-light-tertiary-container'}">${e(b.start)} ${room === 'all' ? e(K.roomName(b.roomId)) + ' · ' : ''}${e(r ? r.title : b.reason || 'Bloqué')}</span>`; }).join('')}</div>`);
    }
    const root = K.mount(main, K.page('Calendrier des salles', 'Réservations confirmées, pré-réservations et blocages', `<div class="flex items-center gap-2">${K.btn('', 'data-act="prev" aria-label="Mois précédent"', 'sm', 'chevron_left')}<span class="font-headline text-headline-sm min-w-[10ch] text-center">${MONTHS[M - 1]} ${Y}</span>${K.btn('', 'data-act="next" aria-label="Mois suivant"', 'sm', 'chevron_right')}${K.btn('Aujourd\'hui', 'data-act="today"', 'sm')}</div>`,
      `${K.tabs([['all', 'Toutes les salles']].concat(N.rooms.list().map((r) => [r.id, r.name])), room, 'data-room')}
      <p class="font-body text-label-sm flex flex-wrap gap-3"><span class="px-2 border-2 border-light-outline rounded bg-light-secondary-container">Confirmé</span><span class="px-2 border-2 border-light-outline rounded bg-light-tertiary-container">Pré-réservé</span><span class="px-2 border-2 border-light-outline rounded bg-light-error-container">Bloqué</span></p>
      <section class="grid grid-cols-1 md:grid-cols-7 gap-2">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => `<div class="hidden md:block font-label text-label-md text-center uppercase">${d}</div>`).join('')}${cells.join('')}</section>`));
    K.on(root, { prev: () => ctx.go('calendrier-salles', { m: shift(-1), room }), next: () => ctx.go('calendrier-salles', { m: shift(1), room }), today: () => ctx.go('calendrier-salles', { room }) });
    root.querySelectorAll('[data-room]').forEach((b) => b.addEventListener('click', () => ctx.go('calendrier-salles', { m: ym, room: b.dataset.room })));
  });

  /* ---------- historique-archives ---------- */
  N.views.register('historique-archives', (main, ctx) => {
    const st = { s: 'all', q: '' };
    const base = () => N.requests.list({ status: ['archived', 'refused'], sort: 'date-desc' });
    const root = K.mount(main, K.page('Historique & archives', 'Activités archivées (bilan déposé) et dossiers refusés', K.btn('Exporter CSV', 'data-act="csv"', 's', 'download'),
      `<div class="flex flex-wrap items-center gap-3">${K.tabs([['all', 'Tous'], ['archived', 'Archivés'], ['refused', 'Refusés']], 'all')}<input type="search" data-q aria-label="Rechercher" placeholder="Rechercher…" class="${cls.input} max-w-xs"></div><div data-list></div>`));
    const view = () => base().filter((r) => (st.s === 'all' || r.status === st.s) && (!st.q || (r.title + K.clubName(r.clubId)).toLowerCase().includes(st.q)));
    const draw = () => { root.querySelector('[data-list]').innerHTML = K.table(['Date', 'Activité', 'Club', 'Statut', 'Participants', ''], view().map((r) => [e(N.dates.short(r.date)), `<strong>${e(r.title)}</strong>`, e(K.clubName(r.clubId)), N.ui.statusBadge(r.status, true), r.bilan ? String(r.bilan.participants) : '—', r.status === 'archived' ? `<a href="#details-bilan-activite?id=${e(r.id)}" class="underline font-label text-label-md">Voir le bilan</a>` : '']), 'Aucun dossier.'); };
    draw();
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { st.s = b.dataset.tab; root.querySelectorAll('[data-tab]').forEach((t) => { const on = t === b; t.setAttribute('aria-selected', on); t.className = t.className.replace(/bg-light-secondary-container shadow-brutal-sm|bg-light-surface-container-lowest hover:bg-light-surface-container-low/, on ? 'bg-light-secondary-container shadow-brutal-sm' : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'); }); draw(); }));
    root.querySelector('[data-q]').addEventListener('input', (ev) => { st.q = ev.target.value.trim().toLowerCase(); draw(); });
    K.on(root, { csv: () => { const v = view(); if (!v.length) return N.toast('Rien à exporter.', 'error'); N.export.csv('historique-archives', [['Date', 'Activité', 'Club', 'Statut', 'Participants', 'Budget réel']].concat(v.map((r) => [N.dates.short(r.date), r.title, K.clubName(r.clubId), N.requests.statusMeta(r.status).label, r.bilan ? r.bilan.participants : '', r.bilan ? r.bilan.budgetReal : '']))); } });
  });

  /* ---------- details-bilan-activite ---------- */
  N.views.register('details-bilan-activite', (main, ctx) => {
    const r = ctx.params.id ? N.requests.get(ctx.params.id) : N.requests.list({ status: 'archived', sort: 'date-desc' })[0];
    if (!r || !r.bilan) { K.mount(main, K.page('Détail du bilan', '', K.btn('Retour', 'data-act="back"', 's', 'arrow_back'), N.ui.emptyState('Aucun bilan disponible pour cette activité.'))); K.on(main, { back: () => ctx.go('historique-archives', {}) }); return; }
    const b = r.bilan, att = b.attendance;
    const root = K.mount(main, K.page(r.title, `${K.clubName(r.clubId)} · ${N.dates.long(r.date)}`, `<div class="flex flex-wrap gap-2">${K.btn('Retour', 'data-act="back"', 's', 'arrow_back')}${K.btn('Générer le rapport PDF', 'data-act="gen-bilan"', 'p', 'picture_as_pdf')}</div>`,
      K.kpis([['Participants', String(b.participants), att ? `${att.count} présences enregistrées` : 'pas de liste de présence'], ['Intervenants / invités', String(b.guests || 0)], ['Budget prévu', N.money(r.budget)], ['Budget réel', N.money(b.budgetReal), b.budgetReal > r.budget ? 'dépassement' : 'dans l\'enveloppe']])
      + `<section class="${cls.card} flex flex-col gap-3"><h2 class="font-headline text-headline-sm">Résumé</h2><p class="font-body text-body-md">${e(b.summary)}</p><h3 class="font-label text-label-md uppercase">Points forts</h3><p class="font-body text-body-md">${e(b.strengths || '—')}</p><h3 class="font-label text-label-md uppercase">Difficultés rencontrées</h3><p class="font-body text-body-md">${e(b.difficulties || '—')}</p></section>`
      + (() => {
        const at = N.stats.attendance({ requestId: r.id });
        const byN = Object.entries(at.byNiveau);
        const prof = byN.length ? byN : (att && att.profiles ? Object.entries(att.profiles) : []);
        const list = N.participation.list(r.id);
        return (prof.length ? `<section class="${cls.card}"><h2 class="font-headline text-headline-sm mb-2">Participants par niveau</h2>${bars(prof)}</section>` : '')
          + (list.length ? `<section><div class="flex flex-wrap items-center justify-between gap-3 mb-2"><h2 class="font-headline text-headline-sm">Présences nominatives (${at.present} présent(s) / ${list.length})</h2>${K.btn('Exporter', 'data-act="att-csv"', 'sm', 'download')}</div>${K.table(['Nom', 'CNE', 'Filière', 'Niveau', 'Statut'], list.map((a) => [e(a.name), e(a.cne), e(a.filiere || '—'), e(a.niveau || '—'), a.present ? 'Présent' : 'Absent']), '')}</section>` : '');
      })()
      + K.prizesBlock(r) + K.docsBlock(r)
      + `<section class="${cls.card}"><h2 class="font-headline text-headline-sm mb-2">Photos (${(b.photos || []).length})</h2><div data-photos class="grid grid-cols-2 sm:grid-cols-4 gap-3">${(b.photos || []).length ? '' : '<p class="font-body text-body-md col-span-full">Aucune photo déposée.</p>'}</div></section>`));
    K.on(root, { back: () => ctx.go('historique-archives', {}), 'gen-bilan': async () => { const g = await N.documents.generate(r.id, 'bilan', ctx.user); if (N.ui.report(g, 'Rapport généré (version ' + (g.document ? g.document.version : '') + ').')) ctx.refresh(); }, 'att-csv': () => N.export.csv(`presences-${r.id}`, [['CNE', 'Nom', 'Filière', 'Niveau', 'Présent']].concat(N.participation.list(r.id).map((a) => [a.cne, a.name, a.filiere, a.niveau, a.present ? 'Oui' : 'Non']))) });
    (b.photos || []).forEach(async (p) => { const url = await N.files.url(p.id); if (url) root.querySelector('[data-photos]').insertAdjacentHTML('beforeend', `<img src="${e(url)}" alt="${e(p.name)}" class="w-full h-32 object-cover border-2 border-light-outline rounded">`); });
  });

  /* ---------- galerie-photos ---------- */
  N.views.register('galerie-photos', (main, ctx) => {
    const acts = N.requests.list({ status: 'archived', sort: 'date-desc' }).filter((r) => r.bilan && r.bilan.photos && r.bilan.photos.length);
    const sel = ctx.params.id && acts.find((r) => r.id === ctx.params.id);
    const shown = sel ? [sel] : acts;
    const total = shown.reduce((s, r) => s + r.bilan.photos.length, 0);
    const root = K.mount(main, K.page('Galerie photos', 'Photos déposées par les clubs avec leurs bilans', total ? K.btn('Télécharger l\'album', 'data-act="album"', 'p', 'download') : '',
      `<div class="flex flex-wrap gap-2">${K.tabs([['', 'Toutes']].concat(acts.map((r) => [r.id, r.title])), sel ? sel.id : '', 'data-alb')}</div>`
      + (total ? shown.map((r) => `<section class="${cls.card}"><h2 class="font-headline text-headline-sm mb-2">${e(r.title)} <span class="text-light-on-surface-variant font-body text-body-md">· ${e(K.clubName(r.clubId))} · ${e(N.dates.short(r.date))}</span></h2><div class="grid grid-cols-2 sm:grid-cols-4 gap-3" data-album="${e(r.id)}"></div></section>`).join('') : N.ui.emptyState('Aucune photo pour le moment. Les photos apparaissent quand un club dépose un bilan.', 'photo_library'))));
    root.querySelectorAll('[data-alb]').forEach((b) => b.addEventListener('click', () => ctx.go('galerie-photos', b.dataset.alb ? { id: b.dataset.alb } : {})));
    const urls = [];
    shown.forEach((r) => r.bilan.photos.forEach(async (p) => { const url = await N.files.url(p.id); if (!url) return; urls.push({ url, name: p.name }); const a = document.createElement('button'); a.type = 'button'; a.setAttribute('aria-label', 'Agrandir ' + p.name); a.innerHTML = `<img src="${e(url)}" alt="${e(p.name)}" class="w-full h-32 object-cover border-2 border-light-outline rounded">`; a.addEventListener('click', () => { const ov = document.createElement('div'); ov.setAttribute('data-n7sl-dialog', ''); ov.className = 'fixed inset-0 z-50 bg-light-on-surface/80 flex items-center justify-center p-4'; ov.innerHTML = `<img src="${e(url)}" alt="${e(p.name)}" class="max-h-[90vh] max-w-full border-2 border-light-outline rounded"><button type="button" aria-label="Fermer" class="${cls.sm} absolute top-4 right-4">✕</button>`; const close = () => ov.remove(); ov.addEventListener('click', close); document.addEventListener('keydown', function k(ev) { if (ev.key === 'Escape') { close(); document.removeEventListener('keydown', k); } }); document.body.appendChild(ov); }); const box = root.querySelector(`[data-album="${r.id}"]`); if (box) box.appendChild(a); }));
    K.on(root, { album: async () => { for (const p of urls) { const a = document.createElement('a'); a.href = p.url; a.download = p.name; document.body.appendChild(a); a.click(); a.remove(); await new Promise((res) => setTimeout(res, 150)); } N.toast(`${urls.length} photo(s) téléchargée(s).`, 'success'); } });
  });

  /* ---------- presences-statistiques ---------- */
  N.views.register('presences-statistiques', (main) => {
    const arch = N.requests.list({ status: 'archived', sort: 'date-desc' }).filter((r) => r.bilan);
    const cnt = (r) => (r.bilan.attendance ? r.bilan.attendance.count : r.bilan.participants);
    const per = N.clubs.list().map((c) => { const x = arch.filter((r) => r.clubId === c.id); return [c.short || c.name, x.reduce((s, r) => s + cnt(r), 0), x.length]; }).filter((x) => x[2]).sort((a, b) => b[1] - a[1]);
    const total = arch.reduce((s, r) => s + cnt(r), 0);
    const at = N.stats.attendance();
    const prof = Object.assign({}, at.byNiveau);
    if (!Object.keys(prof).length) arch.forEach((r) => { const p = r.bilan.attendance && r.bilan.attendance.profiles; if (p) Object.keys(p).forEach((k) => { prof[k] = (prof[k] || 0) + p[k]; }); });
    const head = ['Date', 'Activité', 'Club', 'Présences'];
    const rows = arch.map((r) => [N.dates.short(r.date), r.title, K.clubName(r.clubId), cnt(r)]);
    const root = K.mount(main, K.page('Présences & statistiques', 'Fréquentation des activités archivées', `<div class="flex flex-wrap gap-2">${K.btn('CSV', 'data-act="csv"', 's', 'download')}${K.btn('PDF', 'data-act="pdf"', 's', 'picture_as_pdf')}</div>`,
      K.kpis([['Présences cumulées', String(total)], ['Activités avec bilan', String(arch.length)], ['Moyenne par activité', arch.length ? String(Math.round(total / arch.length)) : '0']])
      + `<section class="grid grid-cols-1 lg:grid-cols-2 gap-6"><div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-3">Présences par club</h2>${per.length ? bars(per.map((x) => [x[0], x[1]])) : N.ui.emptyState('Pas encore de données.')}</div><div class="${cls.card}"><h2 class="font-headline text-headline-sm mb-3">Présences par niveau</h2>${Object.keys(prof).length ? bars(Object.entries(prof)) : N.ui.emptyState('Pas de ventilation par niveau.')}</div></section>`
      + (Object.keys(at.byFiliere).length ? `<section class="${cls.card}"><h2 class="font-headline text-headline-sm mb-3">Présences par filière</h2>${bars(Object.entries(at.byFiliere))}</section>` : '')
      + K.table(head, rows.map((r) => r.map((c) => e(c))), 'Aucune activité archivée.')));
    K.on(root, { csv: () => arch.length ? N.export.csv('presences', [head].concat(rows)) : N.toast('Rien à exporter.', 'error'), pdf: () => arch.length ? N.export.pdf({ title: 'Présences & statistiques', subtitle: `${total} présences · ${arch.length} activités`, filename: 'presences', columns: head, rows }) : N.toast('Rien à exporter.', 'error') });
  });
})();
