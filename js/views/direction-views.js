/* Direction portal views (VD + SG). */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const sigBadge = (r) => ['vd', 'sg'].map((k) => { const s = r.signatures && r.signatures[k]; return `<span class="px-2 py-0.5 border-2 border-light-outline rounded-sm font-label text-label-sm ${s ? 'bg-light-secondary-container' : 'bg-light-surface-container'}">${k === 'vd' ? 'VD (VEI)' : 'SG'} ${s ? '✓' : '…'}</span>`; }).join(' ');
  const ROLE_LABEL = { vd: 'Vice-Directeur (VEI)', sg: 'Secrétaire Général' };

  /* ---------- validation-finale (Administration) ---------- */
  N.views.register('validation-finale', (main, ctx) => {
    const u = ctx.user, canDecide = u.wf === 'ADMINISTRATION' || (!N.store.serverMode && u.role === 'vd');
    if (u.wf === 'SG' || (!N.store.serverMode && u.role === 'sg')) return ctx.go('logistique-achats', {});
    const list = N.requests.list({ status: 'pending_direction' });
    const pickId = ctx.params.id && list.find((r) => r.id === ctx.params.id) ? ctx.params.id : (list[0] || {}).id;
    const cur = list.find((r) => r.id === pickId);
    const queue = list.length ? list.map((r) => K.item(r, r.id === pickId, 'Puis Responsable VE')).join('') : N.ui.emptyState('Aucun dossier en attente de validation.', 'task_alt');
    const rooms = (r) => N.bookings.allForRequest(r.id).map((b) => `${e(K.roomName(b.roomId))} (${e(N.dates.short(b.date))} ${e(b.start)}–${e(b.end)})`).join(', ');
    const panel = cur ? `<article class="lg:col-span-7 ${cls.card} flex flex-col gap-5">${K.detail(cur, `${cur.ade && cur.ade.subvention ? `<p class="font-body text-body-md"><strong>Subvention ADE accordée :</strong> ${e(N.money(cur.ade.subvention))}</p>` : ''}${cur.ade && cur.ade.material ? `<p class="font-body text-body-md"><strong>Matériel ADE :</strong> ${e(cur.ade.material)}</p>` : ''}<p class="font-body text-body-md"><strong>Salle(s) :</strong> ${rooms(cur) || '<span class="text-light-on-error-container">Aucune salle réservée</span>'}</p><p class="font-body text-body-md"><strong>Suite du circuit :</strong> Responsable de la Vie Estudiantine (décision finale)${cur.logistics && cur.logistics.needed ? ', puis Secrétariat Général (logistique : ' + e(cur.logistics.detail) + ')' : ''}. Les salles sont confirmées dès votre acceptation.</p>`)}
      <div class="pt-4 border-t-2 border-light-outline-variant flex flex-col gap-3">
        ${canDecide && (cur.resources || []).length ? `<div class="flex flex-col gap-1.5"><span class="font-label text-label-md">Matériel et logistique demandés - décochez ce que vous n'accordez pas</span>${cur.resources.map((x) => `<label class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-2 border-light-outline rounded bg-light-surface-container-low cursor-pointer"><span class="flex items-center gap-3 min-w-0"><input type="checkbox" data-dneed="${e(x.id)}" ${x.approved === false ? '' : 'checked'} class="w-5 h-5 shrink-0"><span class="font-body text-body-md">${e(x.name)} <span class="text-light-on-surface-variant">× ${x.qtyApproved || x.qty} · ${x.kind === 'LOGISTIQUE' ? 'logistique' : 'matériel'}</span></span></span><span class="font-label text-label-sm text-light-on-surface-variant">ADE : ${x.approved == null ? '-' : (x.approved ? 'retenu' : 'non retenu')}</span></label>`).join('')}</div>` : ''}
        ${canDecide ? `<label class="font-label text-label-md" for="dnote">Motif (obligatoire pour un refus, 10 caractères minimum)</label><textarea id="dnote" rows="2" maxlength="600" class="${cls.input}"></textarea>
        <div class="flex flex-wrap items-center justify-end gap-3">${K.btn('Refuser', 'data-act="refuse"', 'd', 'block')}${K.btn('Accepter et transmettre à la Responsable VE', 'data-act="accept"', 'p', 'check_circle')}</div>` : '<p class="font-label text-label-md">Seule la Vice-Direction décide à cette étape.</p>'}</div></article>`
      : `<div class="lg:col-span-7">${N.ui.emptyState('Sélectionnez un dossier.')}</div>`;
    const root = K.mount(main, K.page('Validation Vice-Direction', 'Étape 4 du circuit · Matériel et salles, avant la décision de la Responsable VE', K.pill(u.wf === 'SG' ? 'Secrétariat Général' : 'Vice-Direction'),
      K.kpis([['À traiter', String(list.length), 'dossiers'], ['Acceptées', String(N.stats.global().validated), 'activités']])
      + `<section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"><div class="lg:col-span-5 flex flex-col gap-3"><h2 class="font-headline text-headline-sm">Dossiers reçus</h2>${queue}</div>${panel}</section>`));
    root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => ctx.go('validation-finale', { id: b.dataset.pick })));
    if (!cur || !canDecide) return;
    K.on(root, {
      accept: () => N.ui.ask({ title: 'Accepter ce dossier ?', text: `« ${cur.title} » sera transmis à la Responsable de la Vie Estudiantine ; le matériel coché est accordé et les salles sont confirmées.`, submit: 'Accepter', icon: 'check_circle' }, async () => {
        const needs = Array.from(root.querySelectorAll('[data-dneed]')).map((c) => ({ id: c.getAttribute('data-dneed'), approved: c.checked, qty: 1 }));
        const r = await N.workflow.decide(cur.id, u, { decision: 'approve', note: root.querySelector('#dnote').value, needs }); if (!r.ok) return r;
        N.toast('Dossier transmis à la Responsable de la Vie Estudiantine.', 'success'); N.ui.updateBadges(); ctx.go('validation-finale', {});
      }),
      refuse: () => N.ui.ask({ title: 'Refuser ce dossier ?', text: 'Le motif saisi sera transmis au club. Refus définitif.', submit: 'Refuser', danger: true }, async () => {
        const r = await N.workflow.decide(cur.id, u, { decision: 'refuse', note: root.querySelector('#dnote').value }); if (!r.ok) return r;
        N.toast('Dossier refusé.', 'success'); N.ui.updateBadges(); ctx.go('validation-finale', {});
      }),
    });
  });

  /* ---------- salles-reservations ---------- */
  N.views.register('salles-reservations', (main, ctx) => {
    const u = ctx.user, srv = N.store.serverMode, isAdm = u.wf === 'ADMINISTRATION';
    const day = /^\d{4}-\d{2}-\d{2}$/.test(ctx.params.d || '') ? ctx.params.d : N.dates.todayISO();
    const bks = N.bookings.list({ date: day });
    const rowsFor = (room) => { const b = bks.filter((x) => x.roomId === room.id).sort((a, c) => a.start.localeCompare(c.start)); return [`<strong>${e(room.name)}</strong><br><span class="text-label-sm">${room.capacity} places</span>`, b.length ? b.map((x) => { const r = x.requestId ? N.requests.get(x.requestId) : null; return `<div class="mb-1 px-2 py-1 border-2 border-light-outline rounded ${x.status === 'blocked' ? 'bg-light-error-container' : x.status === 'confirmed' ? 'bg-light-secondary-container' : 'bg-light-tertiary-container'}"><span class="font-label text-label-md">${e(x.start)}–${e(x.end)}</span> ${e(r ? r.title + ' · ' + K.clubName(r.clubId) : (x.reason || 'Bloqué'))} <span class="text-label-sm">(${x.status === 'blocked' ? 'bloqué' : x.status === 'confirmed' ? 'confirmé' : 'pré-réservé'})</span></div>`; }).join('') : '<span class="text-light-on-surface-variant">Libre toute la journée</span>']; };
    const pend = srv ? N.bookings.list({ status: 'preBooked' }).sort((a, c) => (a.date + a.start).localeCompare(c.date + c.start)) : [];
    const pendHtml = srv ? `<section><h2 class="font-headline text-headline-sm mb-2">Demandes de salle en attente (${pend.length})</h2><p class="font-body text-label-sm mb-2">Les salles sont confirmées automatiquement à l’acceptation définitive ; ici la Vice-Direction peut confirmer d’avance, affecter une autre salle, la suggérer ou refuser.</p>${K.table(['Activité', 'Salle', 'Date', 'Horaire', ''], pend.map((b, i) => { const r = N.requests.get(b.requestId); return [`<strong>${e(r ? r.title : b.requestId)}</strong><br><span class="text-label-sm">${e(r ? K.clubName(r.clubId) : '')}</span>`, e(K.roomName(b.roomId)), e(N.dates.short(b.date)), `${e(b.start)}–${e(b.end)}`, isAdm ? K.actions(`${K.btn('Confirmer', `data-act="rconfirm" data-i="${i}"`, 'ok', 'check')}${K.btn('Affecter', `data-act="rassign" data-i="${i}"`, 'info', 'swap_horiz')}${K.btn('Suggérer', `data-act="rsuggest" data-i="${i}"`, 'warn', 'lightbulb')}${K.btn('Refuser', `data-act="rrefuse" data-i="${i}"`, 'smd', 'block')}`) : '-']; }), 'Aucune demande en attente.')}</section>` : '';
    const blocks = srv ? [] : N.bookings.list({ status: 'blocked', from: N.dates.todayISO() }).sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const root = K.mount(main, K.page('Salles & réservations', 'Occupation des salles par jour', `<div class="flex flex-nowrap items-center gap-2">${K.btn('Jour précédent', 'data-act="prev"', 'ic', 'chevron_left')}<input type="date" data-day value="${day}" aria-label="Choisir le jour" class="${cls.input} !w-auto min-w-[10.5rem]">${K.btn('Jour suivant', 'data-act="next"', 'ic', 'chevron_right')}${K.btn('Aujourd\'hui', 'data-act="today"', 'sm')}${srv ? '' : K.btn('Bloquer un créneau', 'data-act="block"', 'p', 'event_busy')}</div>`,
      K.table(['Salle', `Réservations du ${N.dates.long(day)}`], N.rooms.list().map(rowsFor), '')
      + pendHtml + (srv ? '' : `<section><h2 class="font-headline text-headline-sm mb-2">Créneaux bloqués à venir</h2>${K.table(['Salle', 'Date', 'Horaire', 'Motif', 'Créé par', ''], blocks.map((b) => [e(K.roomName(b.roomId)), e(N.dates.short(b.date)), `${e(b.start)}–${e(b.end)}`, e(b.reason), e((N.users.get(b.createdBy) || {}).name || '-'), K.actions(K.btn('Débloquer', `data-act="unblock" data-id="${e(b.id)}"`, 'sm', 'lock_open'))]), 'Aucun blocage à venir.')}</section>`)
      + `<section><div class="flex flex-wrap items-center justify-between gap-3 mb-2"><h2 class="font-headline text-headline-sm">Salles & équipements</h2>${srv && !isAdm ? '' : `<div class="flex flex-nowrap items-center gap-2">${K.btn('Ajouter une série de salles', 'data-act="room-series"', 'sm', 'dataset')}${K.btn('Ajouter une salle', 'data-act="room-new"', 'p', 'add_business')}</div>`}</div>${K.table(['Salle', 'Type', 'Capacité', 'Bâtiment', 'Équipements', 'Statut', ''], N.rooms.list().map((r) => [`<strong>${e(r.name)}</strong><br><span class="font-mono text-label-sm">${e(r.id)}</span>`, e(r.type), String(r.capacity), e(r.building || '-'), e(r.equipment || '-'), r.available === false ? '<span class="font-label text-label-md text-light-on-error-container">Indisponible</span>' : 'Disponible', srv && !isAdm ? '' : K.actions(K.btn('Modifier', `data-act="room-edit" data-id="${e(r.id)}"`, 'sm', 'edit'))]), '')}</section>`));
    const roomFields = (r) => [
      { name: 'name', label: 'Nom', type: 'text', required: true, minlength: 2, maxlength: 60, value: r ? r.name : '', half: true },
      { name: 'type', label: 'Type', type: 'select', required: true, options: N.rooms.TYPES, half: true },
      { name: 'capacity', label: 'Capacité', type: 'number', required: true, min: 1, max: 2000, value: r ? r.capacity : '', half: true },
      { name: 'building', label: 'Bâtiment', type: 'text', maxlength: 60, value: r ? r.building : '', half: true },
      { name: 'equipment', label: 'Équipements', type: 'textarea', maxlength: 300, value: r ? r.equipment : '' },
      { name: 'available', label: 'Salle disponible à la réservation', type: 'checkbox', checked: r ? r.available !== false : true }];
    const fixType = (dlg, r) => { const sel = document.querySelector('[data-n7sl-dialog] [name=type]'); if (sel) sel.value = r ? r.type : 'td'; return dlg; };
    const roomAction = async (b, action, opts) => { const r = await N.api.rooms.decide(pend[Number(b.dataset.i)], action, opts); if (N.ui.report(r, 'Réservation mise à jour.')) { N.ui.updateBadges(); ctx.refresh(); } return r; };
    const otherRooms = (b) => N.rooms.list().filter((x) => x.id !== b.roomId && x.available !== false).map((x) => ({ value: x.id, label: `${x.name} (${x.capacity} places)` }));
    const pick = (title, b, action, label, confirm) => N.openDialog({ title, icon: 'swap_horiz', submitLabel: label, fields: [{ name: 'roomId', label: 'Autre salle', type: 'select', required: true, options: otherRooms(b) }].concat(action === 'suggerer' ? [{ name: 'message', label: 'Message au club (facultatif)', type: 'textarea', maxlength: 300 }] : [{ name: 'confirm', label: 'Confirmer la réservation dans la foulée', type: 'checkbox', checked: true }]),
      async onSubmit(v) { const r = await N.api.rooms.decide(b, action, { roomId: v.roomId, message: v.message, confirm: !!v.confirm }); if (!r.ok) return { error: r.error }; N.toast('Réservation mise à jour.', 'success'); ctx.refresh(); } });
    K.on(root, {
      rconfirm: (b) => roomAction(b, 'confirmer'),
      rassign: (b) => pick('Affecter une autre salle', pend[Number(b.dataset.i)], 'affecter', 'Affecter'),
      rsuggest: (b) => pick('Suggérer une autre salle', pend[Number(b.dataset.i)], 'suggerer', 'Suggérer'),
      rrefuse: (b) => N.ui.ask({ title: 'Refuser cette salle ?', text: 'La demande de salle sera annulée.', submit: 'Refuser', danger: true }, () => roomAction(b, 'refuser')),
      'room-series': () => N.openDialog({ title: 'Ajouter une série de salles', icon: 'dataset', wide: true, submitLabel: 'Créer la série',
        description: 'Crée plusieurs salles d\'un coup : même capacité, seul le numéro change. Exemple : préfixe « Salle », de 1 à 20, 30 places → « Salle 1 » … « Salle 20 ».',
        fields: [{ name: 'prefix', label: 'Préfixe du nom', type: 'text', required: true, minlength: 2, maxlength: 60, half: true, value: 'Salle' },
          { name: 'capacity', label: 'Capacité (places)', type: 'number', required: true, min: 1, max: 2000, half: true },
          { name: 'from', label: 'Numéro de début', type: 'number', required: true, min: 1, half: true, value: 1 },
          { name: 'to', label: 'Numéro de fin', type: 'number', required: true, min: 1, half: true, value: 20 },
          { name: 'type', label: 'Type', type: 'select', required: true, options: N.rooms.TYPES, half: true },
          { name: 'building', label: 'Bâtiment', type: 'text', maxlength: 60, half: true },
          { name: 'equipment', label: 'Équipements communs', type: 'textarea', maxlength: 300 },
          { name: 'available', label: 'Salles disponibles à la réservation', type: 'checkbox', checked: true }],
        async onSubmit(v) {
          if (Number(v.to) < Number(v.from)) return { error: 'Le numéro de fin doit être supérieur ou égal au numéro de début.' };
          const r = await N.rooms.createSeries({ prefix: v.prefix.trim(), from: v.from, to: v.to, capacity: v.capacity, type: v.type, building: v.building, equipment: v.equipment, available: !!v.available }, u);
          if (!r.ok) return { error: r.error };
          const x = r.result || {};
          N.toast(`${x.creees || 0} salle(s) créée(s)${x.ignorees && x.ignorees.length ? ` · ${x.ignorees.length} déjà existante(s) ignorée(s)` : ''}.`, 'success'); ctx.refresh(); } }),
      'room-new': () => fixType(N.openDialog({ title: 'Ajouter une salle', icon: 'add_business', submitLabel: 'Ajouter', fields: roomFields(null),
        async onSubmit(v) { const r = await N.rooms.create({ name: v.name, type: v.type, capacity: v.capacity, building: v.building, equipment: v.equipment, available: !!v.available }, u); if (!r.ok) return { error: r.error }; N.toast('Salle ajoutée.', 'success'); ctx.refresh(); } }), null),
      'room-edit': (b) => { const r0 = N.rooms.get(b.dataset.id); fixType(N.openDialog({ title: `Modifier ${r0.name}`, icon: 'edit', submitLabel: 'Enregistrer', fields: roomFields(r0),
        async onSubmit(v) { const r = await N.rooms.update(r0.id, { name: v.name, type: v.type, capacity: v.capacity, building: v.building, equipment: v.equipment, available: !!v.available }, u); if (!r.ok) return { error: r.error }; N.toast('Salle mise à jour.', 'success'); ctx.refresh(); } }), r0); },
      prev: () => ctx.go('salles-reservations', { d: N.dates.addDays(day, -1) }), next: () => ctx.go('salles-reservations', { d: N.dates.addDays(day, 1) }), today: () => ctx.go('salles-reservations', {}),
      unblock: (b) => N.ui.ask({ title: 'Débloquer ce créneau ?', submit: 'Débloquer' }, async () => { const r = await N.bookings.unblock(b.dataset.id, u); if (r.ok) { N.toast('Créneau débloqué.', 'success'); ctx.refresh(); } return r; }),
      block: () => N.openDialog({ title: 'Bloquer un créneau', icon: 'event_busy', submitLabel: 'Bloquer', fields: [
        { name: 'roomId', label: 'Salle', type: 'select', required: true, options: N.rooms.list().map((r) => ({ value: r.id, label: r.name })) },
        { name: 'date', label: 'Date', type: 'date', required: true, minToday: true, value: day < N.dates.todayISO() ? N.dates.todayISO() : day, half: true },
        { name: 'start', label: 'Début', type: 'time', required: true, half: true },
        { name: 'end', label: 'Fin', type: 'time', required: true, half: true, after: 'start', error: 'La fin doit être après le début.' },
        { name: 'reason', label: 'Motif', type: 'text', required: true, minlength: 5, maxlength: 120, placeholder: 'Ex : examens, maintenance…' }],
      async onSubmit(v) { const r = await N.bookings.block({ roomId: v.roomId, date: v.date, start: v.start, end: v.end, reason: v.reason }, u); if (!r.ok) return { error: r.error }; N.toast('Créneau bloqué.', 'success'); ctx.refresh(); } }),
    });
    root.querySelector('[data-day]').addEventListener('change', (ev) => { if (ev.target.value) ctx.go('salles-reservations', { d: ev.target.value }); });
  });

  /* ---------- activites-validees ---------- */
  const authCell = (r) => { const d = N.documents.list({ requestId: r.id, type: 'autorisation' })[0]; return d ? K.btn(`v${d.version} PDF`, `data-doc="${e(d.id)}"`, 'sm', 'picture_as_pdf') : K.btn('Générer', `data-gen="${e(r.id)}"`, 'sm', 'note_add'); };
  const doneList = () => N.requests.list({ status: ['validated', 'archived'], sort: 'date-desc' });
  N.views.register('activites-validees', (main, ctx) => {
    const st = { s: 'all', q: '' };
    const root = K.mount(main, K.page('Activités validées', 'Activités validées et archivées', `<div class="flex flex-wrap gap-2">${K.btn('CSV', 'data-act="csv"', 's', 'download')}${K.btn('PDF', 'data-act="pdf"', 's', 'picture_as_pdf')}</div>`,
      `<div class="flex flex-wrap items-center gap-3">${K.tabs([['all', 'Toutes'], ['validated', 'Validées'], ['archived', 'Archivées']], 'all')}<input type="search" data-q aria-label="Rechercher" placeholder="Rechercher une activité ou un club…" class="${cls.input} max-w-xs"></div><div data-list></div>`));
    const view = () => doneList().filter((r) => (st.s === 'all' || r.status === st.s) && (!st.q || (r.title + K.clubName(r.clubId)).toLowerCase().includes(st.q)));
    const draw = () => { const v = view(); root.querySelector('[data-list]').innerHTML = K.table(['Date', 'Activité', 'Club', 'Salle', 'Participants', 'Budget', 'Statut', 'Autorisation'], v.map((r) => [e(N.dates.short(r.date)), `<strong>${e(r.title)}</strong>`, e(K.clubName(r.clubId)), e(K.where(r)), String(r.attendance), e(N.money(r.budget)), N.ui.statusBadge(r.status, true), authCell(r)]), 'Aucune activité.'); };
    draw();
    root.addEventListener('click', async (ev) => { const g = ev.target.closest('[data-gen]'); if (!g) return; const res = await N.documents.generate(g.dataset.gen, 'autorisation', ctx.user); if (N.ui.report(res, 'Autorisation générée.')) draw(); });
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { st.s = b.dataset.tab; root.querySelectorAll('[data-tab]').forEach((t) => { const on = t === b; t.setAttribute('aria-selected', on); t.className = t.className.replace(/bg-light-secondary-container shadow-brutal-sm|bg-light-surface-container-lowest hover:bg-light-surface-container-low/, on ? 'bg-light-secondary-container shadow-brutal-sm' : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'); }); draw(); }));
    root.querySelector('[data-q]').addEventListener('input', (ev) => { st.q = ev.target.value.trim().toLowerCase(); draw(); });
    const rows = () => view().map((r) => [N.dates.short(r.date), r.title, K.clubName(r.clubId), K.where(r), r.attendance, N.money(r.budget), N.requests.statusMeta(r.status).label]);
    const head = ['Date', 'Activité', 'Club', 'Salle', 'Participants', 'Budget', 'Statut'];
    K.on(root, { csv: () => { if (!view().length) return N.toast('Rien à exporter.', 'error'); N.export.csv('activites-validees', [head].concat(rows())); }, pdf: () => { if (!view().length) return N.toast('Rien à exporter.', 'error'); N.export.pdf({ title: 'Activités validées', subtitle: 'ENSET - Vie étudiante', filename: 'activites-validees', landscape: true, columns: head, rows: rows() }); } });
  });

  /* ---------- bilans-rapports ---------- */
  N.views.register('bilans-rapports', (main) => {
    const g = N.stats.global();
    const arch = N.requests.list({ status: 'archived', sort: 'date-desc' });
    const part = arch.reduce((s, r) => s + (r.bilan ? r.bilan.participants : 0), 0);
    const real = arch.reduce((s, r) => s + (r.bilan ? r.bilan.budgetReal : 0), 0);
    const per = N.clubs.list().map((c) => { const x = arch.filter((r) => r.clubId === c.id); return [c.name, x.length, x.reduce((s, r) => s + (r.bilan ? r.bilan.participants : 0), 0), x.reduce((s, r) => s + (r.bilan ? r.bilan.budgetReal : 0), 0)]; }).filter((x) => x[1]);
    const head = ['Date', 'Activité', 'Club', 'Participants', 'Budget prévu', 'Budget réel', 'Résumé'];
    const rows = arch.map((r) => [N.dates.short(r.date), r.title, K.clubName(r.clubId), r.bilan ? r.bilan.participants : '', N.money(r.budget), r.bilan ? N.money(r.bilan.budgetReal) : '', r.bilan ? r.bilan.summary : '']);
    const root = K.mount(main, K.page('Bilans & rapports', 'Synthèse des bilans déposés par les clubs', `<div class="flex flex-wrap gap-2">${K.btn('Rapport CSV', 'data-act="csv"', 's', 'download')}${K.btn('Rapport PDF', 'data-act="pdf"', 'p', 'picture_as_pdf')}</div>`,
      K.kpis([['Activités réalisées', String(g.archived), 'bilans déposés'], ['Participants cumulés', String(part)], ['Budget réel cumulé', N.money(real)], ['Dossiers en cours', String(g.inFlight), 'dans le circuit']])
      + (() => { const at = N.stats.attendance(); const rowsN = Object.keys(at.byNiveau).map((k) => [e(k), String(at.byNiveau[k])]); const rowsF = Object.keys(at.byFiliere).map((k) => [e(k), String(at.byFiliere[k])]); return `<section class="grid grid-cols-1 md:grid-cols-2 gap-6"><div><h2 class="font-headline text-headline-sm mb-2">Participation par niveau</h2>${K.table(['Niveau', 'Présences identifiées'], rowsN, 'Aucune présence nominative enregistrée.')}</div><div><h2 class="font-headline text-headline-sm mb-2">Participation par filière</h2>${K.table(['Filière', 'Présences identifiées'], rowsF, 'Aucune présence nominative enregistrée.')}</div></section>`; })()
      + `<section><h2 class="font-headline text-headline-sm mb-2">Prix décernés</h2>${K.table(['Activité', 'Prix', 'Rang', 'Lauréat', 'Montant'], N.prizes.list().map((p) => [e(p.activity), `<strong>${e(p.title)}</strong>`, p.rank ? String(p.rank) : '-', e(p.winner || '-'), p.amount ? e(N.money(p.amount)) : '-']), 'Aucun prix décerné.')}</section>`
      + `<section><h2 class="font-headline text-headline-sm mb-2">Par club</h2>${K.table(['Club', 'Activités', 'Participants', 'Budget réel'], per.map((x) => [e(x[0]), String(x[1]), String(x[2]), e(N.money(x[3]))]), 'Aucun bilan déposé.')}</section>`
      + `<section><h2 class="font-headline text-headline-sm mb-2">Bilans</h2>${K.table(['Date', 'Activité', 'Club', 'Participants', 'Budget réel', 'Résumé'], arch.map((r) => [e(N.dates.short(r.date)), `<strong>${e(r.title)}</strong>`, e(K.clubName(r.clubId)), r.bilan ? String(r.bilan.participants) : '-', r.bilan ? e(N.money(r.bilan.budgetReal)) : '-', e(r.bilan ? r.bilan.summary.slice(0, 140) : '')]), 'Aucun bilan déposé.')}</section>`));
    K.on(root, { csv: () => arch.length ? N.export.csv('rapport-bilans', [head].concat(rows)) : N.toast('Aucun bilan à exporter.', 'error'),
      pdf: () => arch.length ? N.export.pdf({ title: 'Rapport des bilans d\'activités', subtitle: `${g.archived} activités · ${part} participants · ${N.money(real)}`, filename: 'rapport-bilans', landscape: true, sections: [{ heading: 'Synthèse par club', columns: ['Club', 'Activités', 'Participants', 'Budget réel'], rows: per.map((x) => [x[0], x[1], x[2], N.money(x[3])]) }, { heading: 'Détail des bilans', columns: head, rows }] }) : N.toast('Aucun bilan à exporter.', 'error') });
  });

  /* ---------- logistique-achats (SG) ---------- */
  N.views.register('logistique-achats', (main, ctx) => {
    const u = ctx.user, isSg = u.wf === 'SG' || (!N.store.serverMode && u.role === 'sg');
    const q = N.requests.list({ status: 'pending_logistics' });
    const withLog = N.requests.list({ status: ['validated', 'archived'] }).filter((r) => r.logistics && r.logistics.needed);
    const card = (r) => `<article class="${cls.card} flex flex-col gap-3"><div class="flex flex-wrap items-start justify-between gap-2"><div><span class="font-mono text-label-sm">#${e(r.id)}</span><h3 class="font-headline text-headline-sm">${e(r.title)}</h3><p class="font-body text-body-md text-light-on-surface-variant">${e(K.clubName(r.clubId))} · ${e(K.when(r))} · ${e(K.where(r))}</p></div>${N.ui.statusBadge(r.status)}</div>
      <p class="font-body text-body-md"><strong>Besoins :</strong> ${e(r.logistics.detail)} · <strong>Budget :</strong> ${e(N.money(r.budget))}${r.ade && r.ade.material ? ` · <strong>Matériel ADE :</strong> ${e(r.ade.material)}` : ''}</p>${(r.resources || []).filter((x) => x.kind === 'LOGISTIQUE' && x.adminApproved !== false).length ? `<p class="font-body text-body-md"><strong>Logistique accordée par la Vice-Direction :</strong> ${r.resources.filter((x) => x.kind === 'LOGISTIQUE' && x.adminApproved !== false).map((x) => `${e(x.name)} × ${x.qtyApproved || x.qty}`).join(', ')}</p>` : ''}
      ${isSg ? `<label class="font-label text-label-md flex flex-col gap-1">Motif (obligatoire pour un refus, 10 caractères minimum)<textarea data-note="${e(r.id)}" rows="2" maxlength="600" class="${cls.input}"></textarea></label><div class="flex flex-wrap gap-2 justify-end">${K.btn('Refuser', `data-act="refuse" data-id="${e(r.id)}"`, 'd', 'block')}${K.btn('Valider la logistique', `data-act="ok" data-id="${e(r.id)}"`, 'p', 'check_circle')}</div>` : '<p class="font-body text-label-sm text-light-on-surface-variant">Seul le Secrétariat Général valide la logistique.</p>'}</article>`;
    const catalogSection = () => {
      const all = N.catalog.list({ all: true });
      const canEdit = u.wf === 'SG' || u.wf === 'ADMINISTRATION';
      return `<section class="${cls.card} flex flex-col gap-3"><div class="flex flex-wrap items-center justify-between gap-3"><div><h2 class="font-headline text-headline-sm">Catalogue matériel &amp; logistique</h2><p class="font-body text-label-sm text-light-on-surface-variant">Les clubs et l'ADE choisissent leurs besoins dans cette liste.</p></div>${canEdit ? K.btn('Ajouter un élément', 'data-act="cat-new"', 'p', 'add') : ''}</div>
        ${K.table(['Désignation', 'Catégorie', 'État', ''], all.map((x) => [`<strong>${e(x.name)}</strong>`, x.kind === 'LOGISTIQUE' ? 'Logistique' : 'Matériel', x.active ? K.pill('Actif') : K.pill('Désactivé'), canEdit ? K.actions(K.btn('Modifier ' + x.name, `data-act="cat-edit" data-id="${e(x.id)}"`, 'ic', 'edit') + K.btn('Supprimer ' + x.name, `data-act="cat-del" data-id="${e(x.id)}"`, 'icd', 'delete')) : '']), 'Catalogue vide.')}</section>`;
    };
    const root = K.mount(main, K.page('Logistique & achats', 'Dernière étape (si logistique requise) · Secrétariat Général', K.pill(`${q.length} en attente`),
      `<section class="flex flex-col gap-4">${q.length ? q.map(card).join('') : N.ui.emptyState('Aucun dossier en attente de validation logistique.', 'inventory_2')}</section>`
      + catalogSection()
      + `<section><h2 class="font-headline text-headline-sm mb-2">Dossiers avec besoins logistiques déjà traités</h2>${K.table(['Activité', 'Club', 'Date', 'Besoins', 'Statut'], withLog.map((r) => [`<strong>${e(r.title)}</strong>`, e(K.clubName(r.clubId)), e(N.dates.short(r.date)), e(r.logistics.detail), N.ui.statusBadge(r.status, true)]), 'Aucun.')}</section>`));
    const noteOf = (b) => (root.querySelector(`[data-note="${b.dataset.id}"]`) || {}).value || '';
    const catDialog = (it) => N.openDialog({ title: it ? 'Modifier l\'élément' : 'Nouvel élément du catalogue', icon: 'inventory_2', submitLabel: 'Enregistrer',
      fields: [{ name: 'name', label: 'Désignation', required: true, maxlength: 100, value: it ? it.name : '' },
        { name: 'kind', label: 'Catégorie', type: 'select', required: true, options: [{ value: 'MATERIEL', label: 'Matériel' }, { value: 'LOGISTIQUE', label: 'Logistique' }], value: it ? it.kind : 'MATERIEL' },
        { name: 'active', label: 'Disponible à la demande', type: 'checkbox', checked: it ? it.active : true }],
      async onSubmit(v) { const d = { name: v.name.trim(), kind: v.kind, active: !!v.active }; const r = await (it ? N.catalog.update(it.id, d, u) : N.catalog.create(d, u)); if (!r.ok) return { error: r.error }; N.toast('Catalogue mis à jour.', 'success'); ctx.refresh(); } });
    K.on(root, {
      'cat-new': () => catDialog(null),
      'cat-edit': (b) => catDialog(N.catalog.get(b.dataset.id)),
      'cat-del': (b) => N.ui.ask({ title: 'Supprimer cet élément ?', text: 'S\'il est déjà utilisé par une activité, il sera simplement désactivé.', submit: 'Supprimer', danger: true }, async () => { const r = await N.catalog.remove(b.dataset.id, u); if (N.ui.report(r, 'Élément retiré du catalogue.')) ctx.refresh(); }),
      ok: async (b) => { const r = await N.workflow.decide(b.dataset.id, u, { decision: 'approve', note: noteOf(b) }); if (N.ui.report(r, 'Logistique validée : activité acceptée.')) { N.ui.updateBadges(); ctx.refresh(); } },
      refuse: async (b) => { const r = await N.workflow.decide(b.dataset.id, u, { decision: 'refuse', note: noteOf(b) }); if (N.ui.report(r, 'Dossier refusé.')) { N.ui.updateBadges(); ctx.refresh(); } },
    });
  });

  N.views.register('parametres', (main, ctx) => K.profile(main, ctx));
})();
