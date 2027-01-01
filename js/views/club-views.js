/* Club portal views (data-driven). */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const TYPES = ['Atelier', 'Conférence', 'Forum', 'Tournoi', 'Visite', 'Événement', 'Réunion', 'Autre'];
  const POSTES = ['Président(e)', 'Vice-président(e)', 'Secrétaire général(e)', 'Trésorier(ère)', 'Resp. Communication', 'Resp. Logistique', 'Resp. Partenariats', 'Membre du bureau'];
  const club = (u) => N.clubs.get(u.clubId);
  const NOTIF = { workflow: 'Circuit', revision: 'Correction', refus: 'Refus', validation: 'Validation', bilan: 'Bilan', info: 'Info' };
  const selOpts = (list, cur, ph) => `<option value="">${e(ph || '-')}</option>${list.map((x) => `<option value="${e(x)}" ${x === cur ? 'selected' : ''}>${e(x)}</option>`).join('')}`;
  const comboField = (label, name, o, half, help) => ({ name, label, type: 'html', half, help, html: () => K.combo(Object.assign({ name }, o)) });
  const filiereCombo = (name, cur) => comboField('Filière', name || 'filiere', { value: cur || '', placeholder: 'Rechercher une filière ENSET…', searchPlaceholder: 'Code ou intitulé (ex. GLSID, Big Data)…', options: [{ value: '', label: '- Non précisée' }].concat(N.FILIERE_LIST) }, true);
  const niveauCombo = (name, cur) => comboField('Niveau', name || 'niveau', { value: cur || '', placeholder: 'Choisir l’année', searchPlaceholder: 'Année…', options: [{ value: '', label: '- Non précisé' }].concat(N.NIVEAUX) }, true);
  const studentFields = (extra, opts) => [
    { name: 'cne', label: 'CNE', type: 'text', required: true, half: true, maxlength: 12, placeholder: 'R130012345' },
  ].concat(extra, [
    { name: 'name', label: 'Nom complet (si CNE inconnu)', type: 'text', half: true, maxlength: 80 },
    { name: 'email', label: 'Email (si CNE inconnu)', type: 'email', half: true, placeholder: 'prenom.nom@enset-media.ac.ma' },
    filiereCombo(), niveauCombo(),
  ], (opts && opts.photo) ? [{ name: 'photo', label: 'Photo (trombinoscope)', type: 'file', accept: 'image/jpeg,image/png,image/webp', help: 'JPEG, PNG ou WebP · 5 Mo maximum · facultatif' }] : []);
  const comboVal = (v, k) => (v[k] || '').trim();
  const STUDENT_HINT = 'Si le CNE existe déjà dans le registre étudiant, les autres champs sont ignorés. Sinon, renseignez nom, e-mail, filière et niveau : la fiche sera créée.';
  const pickSheet = K.pickSheet, reportImport = K.reportImport;
  const MODEL = [['CNE', 'Nom', 'Email', 'Filière', 'Niveau', 'Fonction'], ['R130012345', 'Nom Prénom', 'nom.prenom@enset-media.ac.ma', 'Génie Informatique', '2ᵉ année', 'Membre']];
  const field = (label, name, input, err) => `<label class="flex flex-col gap-1 font-label text-label-md">${label}${input}<span data-err="${name}" class="font-body text-label-sm text-light-on-error-container min-h-[1em]">${err ? e(err) : ''}</span></label>`;
  const showErrors = (root, errors) => { root.querySelectorAll('[data-err]').forEach((s) => { s.textContent = (errors && errors[s.getAttribute('data-err')]) || ''; }); const first = errors && Object.keys(errors)[0]; if (first) { const el = root.querySelector(`[name="${first}"]`); if (el) el.focus(); } };

  /* ---------------- mon-club ---------------- */
  N.views.register('mon-club', (main, ctx) => {
    const u = ctx.user, c = club(u), st = N.stats.club(u.clubId);
    const allRs = N.requests.list({ clubId: u.clubId, sort: 'date-desc' });
    const invites = allRs.filter((r) => (r.invitedIds || []).includes(u.clubId));
    const rs = allRs.filter((r) => !(r.invitedIds || []).includes(u.clubId));
    const notifs = N.notifications.list(u, { limit: 5 });
    const rowActions = (r) => {
      const a = [];
      if (r.status === 'revision') a.push(K.btn('Corriger', `data-act="edit" data-id="${e(r.id)}"`, 'p', 'edit'));
      if (r.status === 'draft') { a.push(K.btn('Modifier', `data-act="edit" data-id="${e(r.id)}"`, 's', 'edit')); a.push(K.btn('Soumettre', `data-act="submit" data-id="${e(r.id)}"`, 'p', 'send')); a.push(K.btn('Supprimer', `data-act="del" data-id="${e(r.id)}"`, 'd', 'delete')); }
      if (r.status === 'validated' && r.date <= N.dates.todayISO()) a.push(K.btn('Déposer le bilan', `data-act="bilan" data-id="${e(r.id)}"`, 'p', 'upload_file'));
      a.unshift(K.btn('Détails', `data-act="detail" data-id="${e(r.id)}"`, 'sm', 'visibility'));
      return a.join('');
    };
    /* Collaboration : qui organise, qui a accepté, qui est encore invité */
    const collabLine = (r) => {
      const ids = (r.clubIds || []).concat(r.refusedIds || []);
      if (ids.length < 2) return '';
      const st = (id) => { const c = (r.collab || {})[id] || {}; return id === r.clubId ? ['Initiateur', 'bg-light-primary-container text-light-on-primary-container'] : c.reponse === 'EN_ATTENTE' ? ['Invitation en attente', 'bg-light-tertiary-container text-light-on-tertiary-container'] : c.reponse === 'REFUSEE' ? ['A refusé', 'bg-light-error-container text-light-on-error-container'] : ['A accepté', 'bg-light-secondary-container text-light-on-secondary-container']; };
      return `<div class="flex flex-wrap items-center gap-1.5" aria-label="Clubs organisateurs"><span class="font-label text-label-sm text-light-on-surface-variant">Collaboration :</span>${ids.map((id) => { const x = st(id); return `<span class="inline-flex items-center gap-1 px-2 py-0.5 border-2 border-light-outline rounded-sm font-label text-label-sm ${x[1]}" ${((r.collab || {})[id] || {}).motif ? `title="${e(r.collab[id].motif)}"` : ''}>${e(K.clubName(id))} · ${e(x[0])}</span>`; }).join('')}</div>`;
    };
    const inviteCard = (r) => `<article class="${cls.card} flex flex-col gap-3 !border-light-tertiary"><div class="flex flex-wrap items-start justify-between gap-2"><div><span class="inline-flex items-center gap-1 px-2 py-0.5 border-2 border-light-outline rounded-sm font-label text-label-sm bg-light-tertiary-container text-light-on-tertiary-container"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">handshake</span>Invitation à collaborer</span><h3 class="font-headline text-headline-sm mt-1">${e(r.title)}</h3><p class="font-body text-body-md text-light-on-surface-variant">Proposée par <strong>${e(K.clubName(r.clubId))}</strong> · ${e(K.when(r))} · ${e(K.where(r))}</p></div></div>
      ${r.description ? `<p class="font-body text-body-md line-clamp-3">${e(r.description)}</p>` : ''}${collabLine(r)}
      <p class="font-body text-label-sm text-light-on-surface-variant">Si vous acceptez, l'activité est ajoutée à votre club et votre parrain devra donner son avis avant le passage à l'ADE.</p>
      <div class="flex flex-wrap gap-2 justify-end">${K.btn('Détails', `data-act="detail" data-id="${e(r.id)}"`, 'sm', 'visibility')}${K.btn('Refuser', `data-act="collab-no" data-id="${e(r.id)}"`, 'd', 'close')}${K.btn('Accepter la collaboration', `data-act="collab-yes" data-id="${e(r.id)}"`, 'p', 'handshake')}</div></article>`;
    const card = (r) => `<article class="${cls.card} flex flex-col gap-3"><div class="flex flex-wrap items-start justify-between gap-2"><div><span class="font-mono text-label-sm">#${e(r.id)}</span><h3 class="font-headline text-headline-sm">${e(r.title)}</h3><p class="font-body text-body-md text-light-on-surface-variant">${e(K.when(r))} · ${e(K.where(r))}</p></div>${N.ui.statusBadge(r.status)}</div>${collabLine(r)}
      ${r.status === 'revision' || r.status === 'refused' ? `<p class="p-3 border-2 border-light-outline bg-light-error-container text-light-on-error-container rounded font-body text-body-md"><strong>Motif :</strong> ${e(r.note)}</p>` : ''}
      <details><summary class="font-label text-label-md cursor-pointer">Circuit de validation</summary><div class="mt-2">${K.timeline(r)}</div></details>
      <div class="flex flex-wrap gap-2 justify-end">${rowActions(r)}</div></article>`;
    const DOSSIERS = (l) => K.list(l.map(card), 'Aucun dossier. Créez votre première demande d\'activité.', { page: 5 });
    const root = K.mount(main, K.page(c ? c.name : 'Mon club', 'Tableau de bord du club', K.btn('Nouvelle demande', 'data-act="new"', 'p', 'add_circle'),
      K.kpis([['Dossiers en cours', String(st.active), 'dans le circuit de validation'], ['Activités validées', String(st.validated), 'à venir ou à clôturer'], ['Bilans à déposer', String(st.bilanDue), st.bilanDue ? 'activités passées sans bilan' : 'aucun en retard'], ['Activités archivées', String(st.archived), `${st.present} présences enregistrées`]])
      + (notifs.length ? `<section class="${cls.card}"><h2 class="font-headline text-headline-sm mb-2">Notifications récentes</h2><ul class="flex flex-col gap-1.5">${notifs.map((n) => `<li class="font-body text-body-md ${n.read[u.id] ? 'text-light-on-surface-variant' : 'text-light-on-surface font-semibold'}">${e(N.dates.ts(n.at))} - <span class="font-label text-label-sm uppercase">${e(NOTIF[n.type] || 'Info')}</span> · ${e(n.text)}</li>`).join('')}</ul><div class="mt-3">${K.btn('Tout marquer comme lu', 'data-act="read"', 'sm')}</div></section>` : '')
      + (invites.length ? `<section class="flex flex-col gap-3" aria-label="Invitations à collaborer"><h2 class="font-headline text-headline-md">Invitations à collaborer (${invites.length})</h2>${invites.map(inviteCard).join('')}</section>` : '')
      + `<section class="flex flex-col gap-4"><div class="flex flex-wrap items-center justify-between gap-3"><h2 class="font-headline text-headline-md">Mes dossiers</h2><div class="flex flex-nowrap items-center gap-2 w-full sm:w-auto"><div class="relative flex-1 sm:w-80 min-w-0"><span class="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">search</span><input type="search" data-q aria-label="Rechercher une activité" placeholder="Rechercher une activité…" class="${cls.input} pl-9"></div><button type="button" data-sort class="${cls.sm} !py-2.5 shrink-0" aria-label="Changer l'ordre de tri"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">swap_vert</span><span data-sort-label>Plus récents</span></button></div></div><div data-dossiers>${DOSSIERS(rs.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)))}</div></section>`));
    let sortDir = 'desc';
    const qInput = root.querySelector('[data-q]');
    const sortBtn = root.querySelector('[data-sort]');
    const drawDossiers = () => {
      const q = (qInput ? qInput.value : '').trim().toLowerCase();
      const filtered = rs.slice()
        .sort((a, b) => sortDir === 'desc' ? (b.createdAt || 0) - (a.createdAt || 0) : (a.createdAt || 0) - (b.createdAt || 0))
        .filter((r) => !q || `${r.title} ${r.type} ${r.date}`.toLowerCase().includes(q));
      root.querySelector('[data-dossiers]').innerHTML = filtered.length ? DOSSIERS(filtered) : (rs.length ? N.ui.emptyState('Aucune activité ne correspond à votre recherche.', 'search_off') : N.ui.emptyState('Votre club n\'a pas encore déposé d\'activité.', 'event', { label: 'Nouvelle demande', href: '#nouvelle-demande' }));
    };
    if (qInput) qInput.addEventListener('input', drawDossiers);
    if (sortBtn) sortBtn.addEventListener('click', () => { sortDir = sortDir === 'desc' ? 'asc' : 'desc'; sortBtn.querySelector('[data-sort-label]').textContent = sortDir === 'desc' ? 'Plus récents' : 'Plus anciens'; drawDossiers(); });
    K.on(root, {
      new: () => ctx.go('nouvelle-demande', {}),
      detail: (b) => ctx.go('activite-detail', { ref: b.dataset.id }),
      edit: (b) => ctx.go('nouvelle-demande', { id: b.dataset.id }),
      bilan: (b) => ctx.go('depot-bilan-photos', { id: b.dataset.id }),
      read: async () => { await N.notifications.markRead(u); ctx.refresh(); },
      'collab-yes': (b) => N.ui.ask({ title: 'Accepter la collaboration ?', text: 'L\'activité sera ajoutée à votre club et votre parrain sera invité à donner son avis.', submit: 'Accepter', icon: 'handshake' }, async () => { const r = await N.collab.respond(b.dataset.id, u.clubId, 'accept'); if (N.ui.report(r, 'Collaboration acceptée : votre parrain est sollicité.')) { N.ui.updateBadges(); ctx.refresh(); } return r; }),
      'collab-no': (b) => N.ui.ask({ title: 'Refuser la collaboration ?', text: 'Le club initiateur en sera informé avec votre motif ; le dossier poursuit sans votre club.', submit: 'Refuser', danger: true, icon: 'close', field: { label: 'Motif du refus (10 caractères minimum)', required: true, minlength: 10, maxlength: 255 } }, async (v) => { const r = await N.collab.respond(b.dataset.id, u.clubId, 'refuse', v.note); if (N.ui.report(r, 'Refus transmis au club initiateur.')) { N.ui.updateBadges(); ctx.refresh(); } return r; }),
      submit: (b) => N.ui.ask({ title: 'Confirmer la transmission ?', text: 'Le dossier sera transmis à votre parrain.', submit: 'Transmettre', icon: 'send' }, async () => { const r = await N.workflow.submit(b.dataset.id, u); if (N.ui.report(r, 'Dossier soumis à votre parrain.')) { N.ui.updateBadges(); ctx.refresh(); } }),
      del: (b) => N.ui.ask({ title: 'Supprimer ce brouillon ?', text: 'Cette action est définitive.', submit: 'Supprimer', danger: true }, async () => { const r = await N.requests.remove(b.dataset.id, u); if (r.ok) { N.toast('Brouillon supprimé.', 'success'); ctx.refresh(); } return r; }),
    });
  });

  /* ---------------- nouvelle-demande ---------------- */
  const block = (label, name, html, err) => `<div class="flex flex-col gap-1"><span class="font-label text-label-md">${label}</span>${html}<span data-err="${name}" class="font-body text-label-sm text-light-on-error-container min-h-[1em]">${err ? e(err) : ''}</span></div>`;
  N.views.register('nouvelle-demande', (main, ctx) => {
    const u = ctx.user;
    const ex = ctx.params.id ? N.requests.get(ctx.params.id) : null;
    if (ex && (ex.clubId !== u.clubId || !['draft', 'revision'].includes(ex.status))) { N.toast('Ce dossier n\'est plus modifiable.', 'error'); ctx.go('mon-club', {}); return; }
    const v = ex || { type: 'Atelier', roomWishId: '', place: '', attendance: '', budget: '', endDate: '', audience: '', objectives: '', speakers: '', logistics: { needed: false, detail: '' }, resources: [] };
    const roomOpts = N.rooms.list({ available: true }).concat(v.roomWishId && !N.rooms.list({ available: true }).some((r) => r.id === v.roomWishId) ? [N.rooms.get(v.roomWishId)].filter(Boolean) : []);
    const opt = (list, cur) => list.map((x) => `<option value="${e(x.id || x)}" ${(x.id || x) === cur ? 'selected' : ''}>${e(x.label || x)}</option>`).join('');
    const I = (n, t, val, extra) => `<input name="${n}" type="${t}" value="${e(val == null ? '' : val)}" ${extra || ''} class="${cls.input}">`;
    const logiFree = (v.resources || []).some((x) => x.kind === 'LOGISTIQUE') ? '' : ((v.logistics && v.logistics.detail) || '');
    const root = K.mount(main, K.page(ex ? 'Corriger la demande' : 'Nouvelle demande d\'activité', ex ? `Dossier #${ex.id}` : 'Renseignez le dossier : il sera transmis à votre marraine / parrain', '', `
      ${ex && ex.status === 'revision' && ex.note ? `<p class="p-3 border-2 border-light-outline bg-light-error-container text-light-on-error-container rounded font-body text-body-md"><strong>Motif de la demande de correction :</strong> ${e(ex.note)}</p>` : ''}
      <form data-f="req" class="${cls.card} grid grid-cols-1 md:grid-cols-2 gap-4" novalidate>
        <div class="md:col-span-2">${field('Titre de l\'activité *', 'title', I('title', 'text', v.title, 'maxlength="120" required'))}</div>
        ${field('Type d\'activité *', 'type', `<select name="type" class="${cls.input}">${opt(TYPES, v.type)}</select>`)}
        ${field('Participants attendus *', 'attendance', I('attendance', 'number', v.attendance, 'min="1" max="2000" required'))}
        ${field('Date de début *', 'date', I('date', 'date', v.date, `min="${N.dates.todayISO()}" required`))}
        ${field('Date de fin (activité sur plusieurs jours)', 'endDate', I('endDate', 'date', v.endDate && v.endDate !== v.date ? v.endDate : '', `min="${N.dates.todayISO()}"`))}
        ${field('Budget estimé (MAD)', 'budget', I('budget', 'number', v.budget, 'min="0" step="50"'))}
        ${field('Public cible', 'audience', I('audience', 'text', v.audience, 'maxlength="100" placeholder="Ex. étudiants de 2ᵉ année"'))}
        ${field('Début *', 'start', I('start', 'time', v.start, 'required'))}
        ${field('Fin *', 'end', I('end', 'time', v.end, 'required'))}
        <div class="md:col-span-2">${block('Clubs co-organisateurs <span class="font-body text-label-sm text-light-on-surface-variant">(optionnel - chaque club invité doit accepter la collaboration, puis son parrain donne son avis)</span>', 'coClubIds', K.combo({ name: 'coClubIds', multi: true, values: (v.clubIds || []).filter((id) => id !== u.clubId), placeholder: 'Rechercher et ajouter un club…', searchPlaceholder: 'Nom ou sigle du club…', options: N.clubs.list().filter((cl) => cl.id !== u.clubId).map((cl) => ({ value: cl.id, label: cl.name, sub: cl.short || '' })) }))}</div>
        <div class="md:col-span-2">${block('Salle souhaitée', 'roomWishId', '<div data-rooms></div>')}</div>
        <div class="md:col-span-2">${field('Autre lieu (si pas de salle)', 'place', I('place', 'text', v.place, 'maxlength="120"'))}</div>
        <div data-avail class="md:col-span-2" role="status" aria-live="polite"></div>
        <div class="md:col-span-2">${field('Description * (20 caractères minimum)', 'description', `<textarea name="description" rows="4" maxlength="1500" class="${cls.input}">${e(v.description || '')}</textarea>`)}</div>
        <div class="md:col-span-2">${field('Objectifs', 'objectives', `<textarea name="objectives" rows="2" maxlength="800" class="${cls.input}">${e(v.objectives || '')}</textarea>`)}</div>
        <div class="md:col-span-2 flex flex-col gap-3 p-4 border-2 border-light-outline rounded bg-light-surface-container-low"><div><h3 class="font-headline text-headline-sm">Ressources nécessaires</h3><p class="font-body text-label-sm text-light-on-surface-variant">Choisissez dans le catalogue de l'établissement et précisez la quantité. L'ADE retiendra les éléments qu'elle peut fournir ; toute ressource logistique ajoute le visa du Secrétariat général.</p></div><div data-res class="grid grid-cols-1 lg:grid-cols-2 gap-4"></div>${field('Autres besoins logistiques (hors catalogue)', 'logiDetail', I('logiDetail', 'text', logiFree, 'maxlength="300" placeholder="Ex. accès parking pour un invité"'))}</div>
        <div class="md:col-span-2">${field('Intervenants / invités', 'speakers', `<textarea name="speakers" rows="2" maxlength="600" class="${cls.input}" placeholder="Noms, fonctions, organismes">${e(v.speakers || '')}</textarea>`)}</div>
        <div class="md:col-span-2 flex flex-wrap justify-end gap-3">${K.btn('Annuler', 'data-act="cancel"', 's')}${!ex || ex.status === 'draft' ? K.btn('Enregistrer en brouillon', 'data-act="draft"', 's', 'save') : ''}<button type="submit" class="${cls.p}"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">send</span><span>${ex && ex.status === 'revision' ? 'Corriger et renvoyer' : 'Soumettre la demande'}</span></button></div>
      </form>`));
    const f = root.querySelector('form');
    const logiNeeded = (free) => picker.logistics().length > 0 || !!free;
    const data = () => {
      const fd = Object.fromEntries(new FormData(f).entries());
      const coClubIds = Array.from(f.querySelectorAll('input[name="coClubIds"]')).map((i) => i.value);
      const free = (fd.logiDetail || '').trim();
      const items = picker.logistics().map((x) => `${x.qty} × ${x.name}`).join(', ');
      return { title: fd.title, type: fd.type, attendance: fd.attendance, date: fd.date, endDate: fd.endDate || fd.date, audience: fd.audience, objectives: fd.objectives, speakers: fd.speakers, start: fd.start, end: fd.end, budget: fd.budget === '' ? 0 : Number(fd.budget), roomWishId: fd.roomWishId || null, place: fd.place, description: fd.description, clubIds: [u.clubId].concat(coClubIds), resources: picker.get().map((x) => ({ id: x.id, qty: x.qty })), logistics: { needed: logiNeeded(free), detail: [free, items].filter(Boolean).join(' - ') } };
    };
    const picker = K.resPicker(root.querySelector('[data-res]'), v.resources || []);
    /* --- salles : état réel sur le créneau (réservée, bloquée, déjà demandée) et propositions les plus proches --- */
    const T = (x) => String(x || '').slice(0, 5);
    const state = (r, d, att) => {
      const valid = d.date && d.start && d.end && d.end > d.start;
      if (r.available === false) return { kind: 'off', sub: 'Salle indisponible', disabled: true };
      if (att > 0 && att > r.capacity) return { kind: 'small', sub: `Trop petite : ${r.capacity} places pour ${att} participants`, disabled: true };
      if (valid) {
        const s = N.bookings.situation(r.id, d.date, d.start, d.end, ex && ex.id);
        if (s.confirmed.length) return { kind: 'taken', sub: `Réservée de ${T(s.confirmed[0].start)} à ${T(s.confirmed[0].end)}`, disabled: true };
        if (s.blocked.length) return { kind: 'blocked', sub: `Bloquée de ${T(s.blocked[0].start)} à ${T(s.blocked[0].end)}${s.blocked[0].reason ? ' (' + s.blocked[0].reason + ')' : ''}`, disabled: true };
        if (s.pending.length) return { kind: 'pending', sub: `Déjà demandée de ${T(s.pending[0].start)} à ${T(s.pending[0].end)} par un autre dossier`, disabled: false };
      }
      return { kind: 'free', sub: 'Disponible', disabled: false };
    };
    let roomSel = v.roomWishId || '', lastRooms = '', lostRoom = '';
    const renderRooms = () => {
      const d = data(), box = root.querySelector('[data-rooms]'), el = root.querySelector('[data-avail]');
      const live = box.querySelector('.n7-combo'); if (live) roomSel = K.comboVal(live)[0] || '';
      const att = Number(d.attendance) || 0;
      const valid = d.date && d.start && d.end && d.end > d.start;
      const states = {}; roomOpts.forEach((r) => { states[r.id] = state(r, d, att); });
      const opts = [{ value: '', label: 'Aucune / autre lieu' }].concat(roomOpts.map((r) => ({ value: r.id, label: `${r.name} (${r.capacity} places)`, sub: states[r.id].sub, disabled: states[r.id].disabled })));
      if (roomSel && states[roomSel] && states[roomSel].disabled) { lostRoom = roomSel; roomSel = ''; } else if (roomSel) lostRoom = '';
      const key = JSON.stringify(opts) + '|' + roomSel;
      if (key !== lastRooms) { lastRooms = key; box.innerHTML = K.combo({ name: 'roomWishId', value: roomSel, options: opts, placeholder: 'Choisir une salle…', searchPlaceholder: 'Rechercher une salle…' }); }
      el.className = 'md:col-span-2 flex flex-col gap-2 font-body text-body-md';
      const chip = (t, a, ic) => `<button type="button" ${a} class="${cls.sm}"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">${ic}</span><span>${e(t)}</span></button>`;
      const box2 = (tone, ic, body) => `<div class="p-3 border-2 border-light-outline rounded flex items-start gap-2 ${tone}"><span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">${ic}</span><div class="flex flex-col gap-2 min-w-0">${body}</div></div>`;
      let html = '';
      if (lostRoom && valid) {
        const lr = N.rooms.get(lostRoom), why = states[lostRoom] ? states[lostRoom].sub : 'indisponible';
        const slots = states[lostRoom] && ['taken', 'blocked'].includes(states[lostRoom].kind) ? N.bookings.nearestFree(lostRoom, d.date, d.start, d.end, ex && ex.id, 3) : [];
        const alt = N.bookings.freeRooms(d.date, d.start, d.end, att, ex && ex.id, lostRoom).slice(0, 3);
        html = box2('bg-light-error-container text-light-on-error-container', 'event_busy', `<p><strong>${e(lr ? lr.name : 'Cette salle')}</strong> n'est pas disponible à ce créneau : ${e(why.charAt(0).toLowerCase() + why.slice(1))}.</p>`
          + (slots.length ? `<div class="flex flex-wrap items-center gap-2"><span class="font-label text-label-sm">Créneaux libres les plus proches dans cette salle :</span>${slots.map((x) => chip(`${x.start}–${x.end}`, `data-slot="${x.start}|${x.end}"`, 'schedule')).join('')}</div>` : '')
          + (alt.length ? `<div class="flex flex-wrap items-center gap-2"><span class="font-label text-label-sm">Salles libres sur votre créneau :</span>${alt.map((x) => chip(`${x.name} (${x.capacity})`, `data-room="${e(x.id)}"`, 'meeting_room')).join('')}</div>` : '<p class="font-label text-label-sm">Aucune autre salle libre sur ce créneau : modifiez l\'horaire ou la date.</p>'));
      } else if (roomSel && states[roomSel] && states[roomSel].kind === 'pending') {
        html = box2('bg-light-tertiary-container text-light-on-tertiary-container', 'warning', `<p>${e(states[roomSel].sub)}. Votre demande reste possible, mais la salle sera attribuée au dossier confirmé en premier par la Vice-Direction.</p>`);
      } else if (roomSel) {
        html = box2('bg-light-secondary-container text-light-on-secondary-container', 'check_circle', '<p>Salle disponible sur ce créneau.</p>');
      } else if (valid && !String(d.place || '').trim()) {
        const alt = N.bookings.freeRooms(d.date, d.start, d.end, att, ex && ex.id).slice(0, 3);
        html = alt.length ? `<div class="flex flex-wrap items-center gap-2"><span class="font-label text-label-sm text-light-on-surface-variant">Salles libres sur ce créneau :</span>${alt.map((x) => chip(`${x.name} (${x.capacity})`, `data-room="${e(x.id)}"`, 'meeting_room')).join('')}</div>` : '<p class="font-label text-label-sm text-light-on-error-container">Aucune salle n\'est libre sur ce créneau.</p>';
      }
      if (el.__html !== html) { el.__html = html; el.innerHTML = html; }
    };
    root.querySelector('[data-avail]').addEventListener('click', (ev) => {
      const sl = ev.target.closest('[data-slot]'), rm = ev.target.closest('[data-room]');
      if (sl) { const [a, b2] = sl.dataset.slot.split('|'); f.elements.start.value = a; f.elements.end.value = b2; if (lostRoom) roomSel = lostRoom; lostRoom = ''; root.querySelector('[data-rooms]').innerHTML = ''; lastRooms = ''; renderRooms(); }
      if (rm) { roomSel = rm.dataset.room; lostRoom = ''; root.querySelector('[data-rooms]').innerHTML = ''; lastRooms = ''; renderRooms(); }
    });
    f.addEventListener('input', renderRooms); f.addEventListener('change', renderRooms); renderRooms();
    const form0 = root.querySelector('form[data-f="req"]');
    let dirty = false;
    const warn = (ev) => { if (dirty) { ev.preventDefault(); ev.returnValue = ''; } };
    if (form0) {
      ['input', 'change'].forEach((t) => form0.addEventListener(t, () => { dirty = true; }));
      window.addEventListener('beforeunload', warn);
      window.addEventListener('hashchange', () => { window.removeEventListener('beforeunload', warn); }, { once: true });
    }
    const finish = (r, msg) => { if (r.ok) dirty = false; if (!r.ok) { showErrors(root, r.errors); N.toast(r.error || 'Formulaire incomplet.', 'error'); return; } N.toast(msg, 'success'); ctx.go('mon-club', {}); };
    f.addEventListener('submit', (ev) => {
      ev.preventDefault();
      N.ui.ask({ title: 'Confirmer la transmission ?', text: 'Voulez-vous transmettre cette demande d\'activité à votre parrain ?', submit: 'Confirmer et transmettre', icon: 'send' }, async () => {
        if (ex) { const r = await N.requests.update(ex.id, data(), u); if (!r.ok || (r.errors && Object.keys(r.errors).length)) { showErrors(root, (r.errors)); N.toast(r.error || 'Corrigez les champs signalés.', 'error'); return; } finish(await N.workflow.submit(ex.id, u), 'Dossier renvoyé.'); }
        else finish(await N.requests.create(u.clubId, data(), u), 'Demande soumise à votre parrain.');
      });
    });
    K.on(root, {
      cancel: () => ctx.go('mon-club', {}),
      draft: async () => { const r = await (ex ? N.requests.update(ex.id, data(), u) : N.requests.create(u.clubId, data(), u, { draft: true })); finish(r, 'Brouillon enregistré.'); },
    });
  });

  /* ---------------- bureau-club (bureau · adhérents · historique) ---------------- */
  N.views.register('bureau-club', (main, ctx) => {
    const u = ctx.user, c = club(u);
    const tab = ['bureau', 'membres', 'historique'].includes(ctx.params.tab) ? ctx.params.tab : 'bureau';
    const b = c.bureau || [];
    const members = N.adhesions.list({ clubId: u.clubId, status: 'active' });
    const hist = N.clubs.bureauHistory(u.clubId);
    const right = tab === 'bureau' ? `${K.btn('Trombinoscope PDF', 'data-act="pdf"', 's', 'picture_as_pdf')}${K.btn('Ajouter un membre du bureau', 'data-act="add"', 'p', 'person_add')}`
      : tab === 'membres' ? `${K.btn('Modèle CSV', 'data-act="model"', 's', 'description')}${K.btn('Exporter', 'data-act="export"', 's', 'download')}${K.btn('Importer CSV / XLSX', 'data-act="import"', 's', 'upload')}${K.btn('Ajouter un adhérent', 'data-act="member"', 'p', 'group_add')}` : '';
    const who = (m) => `<span class="flex items-center gap-3 min-w-0">${K.avatar(m.photo, m.name, 40)}<strong class="min-w-0">${e(m.name)}</strong></span>`;
    const lvl = (m) => e([m.filiere, m.niveau].filter(Boolean).join(' · ') || '-');
    const bureauTable = K.table(['Membre', 'CNE', 'Poste', 'Filière · niveau', 'Email', 'Mandat', ''], b.map((m) => [who(m), `<span class="font-mono text-label-md">${e(m.cne)}</span>`, `<span class="inline-block px-2 py-0.5 border-2 border-light-outline rounded bg-light-secondary-container font-label text-label-sm">${e(m.poste)}</span>`, lvl(m), `<span class="break-all">${e(m.email)}</span>`, `${e(m.year || '')}<br><span class="text-label-sm text-light-on-surface-variant">depuis ${e(N.dates.short(m.start))}</span>`, m.userId === u.id ? '<span class="font-label text-label-sm text-light-on-surface-variant">Vous</span>' : K.btn('Mettre fin', `data-act="rm" data-id="${e(m.id)}"`, 'smd', 'person_remove')]), 'Le bureau est vide.');
    const memberRow = (a) => [who(a), `<span class="font-mono text-label-md">${e(a.cne)}</span>`, lvl(a), e(a.fonction || 'Membre'), e(N.dates.short(a.date)), K.actions(`${K.btn('Fonction', `data-act="fn" data-id="${e(a.id)}" data-v="${e(a.fonction || '')}"`, 'sm', 'edit')}${K.btn('Retirer', `data-act="leave" data-id="${e(a.id)}"`, 'smd', 'person_remove')}`)];
    const body = tab === 'bureau' ? bureauTable
      : tab === 'membres' ? `<div class="flex flex-nowrap items-center gap-3"><div class="relative flex-1 sm:flex-none sm:w-96 min-w-0"><span class="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true">search</span><input type="search" data-q aria-label="Rechercher un adhérent" placeholder="Rechercher (nom, CNE, email)…" class="${cls.input} pl-9"></div><span data-count class="font-label text-label-md text-light-on-surface-variant whitespace-nowrap"></span></div><div data-members></div>`
      : K.table(['Membre', 'CNE', 'Poste', 'Année', 'Début', 'Fin'], hist.map((m) => [who(m), e(m.cne), e(m.poste), e(m.year || '-'), e(N.dates.short(m.start)), e(m.end ? N.dates.short(m.end) : '-')]), 'Aucun mandat terminé.');
    const root = K.mount(main, K.page('Bureau & adhérents', `${c.name} · ${b.length} membre(s) du bureau · ${c.memberCount} adhérent(s)`, right, K.tabs([['bureau', `Bureau (${b.length})`], ['membres', `Adhérents (${c.memberCount})`], ['historique', 'Historique des mandats']], tab) + body));
    root.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => ctx.go('bureau-club', { tab: t.dataset.tab })));
    if (tab === 'membres') {
      const box = root.querySelector('[data-members]');
      const draw = (q) => {
        const l = q ? members.filter((a) => `${a.name} ${a.cne} ${a.email}`.toLowerCase().includes(q)) : members;
        box.innerHTML = K.table(['Nom', 'CNE', 'Filière · niveau', 'Fonction', 'Adhésion', ''], l.map(memberRow), 'Aucun adhérent. Importez une liste ou ajoutez un adhérent par son CNE.');
        root.querySelector('[data-count]').textContent = `${l.length} / ${members.length}`;
      };
      root.querySelector('[data-q]').addEventListener('input', (ev) => draw(ev.target.value.trim().toLowerCase()));
      draw('');
    }
    K.on(root, {
      add: () => N.openDialog({ title: 'Ajouter un membre du bureau', icon: 'person_add', wide: true, description: STUDENT_HINT, submitLabel: 'Ajouter',
        fields: studentFields([comboField('Poste', 'poste', { placeholder: 'Choisir le poste…', searchPlaceholder: 'Rechercher un poste…', other: true, otherLabel: 'Autre poste (à saisir)…', otherPlaceholder: 'Ex. Responsable Design', options: POSTES.map((x) => ({ value: x, label: x })) }, true)], { photo: true }),
        async onSubmit(v) {
          const poste = v.poste === '__other__' ? (v.posteOther || '').trim() : (v.poste || '');
          if (!poste) return { error: 'Choisissez un poste, ou saisissez-en un avec « Autre poste ».' };
          if (poste.length > 50) return { error: 'Le poste doit faire 50 caractères au plus.' };
          let photoBlob = null;
          if (v.photo && v.photo.size) {
            if (!/^image\/(jpeg|png|webp)$/.test(v.photo.type) || v.photo.size > 5 * 1024 * 1024) return { error: 'Photo : image JPEG, PNG ou WebP de 5 Mo maximum.' };
            const meta = await N.files.put(v.photo, { kind: 'avatar', maxDim: 480 }); photoBlob = await N.files.blob(meta.id); N.files.remove(meta.id);
          }
          const r = await N.clubs.addBureauMember(u.clubId, { cne: v.cne, name: (v.name || '').trim(), email: v.email, filiere: comboVal(v, 'filiere'), niveau: comboVal(v, 'niveau'), poste, photoBlob }, u);
          if (!r.ok) return { error: r.error };
          N.toast(r.photoError ? 'Membre ajouté - la photo n\'a pas pu être enregistrée.' : 'Membre du bureau ajouté.', r.photoError ? 'error' : 'success'); ctx.refresh(); } }),
      rm: (el) => N.ui.ask({ title: 'Mettre fin au mandat ?', text: 'Le mandat est conservé dans l’historique ; la personne reste adhérente du club.', submit: 'Mettre fin', danger: true }, async () => { const r = await N.clubs.removeBureauMember(u.clubId, el.dataset.id, u); if (r.ok) { N.toast('Mandat terminé.', 'success'); ctx.refresh(); } return r; }),
      pdf: () => K.trombiClub(c),
      member: () => N.openDialog({ title: 'Ajouter un adhérent', icon: 'group_add', description: STUDENT_HINT, submitLabel: 'Ajouter', fields: studentFields([{ name: 'fonction', label: 'Fonction (optionnel)', type: 'text', half: true, maxlength: 60 }]), wide: true,
        async onSubmit(v) { const r = await N.adhesions.join(u.clubId, { cne: v.cne, name: (v.name || '').trim(), email: v.email, filiere: comboVal(v, 'filiere'), niveau: comboVal(v, 'niveau'), fonction: v.fonction }, u); if (!r.ok) return { error: r.error }; N.toast('Adhérent ajouté.', 'success'); ctx.refresh(); } }),
      leave: (el) => N.ui.ask({ title: 'Retirer cet adhérent ?', text: 'Son adhésion est terminée (conservée dans l’historique).', submit: 'Retirer', danger: true }, async () => { const r = await N.adhesions.leave(el.dataset.id, u); if (r.ok) { N.toast('Adhésion terminée.', 'success'); ctx.refresh(); } return r; }),
      fn: (el) => N.openDialog({ title: 'Fonction de l’adhérent', icon: 'edit', submitLabel: 'Enregistrer', fields: [{ name: 'fonction', label: 'Fonction', type: 'text', value: el.dataset.v, maxlength: 60 }], async onSubmit(v) { const r = await N.adhesions.update(el.dataset.id, { fonction: v.fonction }, u); if (!r.ok) return { error: r.error }; N.toast('Fonction mise à jour.', 'success'); ctx.refresh(); } }),
      model: () => N.export.csv('modele-adherents', MODEL),
      export: () => N.export.csv(`adherents-${c.id}`, [['CNE', 'Nom', 'Email', 'Filière', 'Niveau', 'Fonction', 'Adhésion']].concat(members.map((a) => [a.cne, a.name, a.email, a.filiere, a.niveau, a.fonction, a.date]))),
      import: () => pickSheet(async (rows) => { const r = await N.adhesions.importRows(u.clubId, rows, u); reportImport('Import des adhérents', `${r.added} adhérent(s) ajouté(s) dont ${r.created} nouvelle(s) fiche(s) étudiant`, r.errors); ctx.refresh(); }),
    });
  });

  /* ---------------- bilans-presences (liste + gestion d'une activité) ---------------- */
  N.views.register('bilans-presences', (main, ctx) => {
    const u = ctx.user;
    const rs = N.requests.list({ clubId: u.clubId, status: ['validated', 'archived'], sort: 'date-desc' });
    const today = N.dates.todayISO();
    const cur = ctx.params.id ? rs.find((r) => r.id === ctx.params.id) : null;
    if (cur) return activityManager(main, ctx, cur);
    const root = K.mount(main, K.page('Bilans & présences', 'Activités validées : pointage des étudiants, prix, documents et bilan', '', K.table(['Activité', 'Date', 'Statut', 'Présents identifiés', 'Participants réels', 'Bilan', ''], rs.map((r) => {
      const att = N.participation.list(r.id);
      const present = att.filter((a) => a.present).length;
      const past = r.date <= today;
      return [`<strong>${e(r.title)}</strong>`, e(r.endDate && r.endDate > r.date ? `${N.dates.short(r.date)} → ${N.dates.short(r.endDate)}` : N.dates.short(r.date)), N.ui.statusBadge(r.status, true), att.length ? `${present} / ${att.length}` : '-', r.bilan && r.bilan.submittedAt ? String(r.bilan.participants) : '-', r.status === 'archived' ? 'Déposé' : past ? '<span class="font-label text-label-md text-light-on-error-container">À déposer</span>' : 'Après l\'activité',
        `<div class="flex flex-wrap gap-2">${K.btn('Gérer', `data-act="open" data-id="${e(r.id)}"`, 'sm', 'fact_check')}${past && r.status === 'validated' ? K.btn('Déposer le bilan', `data-act="bilan" data-id="${e(r.id)}"`, 'sm', 'upload_file') : ''}</div>`];
    }), 'Aucune activité validée pour le moment.')));
    K.on(root, { open: (b) => ctx.go('bilans-presences', { id: b.dataset.id }), bilan: (b) => ctx.go('depot-bilan-photos', { id: b.dataset.id }) });
  });

  function activityManager(main, ctx, r) {
    const u = ctx.user, today = N.dates.todayISO();
    const tab = ['presences', 'prix', 'documents'].includes(ctx.params.tab) ? ctx.params.tab : 'presences';
    const past = r.date <= today;
    const locked = r.status === 'archived';
    const att = N.participation.list(r.id);
    const sum = N.stats.attendance({ requestId: r.id });
    const members = N.adhesions.list({ clubId: u.clubId, status: 'active' });
    const kp = K.kpis([['Étudiants pointés', String(att.length), 'registre nominatif (CNE)'], ['Présents', String(sum.present), Object.keys(sum.byNiveau).map((k) => `${k} : ${sum.byNiveau[k]}`).join(' · ') || 'aucun'], ['Absents', String(sum.absent), 'inscrits non présents'], ['Participants réels', r.bilan && r.bilan.submittedAt ? String(r.bilan.participants) : '-', r.bilan && r.bilan.submittedAt ? 'déclarés dans le bilan' : 'renseignés au dépôt du bilan']]);
    let body = '';
    if (tab === 'presences') {
      body = !past ? N.ui.emptyState('Le pointage est ouvert à partir du jour de l’activité.', 'schedule')
        : `<div class="flex flex-wrap items-center gap-3"><input type="search" data-q aria-label="Rechercher" placeholder="Rechercher (nom, CNE)…" class="${cls.input} max-w-xs">${locked ? '' : K.btn('Importer CSV / XLSX', 'data-act="import"', 's', 'upload') + K.btn('Pointer par CNE', 'data-act="byc"', 's', 'badge') + K.btn('Charger les adhérents', 'data-act="load"', 's', 'groups')}${K.btn('Exporter', 'data-act="export"', 's', 'download')}${K.btn('Modèle CSV', 'data-act="model"', 's', 'description')}</div><div data-att></div>`;
    } else if (tab === 'prix') {
      const pz = N.prizes.list({ requestId: r.id });
      body = (locked ? '' : `<div class="flex justify-end">${K.btn('Ajouter un prix', 'data-act="pz"', 'p', 'emoji_events')}</div>`) + K.table(['Rang', 'Prix', 'Lauréat', 'Montant', ''], pz.map((p) => [p.rank ? String(p.rank) : '-', `<strong>${e(p.title)}</strong>${p.description ? `<br><span class="text-light-on-surface-variant">${e(p.description)}</span>` : ''}`, e(p.winner || '-'), p.amount ? e(N.money(p.amount)) : '-', locked ? '' : K.actions(K.btn('Supprimer', `data-act="pzrm" data-id="${e(p.id)}"`, 'smd', 'delete'))]), 'Aucun prix décerné pour cette activité.');
    } else {
      const docs = N.documents.list({ requestId: r.id });
      body = `<div class="flex flex-col gap-1.5"><div class="flex items-center gap-3">${K.btn('Téléverser un document', 'data-act="up"', 'p', 'upload_file')}</div><p class="font-body text-[12px] leading-snug text-light-on-surface-variant">PDF, images ou Office · 10 Mo max · un nouveau dépôt du même type crée une nouvelle version.</p></div>` + K.docsList(docs, { remove: true }, 'Aucun document pour cette activité.');
    }
    const right = `${K.btn('Retour', 'data-act="back"', 's', 'arrow_back')}${r.status === 'validated' && past ? K.btn('Déposer le bilan', 'data-act="bilan"', 'p', 'upload_file') : ''}`;
    const lockBanner = locked ? `<div role="status" class="p-3 border-2 border-light-outline rounded bg-light-tertiary-container text-light-on-tertiary-container flex items-start gap-2"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">lock</span><p class="font-body text-body-md"><strong>Bilan clôturé.</strong> Les présences, les prix et le bilan sont verrouillés pour garantir la fiabilité des rapports. Pour une correction, demandez à la Responsable de la Vie Estudiantine de rouvrir le bilan.</p></div>` : '';
    const root = K.mount(main, K.page(r.title, `${K.when(r)} · ${K.where(r)}`, right, lockBanner + kp + K.tabs([['presences', 'Présences'], ['prix', 'Prix'], ['documents', 'Documents']], tab) + body));
    root.querySelectorAll('[data-tab]').forEach((t) => t.addEventListener('click', () => ctx.go('bilans-presences', { id: r.id, tab: t.dataset.tab })));
    if (tab === 'presences' && past) {
      const box = root.querySelector('[data-att]');
      const draw = (q) => {
        const l = q ? att.filter((a) => `${a.name} ${a.cne}`.toLowerCase().includes(q)) : att;
        box.innerHTML = K.table(['Nom', 'CNE', 'Filière', 'Niveau', 'Statut', ''], l.map((a) => [`<strong>${e(a.name)}</strong>`, e(a.cne || '-'), e(a.filiere || '-'), e(a.niveau || '-'), a.present ? '<span class="font-label text-label-md text-light-secondary">Présent</span>' : '<span class="font-label text-label-md text-light-on-error-container">Absent</span>', locked ? '' : K.actions(`${K.btn(a.present ? 'Marquer absent' : 'Marquer présent', `data-act="tg" data-id="${e(a.studentId)}" data-p="${a.present ? 0 : 1}"`, a.present ? 'warn' : 'ok', a.present ? 'person_off' : 'how_to_reg')}${K.btn('Retirer', `data-act="prm" data-id="${e(a.studentId)}"`, 'smd', 'delete')}`)]), 'Aucun étudiant pointé. Importez une liste, pointez par CNE ou chargez les adhérents du club.');
      };
      root.querySelector('[data-q]').addEventListener('input', (ev) => draw(ev.target.value.trim().toLowerCase()));
      draw('');
    }
    const after = async (p, msg) => { const res = await p; if (N.ui.report(res, msg)) ctx.refresh(); };
    K.on(root, {
      back: () => ctx.go('bilans-presences', {}),
      bilan: () => ctx.go('depot-bilan-photos', { id: r.id }),
      tg: (b) => after(N.participation.set(r.id, b.dataset.id, b.dataset.p === '1', u)),
      prm: (b) => after(N.participation.remove(r.id, b.dataset.id, u)),
      import: () => pickSheet(async (rows) => { const res = await N.participation.importRows(r.id, rows, u); if (!res.ok) { N.toast(res.error, 'error'); return; } reportImport('Import des présences', `${res.matched} étudiant(s) pointé(s)`, res.unmatched.map((x) => ({ line: x.line, cne: x.cne || x.email, error: 'étudiant inconnu du registre' }))); ctx.refresh(); }),
      byc: () => N.openDialog({ title: 'Pointer un étudiant', icon: 'badge', submitLabel: 'Pointer', fields: [{ name: 'cne', label: 'CNE', type: 'text', required: true, maxlength: 12 }, { name: 'p', label: 'Présent', type: 'checkbox', checked: true }],
        async onSubmit(v) { const res = await N.participation.importRows(r.id, [{ cne: v.cne, present: !!v.p }], u); if (!res.ok) return { error: res.error }; if (!res.matched) return { error: 'CNE inconnu du registre étudiant.' }; N.toast('Étudiant pointé.', 'success'); ctx.refresh(); } }),
      load: () => { const have = new Set(att.map((a) => a.studentId)); const rows = members.filter((m) => !have.has(m.studentId)).map((m) => ({ cne: m.cne, present: false })); if (!rows.length) { N.toast('Tous les adhérents sont déjà dans la liste.', 'info'); return; } after(N.participation.importRows(r.id, rows, u), `${rows.length} adhérent(s) ajouté(s) (absents par défaut) : pointez les présents.`); },
      export: () => N.export.csv(`presences-${r.id}`, [['CNE', 'Nom', 'Filière', 'Niveau', 'Présent']].concat(att.map((a) => [a.cne, a.name, a.filiere, a.niveau, a.present ? 'Oui' : 'Non']))),
      model: () => N.export.csv('modele-presences', [['CNE', 'Présent'], ['R130012345', 'Oui']]),
      pz: () => N.openDialog({ title: 'Ajouter un prix', icon: 'emoji_events', submitLabel: 'Ajouter', fields: [
        { name: 'title', label: 'Intitulé', type: 'text', required: true, minlength: 3, maxlength: 100 },
        { name: 'rank', label: 'Rang', type: 'number', half: true, min: 1 }, { name: 'amount', label: 'Montant (MAD)', type: 'number', half: true, min: 0 },
        { name: 'cne', label: 'CNE du lauréat (optionnel)', type: 'text', maxlength: 12 }, { name: 'description', label: 'Description', type: 'textarea', maxlength: 300 }],
      async onSubmit(v) { const res = await N.prizes.add(r.id, v, u); if (!res.ok) return { error: res.error }; N.toast('Prix ajouté.', 'success'); ctx.refresh(); } }),
      pzrm: (b) => N.ui.ask({ title: 'Supprimer ce prix ?', submit: 'Supprimer', danger: true }, async () => { const res = await N.prizes.remove(b.dataset.id, u); if (res.ok) { N.toast('Prix supprimé.', 'success'); ctx.refresh(); } return res; }),
      up: () => {
        const types = Object.keys(N.DOC_TYPES).filter((k) => k !== 'autorisation');
        N.openDialog({ title: 'Téléverser un document', icon: 'upload_file', submitLabel: 'Téléverser', description: 'Un nouveau dépôt du même type crée une nouvelle version ; les précédentes restent consultables.',
          fields: [{ name: 'type', label: 'Type de document', type: 'select', required: true, options: types.map((k) => ({ value: k, label: N.DOC_TYPES[k] })) },
            { name: 'file', label: 'Fichier', type: 'file', required: true, accept: '.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.xls,.xlsx,.ppt,.pptx', help: 'PDF, images, Word, Excel ou PowerPoint · 10 Mo maximum' }],
          async onSubmit(v) {
            const f = v.file; if (!f || !f.size) return { error: 'Choisissez un fichier.' };
            if (f.size > 10 * 1024 * 1024) return { error: 'Fichier trop volumineux (10 Mo max).' };
            const meta = await N.files.put(f, { kind: 'document' });
            const res = await N.documents.add(r.id, { type: v.type, name: f.name, fileId: meta.id, mime: meta.type, size: meta.size }, u);
            if (N7SL.store.serverMode) N.files.remove(meta.id);
            if (!res.ok) { N.files.remove(meta.id); return { error: res.error }; }
            N.toast(`Document déposé (version ${res.document.version}).`, 'success'); ctx.refresh();
          } });
      },
    });
  }

  /* ---------------- depot-bilan-photos ---------------- */
  N.views.register('depot-bilan-photos', (main, ctx) => {
    const u = ctx.user, today = N.dates.todayISO();
    const due = N.requests.list({ clubId: u.clubId, status: 'validated' }).filter((r) => r.date <= today);
    const cur = due.find((r) => r.id === ctx.params.id) || due[0];
    if (!cur) { K.mount(main, K.page('Déposer un bilan', 'Compte rendu et photos de l\'activité', '', N.ui.emptyState('Aucune activité validée en attente de bilan.', 'task_alt'))); return; }
    const att = cur.bilan && cur.bilan.attendance;
    const identified = N.participation.list(cur.id).filter((p) => p.present).length;
    const pre = cur.bilan || {};
    const photos = [];
    const root = K.mount(main, K.page('Déposer un bilan', 'Compte rendu et photos de l\'activité', '', `
      <form data-f="bilan" class="${cls.card} grid grid-cols-1 md:grid-cols-2 gap-4" novalidate>
        <div class="md:col-span-2">${field('Activité *', 'id', `<select name="id" class="${cls.input}">${due.map((r) => `<option value="${e(r.id)}" ${r.id === cur.id ? 'selected' : ''}>${e(r.title)} - ${e(N.dates.short(r.date))}</option>`).join('')}</select>`)}</div>
        ${field('Participants réels *', 'participants', `<input name="participants" type="number" min="0" value="${att ? att.count : (identified || '')}" class="${cls.input}" required>`)}
        ${field('Nombre d\'invités / intervenants', 'guests', `<input name="guests" type="number" min="0" value="0" class="${cls.input}">`)}
        ${field('Budget réel dépensé (MAD) *', 'budgetReal', `<input name="budgetReal" type="number" min="0" step="10" class="${cls.input}" required>`)}
        <p class="font-body text-body-md self-end">Budget prévu : ${e(N.money(cur.budget))}${identified ? ` · ${identified} présent(s) pointé(s) au registre` : ''} · <a href="#bilans-presences?id=${e(cur.id)}" class="underline">Gérer les présences et les prix</a></p>
        <div class="md:col-span-2">${field('Résumé * (30 caractères minimum)', 'summary', `<textarea name="summary" rows="4" maxlength="2000" class="${cls.input}">${e(pre.summary || '')}</textarea>`)}</div>
        ${field('Points forts', 'strengths', `<textarea name="strengths" rows="2" maxlength="800" class="${cls.input}"></textarea>`)}
        ${field('Difficultés rencontrées', 'difficulties', `<textarea name="difficulties" rows="2" maxlength="800" class="${cls.input}"></textarea>`)}
        <div class="md:col-span-2 flex flex-col gap-2"><span class="font-label text-label-md">Photos * (JPEG/PNG/WebP, 8 Mo max chacune)</span>
          <div class="flex flex-wrap items-center gap-3">${K.btn('Ajouter des photos', 'data-act="pick"', 's', 'add_a_photo')}<span data-err="photos" class="font-body text-label-sm text-light-on-error-container"></span></div>
          <div data-thumbs class="grid grid-cols-2 sm:grid-cols-4 gap-3"></div></div>
        <div class="md:col-span-2 flex justify-end gap-3">${K.btn('Annuler', 'data-act="cancel"', 's')}<button type="submit" class="${cls.p}">Déposer le bilan</button></div>
      </form>`));
    const f = root.querySelector('form');
    f.id.addEventListener('change', () => ctx.go('depot-bilan-photos', { id: f.id.value }));
    const thumbs = root.querySelector('[data-thumbs]');
    const draw = async () => {
      thumbs.innerHTML = '';
      for (const p of photos) {
        const url = await N.files.url(p.id); const d = document.createElement('div'); d.className = 'relative border-2 border-light-outline rounded overflow-hidden';
        d.innerHTML = `<img alt="${e(p.name)}" src="${e(url || '')}" class="w-full h-24 object-cover"><button type="button" data-rm="${e(p.id)}" aria-label="Retirer la photo" class="absolute top-1 right-1 bg-light-surface-container-lowest border-2 border-light-outline rounded px-1.5 font-label text-label-sm">✕</button>`;
        thumbs.appendChild(d);
      }
    };
    thumbs.addEventListener('click', (ev) => { const b = ev.target.closest('[data-rm]'); if (!b) return; const i = photos.findIndex((p) => p.id === b.dataset.rm); if (i >= 0) { N.files.remove(photos[i].id); photos.splice(i, 1); draw(); } });
    K.on(root, {
      cancel: () => ctx.go('bilans-presences', {}),
      pick: () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp'; inp.multiple = true;
        inp.addEventListener('change', async () => {
          for (const file of Array.from(inp.files)) {
            if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { N.toast(`« ${file.name} » : format non accepté.`, 'error'); continue; }
            if (file.size > 8 * 1024 * 1024) { N.toast(`« ${file.name} » dépasse 8 Mo.`, 'error'); continue; }
            if (photos.length >= 12) { N.toast('12 photos maximum.', 'error'); break; }
            photos.push(await N.files.put(file, { kind: 'photo' }));
          }
          root.querySelector('[data-err=photos]').textContent = ''; draw();
        });
        inp.click();
      },
    });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const sb = f.querySelector('button[type=submit]'); sb.disabled = true;
      const fd = Object.fromEntries(new FormData(f).entries());
      const r = await N.workflow.submitBilan(cur.id, u, { summary: fd.summary, strengths: fd.strengths, difficulties: fd.difficulties, participants: fd.participants, guests: fd.guests, budgetReal: fd.budgetReal, photos: photos.slice(), attendance: att || undefined });
      if (!r.ok) { sb.disabled = false; showErrors(root, r.errors); N.toast(r.error, 'error'); return; }
      N.toast('Bilan déposé. Activité archivée.', 'success'); ctx.go('bilans-presences', {});
    });
  });

  N.views.register('parametres', (main, ctx) => {
    K.profile(main, ctx);
    const u = ctx.user, c = club(u);
    if (!c) return;
    const root = main.firstElementChild;
    const sec = document.createElement('section');
    sec.className = `${cls.card} flex flex-col gap-4`;
    sec.innerHTML = `<h2 class="font-headline text-headline-sm">Profil du club</h2>
      <div class="flex flex-wrap items-center gap-4"><div data-logo class="w-20 h-20 border-2 border-light-outline rounded-md bg-light-surface-container flex items-center justify-center font-headline text-headline-md overflow-hidden">${e(c.short || '')}</div><div class="flex flex-wrap gap-2">${K.btn('Changer le logo', 'data-act="logo"', 'sm', 'add_photo_alternate')}${c.logo ? K.btn('Retirer', 'data-act="logo-rm"', 'sm', 'delete') : ''}</div></div>
      <div class="grid grid-cols-2 md:grid-cols-4 gap-3">${K.box('Club', c.name)}${K.box('Sigle', c.short || '-')}${K.box('Domaine', c.category || '-')}${K.box('Créé le', N.dates.short(c.createdAt))}</div>
      <form data-f="club" class="grid grid-cols-1 md:grid-cols-2 gap-4" novalidate>
        <label class="flex flex-col gap-1 font-label text-label-md">E-mail du club<input name="email" type="email" maxlength="100" value="${e(c.email || '')}" class="${cls.input}" placeholder="club@enset-media.ac.ma"></label>
        <label class="md:col-span-2 flex flex-col gap-1 font-label text-label-md">Description<textarea name="description" rows="3" maxlength="600" class="${cls.input}">${e(c.description || '')}</textarea></label>
        <div class="md:col-span-2 flex justify-end"><button type="submit" class="${cls.p}">Enregistrer le club</button></div></form>`;
    root.insertBefore(sec, root.children[2] || null);
    if (c.logo) N.files.url(c.logo).then((url) => { if (url) sec.querySelector('[data-logo]').innerHTML = `<img alt="Logo du club" src="${e(url)}" class="w-full h-full object-cover">`; });
    K.on(sec, {
      logo: () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp';
        inp.addEventListener('change', async () => {
          const f = inp.files[0]; if (!f) return;
          if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) { N.toast('Image JPEG/PNG/WebP de 5 Mo maximum.', 'error'); return; }
          const meta = await N.files.put(f, { kind: 'logo', maxDim: 400 });
          if (c.logo && !String(c.logo).startsWith('srv-')) N.files.remove(c.logo);
          if (N.ui.report(await N.clubs.update(c.id, { logo: meta.id }, u), 'Logo mis à jour.')) ctx.refresh();
        });
        inp.click();
      },
      'logo-rm': async () => { if (c.logo && !String(c.logo).startsWith('srv-')) N.files.remove(c.logo); if (N.ui.report(await N.clubs.update(c.id, { logo: null }, u), 'Logo retiré.')) ctx.refresh(); },
    });
    sec.querySelector('[data-f=club]').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const f = ev.target;
      if (N.ui.report(N.clubs.update(c.id, { email: f.email.value.trim(), description: f.description.value.trim() }, u), 'Club mis à jour.')) ctx.refresh();
    });
  });
})();
