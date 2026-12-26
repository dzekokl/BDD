/* Parrain portal views (data-driven). */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;

  /* ---------------- demandes-a-viser ---------------- */
  N.views.register('demandes-a-viser', (main, ctx) => {
    const user = ctx.user;
    const sortDir = ctx.params.sort === 'asc' ? 'asc' : 'desc';
    const inbox = N.workflow.inbox(user).sort((a, b) => sortDir === 'desc' ? (b.createdAt || 0) - (a.createdAt || 0) : (a.createdAt || 0) - (b.createdAt || 0));
    const mine = N.clubs.forParrain(user.id);
    const ids = mine.map((c) => c.id);
    const all = N.requests.list({ clubIds: ids });
    const decided = all.filter((r) => r.log.some((l) => l.by === user.id && ['approved', 'revision', 'refused'].includes(l.action)));
    const favorable = decided.filter((r) => r.log.some((l) => l.by === user.id && l.action === 'approved')).length;
    const revs = decided.filter((r) => r.log.some((l) => l.by === user.id && l.action === 'revision')).length;
    const pickId = ctx.params.id && inbox.find((r) => r.id === ctx.params.id) ? ctx.params.id : (inbox[0] && inbox[0].id);
    const cur = inbox.find((r) => r.id === pickId);
    const byClub = mine.map((c) => `${inbox.filter((r) => r.clubId === c.id).length} ${c.short || c.name}`).join(' · ');

    const allCids = cur ? (Array.isArray(cur.clubIds) && cur.clubIds.length ? cur.clubIds : [cur.clubId]) : [];
    const pendingCount = cur ? allCids.filter((cid) => !(cur.parrainApprovals || {})[cid]).length : 0;
    const isLastParrain = pendingCount <= 1;

    const queue = inbox.length ? inbox.map((r) => `<div data-it>${K.item(r, r.id === pickId)}</div>`).join('') : N.ui.emptyState('Aucun dossier en attente de votre avis.', 'task_alt');
    const panel = cur ? `<article class="lg:col-span-7 ${cls.card} flex flex-col gap-5" data-panel="${e(cur.id)}">
        ${K.detail(cur, `<div class="p-3.5 bg-light-surface-container-low border-2 border-light-outline rounded"><span class="font-label text-label-sm uppercase text-light-on-surface-variant block">Chevauchements</span><span class="font-body text-body-md">${(N.requests.overlaps(cur.id) || []).length ? (N.requests.overlaps(cur.id)).map((o) => e(o.title + ' (' + K.clubName(o.clubId) + ')')).join(', ') : 'Aucun autre dossier actif le même jour.'}</span></div>`)}
        <div class="pt-4 border-t-2 border-light-outline-variant flex flex-col gap-3">
          <label for="avis" class="font-label text-label-md">Observation (obligatoire pour une révision ou un refus)</label>
          <textarea id="avis" rows="2" maxlength="600" class="${cls.input}" placeholder="Ajouter une remarque pédagogique ou logistique..."></textarea>
          <div class="flex flex-wrap items-center justify-end gap-3">
            ${K.btn('Demander une révision', 'data-act="revise"', 'd', 'edit_note')}
            ${K.btn('Refuser', 'data-act="refuse"', 'd', 'block')}
            ${K.btn(isLastParrain ? 'Viser et transmettre à l\'ADE' : 'Valider pour mon club', 'data-act="approve"', 'p', 'check_circle')}
          </div></div></article>`
      : `<div class="lg:col-span-7">${N.ui.emptyState('Sélectionnez un dossier pour voir son détail.')}</div>`;

    const root = K.mount(main, K.page('Demandes à viser', 'Étape 1 du circuit · Avis pédagogique et d\'encadrement avant transmission à l\'ADE', K.pill(`${mine.length} club${mine.length > 1 ? 's' : ''} encadré${mine.length > 1 ? 's' : ''}`),
      K.kpis([['En attente d\'avis', `${inbox.length} dossier${inbox.length > 1 ? 's' : ''}`, byClub || 'Aucun club'], ['Avis émis', `${decided.length} avis`, `${favorable} favorable${favorable > 1 ? 's' : ''} · ${revs} révision${revs > 1 ? 's' : ''}`], ['Dossiers des clubs', String(all.length), 'tous statuts confondus']])
      + `<section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"><div class="lg:col-span-5 flex flex-col gap-3"><div class="flex items-center justify-between"><h2 class="font-headline text-headline-sm">Dossiers reçus</h2><span class="font-label text-label-sm tabular-nums">${inbox.length} en attente</span></div><div class="flex gap-2"><button type="button" data-sort class="px-3 py-2 border-2 border-light-outline rounded bg-light-surface-container-lowest font-label text-label-sm shrink-0">${sortDir === 'desc' ? 'Tri : Plus récents' : 'Tri : Plus anciens'}</button><input type="search" data-q aria-label="Rechercher une activité" placeholder="Rechercher une activité…" class="${cls.input}"></div><div data-queue class="flex flex-col gap-3">${queue}</div></div>${panel}</section>`));

    K.on(root, {});
    const qIn = root.querySelector('[data-q]');
    if (qIn) qIn.addEventListener('input', () => { const q = qIn.value.trim().toLowerCase(); root.querySelectorAll('[data-it]').forEach((el) => { el.style.display = !q || el.textContent.toLowerCase().includes(q) ? '' : 'none'; }); });
    const sortBtn = root.querySelector('[data-sort]');
    if (sortBtn) sortBtn.addEventListener('click', () => ctx.go('demandes-a-viser', { id: ctx.params.id, sort: sortDir === 'desc' ? 'asc' : 'desc' }));
    root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => ctx.go('demandes-a-viser', { id: b.getAttribute('data-pick') })));
    if (!cur) return;
    const note = () => root.querySelector('#avis').value;
    const decide = (decision, msg) => {
      const r = N.workflow.decide(cur.id, user, { decision, note: note() });
      if (!N.ui.report(r, msg)) { const t = root.querySelector('#avis'); t.setAttribute('aria-invalid', 'true'); t.focus(); return; }
      N.ui.updateBadges(); ctx.go('demandes-a-viser', {});
    };
    K.on(root, {
      approve: () => N.ui.ask({
        title: isLastParrain ? 'Confirmer la transmission ?' : 'Valider pour votre club ?',
        text: isLastParrain
          ? `« ${cur.title} » sera transmis au Bureau ADE.`
          : `Votre accord sera enregistré pour votre club. L'activité attendra l'accord des autres parrains avant toute transmission à l'ADE.`,
        submit: isLastParrain ? 'Confirmer et transmettre' : 'Valider',
        icon: 'check_circle',
      }, () => {
        decide('approve', isLastParrain ? 'Dossier visé et transmis à l\'ADE.' : 'Accord enregistré pour votre club (en attente des autres parrains).');
      }),
      revise: () => N.ui.ask({ title: 'Confirmer la demande de révision ?', text: `« ${cur.title} » sera renvoyé au club pour correction.`, submit: 'Confirmer', danger: true, icon: 'edit_note' }, () => { decide('revise', 'Révision demandée au club.'); }),
      refuse: () => N.ui.ask({ title: 'Refuser ce dossier ?', text: 'Le refus est définitif. Le motif saisi dans l\'observation sera transmis au club.', submit: 'Refuser', danger: true, icon: 'block' }, () => { decide('refuse', 'Dossier refusé.'); }),
    });
  });

  /* ---------------- mes-clubs ---------------- */
  N.views.register('mes-clubs', (main, ctx) => {
    const mine = N.clubs.forParrain(ctx.user.id).slice(0, 1);
    const card = (c) => {
      const rs = N.requests.list({ clubId: c.id });
      const act = rs.filter((r) => N.ACTIVE_STATUSES.includes(r.status));
      return `<article class="${cls.card} flex flex-col gap-4"><div class="flex items-start justify-between gap-3"><div><h2 class="font-headline text-headline-sm">${e(c.name)}</h2><p class="font-body text-body-md text-light-on-surface-variant">${e(c.category)}${c.email ? ' · ' + e(c.email) : ''}</p></div>${K.pill((c.bureau || []).length + ' au bureau')}</div>
        <div class="grid grid-cols-3 gap-3">${K.box('Dossiers', String(rs.length))}${K.box('Actifs', String(act.length))}${K.box('Membres', String(c.memberCount || (c.bureau || []).length))}</div>
        <div><h3 class="font-label text-label-md uppercase mb-1">Bureau</h3><ul class="font-body text-body-md flex flex-col gap-0.5">${(c.bureau || []).map((b) => `<li><strong>${e(b.poste)}</strong> — ${e(b.name)}</li>`).join('') || '<li>Aucun membre</li>'}</ul></div>
        <div><h3 class="font-label text-label-md uppercase mb-1">Derniers dossiers</h3><ul class="font-body text-body-md flex flex-col gap-1">${rs.slice(0, 4).map((r) => `<li class="flex items-center justify-between gap-2"><span>${e(r.title)}</span>${N.ui.statusBadge(r.status, true)}</li>`).join('') || '<li>Aucun dossier.</li>'}</ul></div></article>`;
    };
    K.mount(main, K.page('Mon club', 'Club que vous encadrez (1 seul club par parrain)', K.pill(`${mine.length} club`), mine.length ? `<section class="grid grid-cols-1 gap-6">${mine.map(card).join('')}</section>` : N.ui.emptyState('Aucun club ne vous est rattaché.', 'groups')));
  });

  /* ---------------- historique-avis ---------------- */
  N.views.register('historique-avis', (main, ctx) => {
    const user = ctx.user;
    const ids = N.clubs.forParrain(user.id).map((c) => c.id);
    const lab = { approved: 'Favorable', revision: 'Révision', refused: 'Refus' };
    const rows = [];
    N.requests.list({ clubIds: ids }).forEach((r) => r.log.forEach((l) => { if (l.by === user.id && lab[l.action]) rows.push({ r, l }); }));
    rows.sort((a, b) => b.l.at - a.l.at);
    const st = { f: 'all', q: '' };
    const root = K.mount(main, K.page('Historique des avis', 'Vos décisions sur les dossiers de vos clubs', K.btn('Exporter CSV', 'data-act="csv"', 's', 'download'), `
      <div class="flex flex-wrap items-center gap-3">${K.tabs([['all', 'Tous'], ['approved', 'Favorables'], ['revision', 'Révisions'], ['refused', 'Refus']], 'all')}<input type="search" data-q placeholder="Rechercher un dossier ou un club…" aria-label="Rechercher" class="${cls.input} max-w-xs"></div><div data-list></div>`));
    const view = () => rows.filter((x) => (st.f === 'all' || x.l.action === st.f) && (!st.q || (x.r.title + K.clubName(x.r.clubId)).toLowerCase().includes(st.q)));
    const draw = () => {
      const v = view();
      root.querySelector('[data-list]').innerHTML = K.table(['Date', 'Dossier', 'Club', 'Avis', 'Observation', 'Statut actuel'], v.map((x) => [e(N.dates.ts(x.l.at)), `<strong>${e(x.r.title)}</strong><br><span class="font-mono text-label-sm">#${e(x.r.id)}</span>`, e(K.clubName(x.r.clubId)), e(lab[x.l.action]), e(x.l.note || '—'), N.ui.statusBadge(x.r.status, true)]), 'Aucun avis ne correspond.');
    };
    draw();
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { st.f = b.getAttribute('data-tab'); root.querySelectorAll('[data-tab]').forEach((t) => { const on = t === b; t.setAttribute('aria-selected', on); t.className = t.className.replace(/bg-light-secondary-container shadow-brutal-sm|bg-light-surface-container-lowest hover:bg-light-surface-container-low/, on ? 'bg-light-secondary-container shadow-brutal-sm' : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'); }); draw(); }));
    root.querySelector('[data-q]').addEventListener('input', (ev) => { st.q = ev.target.value.trim().toLowerCase(); draw(); });
    K.on(root, { csv: () => { const v = view(); if (!v.length) { N.toast('Rien à exporter.', 'error'); return; } N.export.csv('historique-avis', [['Date', 'Dossier', 'Identifiant', 'Club', 'Avis', 'Observation', 'Statut actuel']].concat(v.map((x) => [N.dates.ts(x.l.at), x.r.title, x.r.id, K.clubName(x.r.clubId), lab[x.l.action], x.l.note || '', N.requests.statusMeta(x.r.status).label]))); } });
  });

  N.views.register('parametres', (main, ctx) => K.profile(main, ctx));
})();
