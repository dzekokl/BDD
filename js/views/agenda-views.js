/* Agenda global (liste ou calendrier) + fiche d'activité personnalisée selon la personne connectée. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const api = (q) => fetch('./api/public/calendrier_public.php' + q, { credentials: 'same-origin' }).then((r) => r.json()).then((d) => d.activites || []);
  const toggle = (items, cur, attr) => `<div role="tablist" class="inline-flex gap-2">${items.map((t) => `<button type="button" role="tab" aria-selected="${t[0] === cur}" ${attr}="${t[0]}" class="inline-flex items-center gap-1.5 px-3.5 py-2 border-2 border-light-outline rounded font-label text-label-md ${t[0] === cur ? 'bg-light-secondary-container shadow-brutal-sm' : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">${t[2]}</span>${e(t[1])}</button>`).join('')}</div>`;

  /* ---------------- agenda-global ---------------- */
  N.views.register('agenda-global', (main, ctx) => {
    const st = { mode: ctx.params.mode === 'passe' ? 'passe' : 'avenir', view: ctx.params.v === 'cal' ? 'cal' : 'liste', club: '', ym: /^\d{4}-\d{2}$/.test(ctx.params.m || '') ? ctx.params.m : N.dates.todayISO().slice(0, 7) };
    let data = { avenir: null, passe: null };
    const root = K.mount(main, K.page('Agenda global', 'Toutes les activités acceptées de l\'ENSET', `<a href="./public.html#calendrier-public" target="_blank" rel="noopener" class="${cls.sm}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">public</span><span>Version publique</span></a>`,
      `<div class="flex flex-wrap items-center justify-between gap-3"><div data-vt></div><div class="flex flex-wrap items-center gap-3"><div data-mt></div><div class="w-64 max-w-full" data-club-slot></div></div></div>
       <div id="ag-body" aria-live="polite"><p class="font-body text-body-md text-light-on-surface-variant">Chargement…</p></div>`));
    const body = root.querySelector('#ag-body');
    const href = (a) => `#activite-detail?ref=${encodeURIComponent(a.reference)}`;
    const all = () => (data.avenir || []).concat(data.passe || []);
    const clubList = () => Array.from(new Set(all().flatMap((a) => a.clubs || []))).sort();
    const keep = (a) => !st.club || (a.clubs || []).includes(st.club);
    const head = () => {
      root.querySelector('[data-vt]').innerHTML = toggle([['liste', 'Liste', 'view_list'], ['cal', 'Calendrier', 'calendar_month']], st.view, 'data-vt-b');
      root.querySelector('[data-mt]').innerHTML = st.view === 'liste' ? toggle([['avenir', 'À venir', 'upcoming'], ['passe', 'Réalisées', 'task_alt']], st.mode, 'data-mt-b') : '';
      const slot = root.querySelector('[data-club-slot]');
      if (!slot.firstChild || slot.dataset.n !== String(clubList().length)) { slot.dataset.n = String(clubList().length); slot.innerHTML = K.combo({ name: 'agClub', value: st.club, placeholder: 'Tous les clubs', searchPlaceholder: 'Rechercher un club…', options: [{ value: '', label: 'Tous les clubs' }].concat(clubList().map((n) => ({ value: n, label: n }))) }); }
    };
    const list = () => {
      const l = (data[st.mode] || []).filter(keep);
      if (!l.length) return N.ui.emptyState(st.mode === 'passe' ? 'Aucune activité réalisée.' : 'Aucune activité à venir.', 'event_busy');
      const groups = {}; l.forEach((a) => { const k = a.date_debut.slice(0, 7); (groups[k] = groups[k] || []).push(a); });
      const sections = Object.keys(groups).sort((a, b) => st.mode === 'passe' ? b.localeCompare(a) : a.localeCompare(b)).map((k) => {
        const [y, m] = k.split('-');
        return `<section class="flex flex-col gap-2"><h2 class="font-headline text-headline-sm capitalize">${MOIS[Number(m) - 1]} ${y}</h2><ul class="flex flex-col gap-2">${groups[k].map((a) =>
          `<li><a href="${href(a)}" class="${cls.card} !p-4 flex flex-wrap items-center justify-between gap-3 hover:bg-light-surface-container-low"><span class="min-w-0"><strong class="font-label text-label-lg block">${e(a.titre)}</strong><span class="font-body text-body-md text-light-on-surface-variant">${e((a.clubs || []).join(' · ') || 'ADE')} · ${e(a.lieu || 'Lieu à préciser')}</span></span><span class="font-mono text-label-md tabular-nums whitespace-nowrap">${e(N.dates.short(a.date_debut))} · ${e(a.heure_debut)}–${e(a.heure_fin)}${a.nb_prix ? ' · 🏆 ' + a.nb_prix : ''}</span></a></li>`).join('')}</ul></section>`;
      });
      return K.list(sections, '', { page: 3, cls: 'flex flex-col gap-6' });
    };
    const cal = () => {
      const today = N.dates.todayISO();
      const evs = all().filter(keep).map((a) => ({ id: a.reference, date: a.date_debut, end: a.date_fin || a.date_debut, start: a.heure_debut, title: a.titre, prize: a.nb_prix, tone: (a.date_fin || a.date_debut) < today ? 'past' : 'soon', href: href(a), tip: `${a.titre} · ${(a.clubs || []).join(' · ')}${a.lieu ? ' · ' + a.lieu : ''}` }));
      const g = N7Cal.grid({ ym: st.ym, today, events: evs });
      return `<section class="flex flex-col gap-4"><div class="flex flex-wrap items-center justify-between gap-3"><div class="flex items-center gap-2">${K.btn('Mois précédent', 'data-act="prev"', 'ic', 'chevron_left')}<span class="font-headline text-headline-sm capitalize min-w-[11ch] text-center">${e(N7Cal.label(st.ym))}</span>${K.btn('Mois suivant', 'data-act="next"', 'ic', 'chevron_right')}${K.btn('Aujourd\'hui', 'data-act="today"', 'sm')}</div><p class="flex flex-wrap items-center gap-2 font-label text-label-sm"><span class="px-2.5 py-1 border-2 border-light-outline rounded bg-light-secondary-container">À venir</span><span class="px-2.5 py-1 border-2 border-light-outline rounded bg-light-surface-container-high text-light-on-surface-variant">Réalisé</span><span>🏆 prix décernés</span></p></div>${g.html}${g.shown ? '' : '<p class="font-body text-body-md text-light-on-surface-variant">Aucune activité ce mois-ci.</p>'}</section>`;
    };
    const paint = () => { head(); body.innerHTML = st.view === 'cal' ? cal() : list(); };
    const need = () => {
      const want = st.view === 'cal' ? ['avenir', 'passe'] : [st.mode];
      const miss = want.filter((k) => data[k] == null);
      if (!miss.length) { paint(); return; }
      Promise.all(miss.map((k) => api(k === 'passe' ? '?passe=1' : '').then((l) => { data[k] = l; }))).then(paint).catch(() => { body.innerHTML = N.ui.emptyState('Agenda momentanément indisponible.', 'cloud_off'); });
    };
    root.addEventListener('click', (ev) => {
      const v = ev.target.closest('[data-vt-b]'), m = ev.target.closest('[data-mt-b]');
      if (v) { st.view = v.dataset.vtB; need(); }
      if (m) { st.mode = m.dataset.mtB; need(); }
    });
    root.addEventListener('change', (ev) => { const b = ev.target.closest && ev.target.closest('.n7-combo'); if (b && b.getAttribute('data-name') === 'agClub') { st.club = K.comboVal(b)[0] || ''; paint(); } });
    K.on(root, { prev: () => { st.ym = N7Cal.shift(st.ym, -1); paint(); }, next: () => { st.ym = N7Cal.shift(st.ym, 1); paint(); }, today: () => { st.ym = N.dates.todayISO().slice(0, 7); paint(); } });
    need();
  });

  /* ---------------- activite-detail : fiche personnalisée ---------------- */
  const section = (title, html) => `<section class="${cls.card} flex flex-col gap-3"><h2 class="font-headline text-headline-sm">${e(title)}</h2>${html}</section>`;
  const para = (t) => `<p class="font-body text-body-md text-light-on-surface-variant max-w-prose whitespace-pre-line">${e(t)}</p>`;
  const boxes = (l) => `<div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">${l.filter(Boolean).map((x) => K.box(x[0], x[1])).join('')}</div>`;
  const prizeTable = (l) => K.table(['Rang', 'Prix', 'Lauréat'], l.map((p) => [p.rank ? String(p.rank) : '—', `<strong>${e(p.title)}</strong>${p.description ? `<br><span class="text-light-on-surface-variant">${e(p.description)}</span>` : ''}`, e(p.winner || '—')]), '', { page: 0 });

  N.views.register('activite-detail', (main, ctx) => {
    const u = ctx.user, ref = ctx.params.ref || ctx.params.id || '';
    const r = N.requests.get(ref);
    const back = { club: 'agenda-global', parrain: 'agenda-global', ade: 'evenements-ade', ve: 'boite-activites', vd: 'validation-finale', sg: 'validation-finale' }[u.role] || 'agenda-global';
    if (r) return detailPrivate(main, ctx, u, r, back);
    const root = K.mount(main, K.page('Activité', ref, K.btn('Retour', 'data-act="back"', 's', 'arrow_back'), '<div data-pub>' + N.ui.emptyState('Chargement…', 'hourglass_top') + '</div>'));
    K.on(root, { back: () => ctx.go(back, {}) });
    fetch('./api/public/evenement_public.php?ref=' + encodeURIComponent(ref), { credentials: 'same-origin' }).then((x) => x.json()).then((d) => {
      const a = d.evenement; if (!a) throw new Error('nf');
      const orgs = (a.clubs || []).map((c) => c.nom).join(' · ') || 'ADE';
      const mine = u.role === 'club' && (a.clubs || []).some((c) => c.sigle && N.clubs.get(u.clubId) && c.sigle === N.clubs.get(u.clubId).short);
      main.querySelector('[data-pub]').innerHTML = `<div class="flex flex-col gap-5">
        <div class="p-4 border-2 border-light-outline rounded bg-light-tertiary-container text-light-on-tertiary-container flex flex-wrap items-center justify-between gap-3"><span class="font-label text-label-md"><span class="material-symbols-outlined text-[18px] align-middle mr-1" aria-hidden="true">info</span>${mine ? 'Votre club participe à cette activité.' : `Activité organisée par ${e(orgs)} — vous consultez sa fiche publique.`}</span><a href="./evenement.html?ref=${encodeURIComponent(ref)}" target="_blank" rel="noopener" class="${cls.sm}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">open_in_new</span><span>Page publique</span></a></div>
        <div><h1 class="font-display text-display-lg-mobile md:text-display-lg">${e(a.titre)}</h1><p class="font-body text-body-lg text-light-on-surface-variant mt-1">${e(orgs)} · ${e(a.type || '')}</p></div>
        ${boxes([['Date', a.date_fin && a.date_fin !== a.date_debut ? `${N.dates.short(a.date_debut)} → ${N.dates.short(a.date_fin)}` : N.dates.short(a.date_debut)], ['Horaire', `${a.heure_debut}–${a.heure_fin}`], ['Lieu', a.lieu || 'À préciser'], a.public_cible ? ['Public cible', a.public_cible] : null])}
        ${a.description ? section('Présentation', para(a.description)) : ''}${a.objectifs ? section('Objectifs', para(a.objectifs)) : ''}${a.intervenants ? section('Intervenants', para(a.intervenants)) : ''}
        ${a.bilan ? section('Bilan', `${para(a.bilan.resume)}${a.bilan.points_forts ? para('Points forts : ' + a.bilan.points_forts) : ''}${boxes([['Participants réels', String(a.bilan.participants)]])}`) : ''}
        ${(a.prix || []).length ? section('Prix décernés', prizeTable(a.prix.map((p) => ({ rank: p.rang, title: p.intitule, winner: p.laureat, description: p.description })))) : ''}</div>`;
    }).catch(() => { main.querySelector('[data-pub]').innerHTML = N.ui.emptyState('Cette activité n\'est pas (ou plus) consultable.', 'search_off'); });
  });

  function detailPrivate(main, ctx, u, r, back) {
    const cids = Array.isArray(r.clubIds) && r.clubIds.length ? r.clubIds : [r.clubId];
    const st = r.status, past = (r.endDate || r.date) <= N.dates.todayISO();
    const myClubs = u.role === 'club' ? [u.clubId] : (u.role === 'parrain' ? N.clubs.forParrain(u.id).map((c) => c.id) : []);
    const mine = cids.some((c) => myClubs.includes(c));
    const init = r.clubId === u.clubId;
    const privileged = ['ade', 've', 'vd', 'sg'].includes(u.role) || mine;
    let msg = '', acts = '';
    if (u.role === 'club') {
      if (mine) {
        msg = init ? 'Votre club est l\'initiateur de cette activité.' : 'Votre club co-organise cette activité (initiateur : ' + K.clubName(r.clubId) + ').';
        if (init && ['draft', 'revision'].includes(st)) acts = K.btn(st === 'revision' ? 'Corriger la demande' : 'Modifier le brouillon', `data-go="nouvelle-demande" data-id="${e(r.id)}"`, 'p', 'edit');
        else if (st === 'validated') acts = K.btn(past ? 'Présences & prix' : 'Préparer les présences', `data-go="bilans-presences" data-id="${e(r.id)}"`, 'p', 'fact_check') + (past ? K.btn('Déposer le bilan', `data-go="depot-bilan-photos" data-id="${e(r.id)}"`, 's', 'upload_file') : '');
        else if (st === 'archived') acts = K.btn('Documents, prix & présences', `data-go="bilans-presences" data-id="${e(r.id)}"`, 'p', 'folder_open');
      } else msg = 'Activité organisée par ' + cids.map((c) => K.clubName(c)).join(' · ') + '.';
    } else if (u.role === 'parrain') {
      if (mine) { const mineIds = cids.filter((c) => myClubs.includes(c)); const ok = mineIds.every((c) => (r.parrainApprovals || {})[c]); msg = ok ? 'Vous avez donné votre avis favorable sur cette activité.' : (st === 'pending_parrain' ? 'Cette activité de votre club attend votre avis.' : 'Activité de votre club.'); if (st === 'pending_parrain' && !ok) acts = K.btn('Traiter la demande', 'data-go="demandes-a-viser"', 'p', 'rate_review'); } else msg = 'Activité d\'un club que vous ne parrainez pas.';
    } else if (u.role === 'ade') { msg = r.organizer === 'ADE' ? 'Événement organisé par l\'ADE.' : 'Dossier de club suivi par l\'ADE.'; if (st === 'pending_ade') acts = K.btn('Vérifier la demande', 'data-go="demandes-a-viser"', 'p', 'fact_check'); }
    else if (u.role === 've') { msg = 'Dossier du circuit — Responsable de la Vie Estudiantine.'; if (st === 'pending_ve') acts = K.btn('Décider sur le dossier', 'data-go="boite-activites"', 'p', 'inbox'); if (st === 'archived') acts = K.btn('Rouvrir le bilan', 'data-act="reopen"', 's', 'lock_open'); }
    else { msg = 'Dossier du circuit — Vice-Direction.'; if (['pending_direction', 'pending_logistics'].includes(st)) acts = K.btn(st === 'pending_logistics' ? 'Ouvrir le visa logistique' : 'Ouvrir la validation', 'data-go="validation-finale"', 'p', 'task_alt'); }
    /* bandeau d'état : où en est le dossier, qui doit agir, dernière décision */
    const statusBanner = () => {
      const WHO = { pending_parrain: 'la marraine / le parrain (avis)', pending_ade: 'le Bureau ADE (vérification, subvention, matériel)', pending_direction: 'la Vice-Direction (matériel et salles)', pending_ve: 'la Responsable de la Vie Estudiantine (décision finale)', pending_logistics: 'le Secrétariat général (visa logistique)' };
      const TONE = { warning: ['bg-light-tertiary-container text-light-on-tertiary-container', 'hourglass_top'], success: ['bg-light-secondary-container text-light-on-secondary-container', 'check_circle'], error: ['bg-light-error-container text-light-on-error-container', 'cancel'], neutral: ['bg-light-surface-container text-light-on-surface', 'edit_note'] };
      const meta = N.requests.statusMeta(st) || { label: st, tone: 'neutral' };
      const [tone, icon] = TONE[meta.tone] || TONE.neutral;
      const users = N.users.list(), nm = (id) => (users.find((x) => x.id === id) || {}).name || '';
      const last = (r.log || []).filter((l) => ['approved', 'signed', 'refused'].includes(l.action)).slice(-1)[0];
      const lastTxt = last ? `Dernière décision : ${last.action === 'refused' ? 'refus' : 'accord'}${nm(last.by) ? ' de ' + nm(last.by) : ''}, le ${N.dates.ts(last.at)}.` : '';
      let main;
      if (WHO[st]) main = `En attente de ${WHO[st]}.`;
      else if (st === 'validated') main = 'Activité acceptée : le circuit est terminé.';
      else if (st === 'archived') main = 'Activité terminée, bilan déposé.';
      else if (st === 'refused') main = 'Dossier refusé.' + (r.note ? ` Motif : ${r.note}` : '');
      else if (st === 'revision') main = 'Le club doit corriger le dossier.';
      else main = 'Brouillon : pas encore soumis au circuit.';
      return `<div role="status" data-status-banner class="p-4 border-2 border-light-outline rounded flex items-start gap-3 ${tone}"><span class="material-symbols-outlined text-[24px] shrink-0" aria-hidden="true">${icon}</span><div class="min-w-0"><p class="font-label text-label-md uppercase">${e(meta.label)}</p><p class="font-body text-body-md">${e(main)}</p>${lastTxt ? `<p class="font-body text-label-sm opacity-80 mt-0.5">${e(lastTxt)}</p>` : ''}</div></div>`;
    };
    const res = (r.resources || []);
    const resHtml = res.length ? K.table(['Ressource', 'Type', 'Demandé', 'Approuvé ADE'], res.map((x) => [`<strong>${e(x.name)}</strong>`, e(x.kind === 'LOGISTIQUE' ? 'Logistique' : 'Matériel'), `× ${x.qty}`, x.approved == null ? '—' : x.approved ? `<span class="font-label text-label-md text-light-secondary">✓ × ${x.qtyApproved || x.qty}</span>` : '<span class="font-label text-label-md text-light-on-error-container">Non retenu</span>']), '', { page: 0 }) : '';
    const prizes = N.prizes.list({ requestId: r.id });
    const collabIds = (r.clubIds || []).concat(r.refusedIds || []);
    const collabHtml = collabIds.length > 1 ? section('Collaboration entre clubs', K.table(['Club', 'Rôle', 'Réponse', 'Avis du parrain'], collabIds.map((id) => { const c = (r.collab || {})[id] || {}; const rep = c.reponse || 'ACCEPTEE'; return [`<strong>${e(K.clubName(id))}</strong>`, id === r.clubId ? 'Initiateur' : 'Club invité', rep === 'EN_ATTENTE' ? '<span class="font-label text-label-md">En attente de réponse</span>' : rep === 'REFUSEE' ? `<span class="font-label text-label-md text-light-on-error-container">Refusée${c.motif ? ' — ' + e(c.motif) : ''}</span>` : '<span class="font-label text-label-md text-light-secondary">✓ Acceptée</span>', rep === 'REFUSEE' ? '—' : ((r.parrainApprovals || {})[id] ? '<span class="font-label text-label-md text-light-secondary">✓ Favorable</span>' : 'En attente')]; }), '', { page: 0 })) : '';
    const root = K.mount(main, K.page(r.title, `#${r.id} · ${cids.map((c) => K.clubName(c)).join(' · ')} · ${r.type}`, `<div class="flex flex-wrap items-center gap-2">${K.btn('Retour', 'data-act="back"', 's', 'arrow_back')}${['validated', 'archived'].includes(st) && r.dbId ? `<a href="./evenement.html?ref=${encodeURIComponent(r.id)}" target="_blank" rel="noopener" class="${cls.sm}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">public</span><span>Page publique</span></a>` : ''}</div>`,
      statusBanner() + `<div class="p-4 border-2 border-light-outline rounded ${mine ? 'bg-light-secondary-container text-light-on-secondary-container' : 'bg-light-surface-container-low'} flex flex-wrap items-center justify-between gap-3"><span class="font-label text-label-md flex items-center gap-2"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">${mine ? 'verified_user' : 'info'}</span>${e(msg)}</span><span class="flex flex-wrap items-center gap-2">${N.ui.statusBadge(st)}${acts}</span></div>`
      + boxes([['Date & horaire', K.when(r)], ['Lieu', K.where(r)], ['Participants attendus', `${r.attendance} personnes`], r.audience ? ['Public cible', r.audience] : null])
      + collabHtml + (r.description ? section('Présentation', para(r.description)) : '') + (r.objectives ? section('Objectifs', para(r.objectives)) : '') + (r.speakers ? section('Intervenants', para(r.speakers)) : '')
      + (privileged ? section('Budget & ressources', boxes([['Budget estimé', N.money(r.budget)], r.ade && r.ade.subvention ? ['Subvention ADE', N.money(r.ade.subvention)] : null, r.logistics && r.logistics.needed ? ['Logistique', 'Demandée (visa SG)'] : ['Logistique', 'Non requise']]) + resHtml) : '')
      + (prizes.length ? section('Prix décernés', prizeTable(prizes)) : '')
      + (privileged ? K.docsBlock(r) : '')
      + section('Circuit de validation', K.timeline(r))));
    K.on(root, { back: () => ctx.go(back, {}),
      reopen: () => N.ui.ask({ title: 'Rouvrir ce bilan ?', text: 'Le bilan est verrouillé depuis la clôture. Rouvrez-le seulement pour une correction justifiée : le motif est tracé dans le journal et le club en est informé.', submit: 'Rouvrir le bilan', icon: 'lock_open', field: { label: 'Motif de la réouverture (10 caractères minimum)', required: true, minlength: 10, maxlength: 255 } }, async (v) => { const x = await N.workflow.reopenBilan(r.id, v.note); if (N.ui.report(x, 'Bilan rouvert : le club peut le corriger.')) ctx.refresh(); return x; }) });
    root.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => ctx.go(b.dataset.go, b.dataset.id ? { id: b.dataset.id } : {})));
  }
})();
