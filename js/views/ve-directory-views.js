/* Vie Étudiante — directory & administration views. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const CATS = ['Technique', 'Culturel', 'Sportif', 'Social', 'Entrepreneuriat', 'Scientifique', 'Autre'];
  const FILIERES = N.FILIERES;
  const ADE_POSTES = ['Président(e)', 'Vice-président(e)', 'Secrétaire général(e)', 'Trésorier(ère)', 'Resp. Communication', 'Resp. Logistique', 'Resp. Événements', 'Membre'];
  const SEXES = [{ value: '', label: '—' }, { value: 'F', label: 'Féminin' }, { value: 'M', label: 'Masculin' }];
  const studentBlock = (hint) => `${F('CNE *', 'cne', inp('cne', 'text', '', 'required maxlength="12" placeholder="R130012345"'), hint)}${F('Nom complet (si CNE inconnu)', 'name', inp('name', 'text', '', 'maxlength="80"'))}${F('Email institutionnel (si CNE inconnu)', 'email', inp('email', 'email', '', 'placeholder="prenom.nom@enset-media.ac.ma"'))}${F('Filière', 'filiere', sel('filiere', FILIERES, '', '—'))}${F('Niveau', 'niveau', sel('niveau', ANNEES, '', '—'))}`;
  const ANNEES = N.NIVEAUX;

  const F = (label, name, ctrl, hint) => `<label class="flex flex-col gap-1 font-label text-label-md">${label}${ctrl}<span class="font-body text-label-sm text-light-on-surface-variant">${hint ? e(hint) : ''}</span><span data-err="${name}" class="font-body text-label-sm text-light-on-error-container min-h-[1em]"></span></label>`;
  const inp = (n, t, v, x) => `<input name="${n}" type="${t || 'text'}" value="${e(v == null ? '' : v)}" ${x || ''} class="${cls.input}">`;
  const sel = (n, list, cur, blank) => `<select name="${n}" class="${cls.input}">${blank ? `<option value="">${e(blank)}</option>` : ''}${list.map((o) => { const v = o.value || o, l = o.label || o; return `<option value="${e(v)}" ${v === cur ? 'selected' : ''}>${e(l)}</option>`; }).join('')}</select>`;
  const errs = (root, m) => { root.querySelectorAll('[data-err]').forEach((s) => { s.textContent = (m && m[s.dataset.err]) || ''; }); };
  const fail = (root, field, msg) => { errs(root, field ? { [field]: msg } : {}); N.toast(msg, 'error'); if (field) { const el = root.querySelector(`[name="${field}"]`); if (el) el.focus(); } };
  const EMAIL = /^[^@\s]+@(enset-media\.ac\.ma|enset\.ac\.ma)$/i;
  const checkEmail = (root, v) => { if (!EMAIL.test(String(v || '').trim())) { fail(root, 'email', 'Adresse institutionnelle requise (@enset-media.ac.ma).'); return false; } return true; };
  const need = (root, v, field, label, min) => { if (String(v || '').trim().length < (min || 1)) { fail(root, field, `${label} : ${min || 1} caractère(s) minimum.`); return false; } return true; };
  const showTemp = (title, email, pw, then) => N.openDialog({ title, icon: 'key', text: `Compte : ${email}. Mot de passe temporaire (à transmettre de façon sécurisée, affiché une seule fois) : ${pw}. L'utilisateur devra le changer à sa première connexion.`, fields: [], submitLabel: 'Copier et fermer', cancelLabel: 'Fermer', onSubmit() { try { navigator.clipboard.writeText(pw).catch(() => {}); } catch (x) { /* ignore */ } if (then) then(); } });
  const formShell = (title, sub, back, body) => K.page(title, sub, K.btn('Retour', `data-act="back" data-to="${back}"`, 's', 'arrow_back'), `<form data-f class="${cls.card} grid grid-cols-1 md:grid-cols-2 gap-4" novalidate>${body}<div class="md:col-span-2 flex justify-end gap-3">${K.btn('Annuler', `data-act="back" data-to="${back}"`, 's')}<button type="submit" class="${cls.p}">Enregistrer</button></div></form>`);
  const val = (root) => Object.fromEntries(new FormData(root.querySelector('form')).entries());
  const back = (root, ctx) => K.on(root, { back: (b) => ctx.go(b.dataset.to, {}) });

  /* ---------- clubs-ade-parrains ---------- */
  N.views.register('clubs-ade-parrains', (main, ctx) => {
    const st = { q: '', c: 'all' };
    const root = K.mount(main, K.page('Clubs, ADE & parrains', 'Annuaire des clubs de l\'établissement', `<div class="flex flex-wrap gap-2">${K.btn('Nouveau club', 'data-act="new"', 'p', 'add_circle')}${K.btn('Étudiants', 'data-act="stu"', 's', 'badge')}${K.btn('Bureau ADE', 'data-act="ade"', 's', 'groups')}${K.btn('Marraines & parrains', 'data-act="par"', 's', 'school')}</div>`,
      `<div class="flex flex-wrap items-center gap-3">${K.tabs([['all', 'Tous']].concat(CATS.map((c) => [c, c])), 'all')}<input type="search" data-q aria-label="Rechercher un club" placeholder="Rechercher un club…" class="${cls.input} max-w-xs"></div><div data-list></div>`));
    const draw = () => {
      const l = N.clubs.list().filter((c) => (st.c === 'all' || c.category === st.c) && (!st.q || c.name.toLowerCase().includes(st.q)));
      root.querySelector('[data-list]').innerHTML = K.table(['Club', 'Catégorie', 'Président(e)', 'Marraine / Parrain', 'Dossiers', 'Statut', ''], l.map((c) => { const pres = (c.bureau || []).find((b) => /Président/.test(b.poste)); return [`<strong>${e(c.name)}</strong>`, e(c.category), e(pres ? pres.name : '—'), e(N.clubs.parrains(c.id).map((p) => p.name).join(', ') || '—'), String(N.requests.list({ clubId: c.id }).length), c.status === 'suspended' ? 'Suspendu' : 'Actif', `<a class="underline font-label text-label-md" href="#details-club?id=${e(c.id)}">Détails</a>`]; }), 'Aucun club ne correspond.');
    };
    draw();
    root.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { st.c = b.dataset.tab; root.querySelectorAll('[data-tab]').forEach((t) => { const on = t === b; t.setAttribute('aria-selected', on); t.className = t.className.replace(/bg-light-secondary-container shadow-brutal-sm|bg-light-surface-container-lowest hover:bg-light-surface-container-low/, on ? 'bg-light-secondary-container shadow-brutal-sm' : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'); }); draw(); }));
    root.querySelector('[data-q]').addEventListener('input', (ev) => { st.q = ev.target.value.trim().toLowerCase(); draw(); });
    K.on(root, { stu: () => ctx.go('registre-etudiants', {}), new: () => ctx.go('nouveau-club', {}), ade: () => ctx.go('bureau-ade', {}), par: () => ctx.go('marraines-parrains', {}) });
  });

  /* ---------- details-club ---------- */
  N.views.register('details-club', (main, ctx) => {
    const c = N.clubs.get(ctx.params.id);
    if (!c) { K.mount(main, K.page('Club introuvable', '', K.btn('Retour', 'data-act="b"', 's'), N.ui.emptyState('Ce club n\'existe pas ou a été supprimé.'))); K.on(main, { b: () => ctx.go('clubs-ade-parrains', {}) }); return; }
    const rs = N.requests.list({ clubId: c.id, sort: 'date-desc' });
    const root = K.mount(main, K.page(c.name, `${c.category}${c.email ? ' · ' + c.email : ''}${c.status === 'suspended' ? ' · SUSPENDU' : ''}`, `<div class="flex flex-wrap gap-2">${K.btn('Retour', 'data-act="b"', 's', 'arrow_back')}${K.btn('Trombinoscope PDF', 'data-act="trombi"', 's', 'picture_as_pdf')}${K.btn('Modifier', 'data-act="edit"', 's', 'edit')}${K.btn(c.status === 'suspended' ? 'Réactiver' : 'Suspendre', 'data-act="susp"', 's', 'pause_circle')}${K.btn('Supprimer', 'data-act="del"', 'd', 'delete')}</div>`,
      `<section class="${cls.card}"><p class="font-body text-body-md">${e(c.description || '')}</p><p class="font-body text-body-md mt-2"><strong>Marraine / Parrain :</strong> ${e(N.clubs.parrains(c.id).map((p) => p.name).join(', ') || '—')} · <strong>Adhérents :</strong> ${c.memberCount || 0} · <strong>Créé le :</strong> ${e(N.dates.short(String(c.createdAt).slice(0, 10)))}</p></section>`
      + `<section><h2 class="font-headline text-headline-sm mb-2">Bureau (${(c.bureau || []).length}/7)</h2>${K.table(['Nom', 'CNE', 'Poste', 'Filière · niveau', 'Email', 'Mandat'], (c.bureau || []).map((b) => [e(b.name), e(b.cne), e(b.poste), e([b.filiere, b.niveau].filter(Boolean).join(' · ') || '—'), e(b.email), e(`${b.year || ''} · depuis ${N.dates.short(b.start)}`)]), 'Bureau vide.')}</section>`
      + `<section><div class="flex flex-wrap items-center justify-between gap-3 mb-2"><h2 class="font-headline text-headline-sm">Adhérents (${c.memberCount})</h2>${K.btn('Exporter', 'data-act="members-csv"', 'sm', 'download')}</div>${K.table(['Nom', 'CNE', 'Filière · niveau', 'Fonction', 'Adhésion'], N.adhesions.list({ clubId: c.id, status: 'active' }).map((a) => [e(a.name), e(a.cne), e([a.filiere, a.niveau].filter(Boolean).join(' · ') || '—'), e(a.fonction || 'Membre'), e(N.dates.short(a.date))]), 'Aucun adhérent enregistré.')}</section>`
      + (N.clubs.bureauHistory(c.id).length ? `<section><h2 class="font-headline text-headline-sm mb-2">Historique des mandats</h2>${K.table(['Nom', 'CNE', 'Poste', 'Année', 'Début', 'Fin'], N.clubs.bureauHistory(c.id).map((b) => [e(b.name), e(b.cne), e(b.poste), e(b.year || '—'), e(N.dates.short(b.start)), e(b.end ? N.dates.short(b.end) : '—')]), '')}</section>` : '')
      + `<section><h2 class="font-headline text-headline-sm mb-2">Activités (${rs.length})</h2>${K.table(['Date', 'Activité', 'Statut'], rs.map((r) => [e(N.dates.short(r.date)), e(r.title), N.ui.statusBadge(r.status, true)]), 'Aucune activité.')}</section>`));
    const me = ctx.user;
    K.on(root, {
      b: () => ctx.go('clubs-ade-parrains', {}),
      trombi: () => K.trombiClub(c),
      'members-csv': () => N.export.csv(`adherents-${c.id}`, [['CNE', 'Nom', 'Email', 'Filière', 'Niveau', 'Fonction', 'Adhésion']].concat(N.adhesions.list({ clubId: c.id, status: 'active' }).map((a) => [a.cne, a.name, a.email, a.filiere, a.niveau, a.fonction, a.date]))),
      edit: () => N.openDialog({ title: 'Modifier le club', icon: 'edit', submitLabel: 'Enregistrer', fields: [
        { name: 'name', label: 'Nom', type: 'text', required: true, minlength: 3, maxlength: 80, value: c.name },
        { name: 'category', label: 'Catégorie', type: 'select', options: CATS, value: c.category },
        { name: 'email', label: 'E-mail du club', type: 'email', maxlength: 100, value: c.email },
        { name: 'description', label: 'Description', type: 'textarea', rows: 3, maxlength: 400, value: c.description }],
      async onSubmit(v) { const r = await N.clubs.update(c.id, { name: v.name.trim(), category: v.category, email: v.email, description: v.description }, me); if (!r.ok) return { error: r.error }; N.toast('Club mis à jour.', 'success'); ctx.refresh(); } }),
      susp: () => N.ui.ask({ title: c.status === 'suspended' ? 'Réactiver ce club ?' : 'Suspendre ce club ?', text: c.status === 'suspended' ? '' : 'Un club suspendu ne peut plus déposer de demandes.', submit: 'Confirmer' }, async () => { const r = await N.clubs.update(c.id, { status: c.status === 'suspended' ? 'active' : 'suspended' }, me); if (r.ok) { N.toast('Statut modifié.', 'success'); ctx.refresh(); } return r; }),
      del: () => N.ui.ask({ title: 'Supprimer ce club ?', text: 'Action définitive. Impossible si des dossiers sont en cours.', submit: 'Supprimer', danger: true }, async () => { const r = await N.clubs.remove(c.id, me); if (r.ok) { N.toast('Club supprimé.', 'success'); ctx.go('clubs-ade-parrains', {}); } return r; }),
    });
  });

  /* ---------- nouveau-club ---------- */
  N.views.register('nouveau-club', (main, ctx) => {
    const par = N.users.list({ role: 'parrain' });
    const root = K.mount(main, formShell('Nouveau club', 'Création du club et du compte de son président', 'clubs-ade-parrains', `
      <div class="md:col-span-2">${F('Nom du club *', 'name', inp('name', 'text', '', 'maxlength="80" required'))}</div>
      ${F('Sigle', 'short', inp('short', 'text', '', 'maxlength="8"'))}${F('Catégorie *', 'category', sel('category', CATS, 'Technique'))}
      ${F('E-mail du club', 'clubEmail', inp('clubEmail', 'email', '', 'maxlength="100" placeholder="club@enset-media.ac.ma"'))}${F('Marraine / Parrain *', 'parrainId', sel('parrainId', par.map((p) => ({ value: p.id, label: p.name })), '', '— Choisir —'))}
      <div class="md:col-span-2">${F('Description', 'description', `<textarea name="description" rows="3" maxlength="400" class="${cls.input}"></textarea>`)}</div>
      <h3 class="md:col-span-2 font-label text-label-md uppercase pt-2">Président(e) du club (étudiant)</h3>
      ${F('CNE du/de la président(e) *', 'presidentCne', inp('presidentCne', 'text', '', 'required maxlength="12" placeholder="R130012345"'), 'Si le CNE existe déjà au registre, les autres champs sont ignorés.')}${F('Nom complet (si CNE inconnu)', 'presidentName', inp('presidentName', 'text', '', 'maxlength="80"'))}
      ${F('Email institutionnel (si CNE inconnu)', 'email', inp('email', 'email', '', 'placeholder="prenom.nom@enset-media.ac.ma"'))}${F('Filière', 'presidentFiliere', sel('presidentFiliere', FILIERES, '', '—'))}${F('Niveau', 'presidentNiveau', sel('presidentNiveau', ANNEES, '', '—'))}`));
    back(root, ctx);
    root.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const v = val(root);
      if (!need(root, v.name, 'name', 'Nom', 3) || !need(root, v.presidentCne, 'presidentCne', 'CNE du président', 8)) return;
      if (v.email && !checkEmail(root, v.email)) return;
      if (!v.parrainId) return fail(root, 'parrainId', 'Choisissez une marraine / un parrain.');
      const r = await N.clubs.create({ name: v.name.trim(), short: v.short, category: v.category, email: v.clubEmail, description: v.description, parrainId: v.parrainId, presidentCne: v.presidentCne, presidentName: v.presidentName.trim(), presidentEmail: v.email.trim(), presidentFiliere: v.presidentFiliere, presidentNiveau: v.presidentNiveau }, ctx.user);
      if (!r.ok) return fail(root, r.field, r.error);
      N.toast('Club créé.', 'success');
      const go = () => ctx.go('details-club', { id: r.club.id });
      const pres = r.club.bureau[0];
      if (r.temporaryPassword) showTemp('Compte du président créé', pres ? pres.email : '', r.temporaryPassword, go); else go();
    });
  });

  /* ---------- bureau-ade ---------- */
  N.views.register('bureau-ade', (main, ctx) => {
    const l = N.ade.list(), hist = N.ade.history();
    const root = K.mount(main, K.page('Bureau ADE', `${l.length} membres · mandat ${N.ade.profile().year || ''}`, `<div class="flex flex-wrap gap-2">${K.btn('Trombinoscope PDF', 'data-act="trombi"', 's', 'picture_as_pdf')}${K.btn('Ajouter un membre', 'data-act="add"', 'p', 'person_add')}</div>`,
      K.table(['Nom', 'CNE', 'Poste', 'Filière · niveau', 'Email', 'Mandat', 'Compte', ''], l.map((m) => [`<strong>${e(m.name)}</strong>`, e(m.cne), e(m.poste), e([m.filiere, m.niveau].filter(Boolean).join(' · ') || '—'), e(m.email), e(`${m.year || ''} · depuis ${N.dates.short(m.start)}`), m.userId ? 'Oui' : 'Non', K.btn('Mettre fin', `data-act="rm" data-id="${e(m.id)}"`, 'sm', 'person_remove')]), 'Aucun membre.')
      + (hist.length ? `<section><h2 class="font-headline text-headline-sm mb-2">Historique des mandats</h2>${K.table(['Nom', 'CNE', 'Poste', 'Année', 'Début', 'Fin'], hist.map((m) => [e(m.name), e(m.cne), e(m.poste), e(m.year || '—'), e(N.dates.short(m.start)), e(m.end ? N.dates.short(m.end) : '—')]), '')}</section>` : '')));
    K.on(root, { trombi: () => K.trombiAde(), add: () => ctx.go('ajouter-membre-ade', {}),
      rm: (b) => N.ui.ask({ title: 'Mettre fin à ce mandat ADE ?', text: 'Le mandat est conservé dans l\'historique.', submit: 'Mettre fin', danger: true }, async () => { const r = await N.ade.remove(b.dataset.id, ctx.user); if (r.ok) { N.toast('Mandat terminé.', 'success'); ctx.refresh(); } return r; }) });
  });

  N.views.register('ajouter-membre-ade', (main, ctx) => {
    const root = K.mount(main, formShell('Ajouter un membre ADE', 'Nouveau membre du Bureau de l\'Association des Étudiants', 'bureau-ade', `
      ${studentBlock('Si le CNE existe déjà au registre, les autres champs sont ignorés. Un étudiant membre d\'un club ne peut pas rejoindre l\'ADE.')}
      ${F('Poste *', 'poste', sel('poste', ADE_POSTES, 'Membre'))}${F('Année de mandat', 'year', inp('year', 'text', N.acadYear(N.dates.todayISO()), 'maxlength="9" pattern="\\d{4}-\\d{4}"'))}
      ${F('Téléphone', 'phone', inp('phone', 'tel', '', 'pattern="[0-9 +]{8,16}"'))}
      ${N.store.serverMode ? '' : '<label class="md:col-span-2 flex items-center gap-3 font-body text-body-md"><input type="checkbox" name="invite"> Créer un compte de connexion au portail ADE</label>'}`));
    back(root, ctx);
    root.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const v = val(root);
      if (!need(root, v.cne, 'cne', 'CNE', 8)) return;
      if (v.email && !checkEmail(root, v.email)) return;
      const r = await N.ade.add({ cne: v.cne, name: v.name.trim(), email: v.email.trim(), poste: v.poste, filiere: v.filiere, niveau: v.niveau, year: v.year, phone: v.phone, invite: !!v.invite }, ctx.user);
      if (!r.ok) return fail(root, r.field, r.error);
      N.toast('Membre ajouté au bureau ADE.', 'success');
      const go = () => ctx.go('bureau-ade', {});
      if (r.temporaryPassword) showTemp('Compte ADE créé', r.member.email, r.temporaryPassword, go); else go();
    });
  });

  /* ---------- marraines-parrains ---------- */
  N.views.register('marraines-parrains', (main, ctx) => {
    const l = N.users.list({ role: 'parrain' });
    const root = K.mount(main, K.page('Marraines & parrains', `${l.length} enseignants référents`, K.btn('Ajouter', 'data-act="add"', 'p', 'person_add'),
      K.table(['Nom', 'Grade / département', 'Bureau', 'Email', 'Clubs encadrés', 'Statut'], l.map((p) => [`<strong>${e(p.name)}</strong>`, e([p.grade, p.dept].filter(Boolean).join(' · ') || '—'), e(p.office || '—'), e(p.email), e(N.clubs.forParrain(p.id).map((c) => c.name).join(', ') || '—'), p.status === 'active' ? 'Actif' : 'Suspendu']), 'Aucun parrain.')));
    K.on(root, { add: () => ctx.go('ajouter-parrain-marraine', {}) });
  });

  N.views.register('ajouter-parrain-marraine', (main, ctx) => {
    const clubs = N.clubs.list();
    const root = K.mount(main, formShell('Ajouter une marraine / un parrain', 'Enseignant référent d\'un ou plusieurs clubs', 'marraines-parrains', `
      ${F('Nom complet *', 'name', inp('name', 'text', '', 'required maxlength="80" placeholder="Pr. Prénom Nom"'))}${F('Email institutionnel *', 'email', inp('email', 'email', '', 'required'))}
      ${F('Grade', 'grade', sel('grade', ['Professeur', 'Professeur Habilité', 'Professeur Assistant', 'Enseignant'], 'Professeur'))}${F('Département', 'dept', inp('dept', 'text', '', 'maxlength="60"'))}${F('Bureau', 'office', inp('office', 'text', '', 'maxlength="30"'))}${F('Téléphone', 'phone', inp('phone', 'tel', '', 'pattern="[0-9 +]{8,16}"'))}
      <fieldset class="md:col-span-2"><legend class="font-label text-label-md mb-1">Clubs encadrés</legend><div class="grid grid-cols-1 sm:grid-cols-2 gap-1">${clubs.map((c) => `<label class="flex items-center gap-2 font-body text-body-md"><input type="checkbox" name="club" value="${e(c.id)}"> ${e(c.name)}</label>`).join('')}</div></fieldset>`));
    back(root, ctx);
    root.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const v = val(root);
      if (!need(root, v.name, 'name', 'Nom', 3) || !checkEmail(root, v.email)) return;
      const ids = Array.from(root.querySelectorAll('[name=club]:checked')).map((x) => x.value);
      const r = await N.users.create({ name: v.name.trim(), email: v.email.trim(), role: 'parrain', title: `${v.grade || 'Enseignant'} · ${v.dept || 'ENSET'}`, grade: v.grade, dept: v.dept, office: v.office, phone: v.phone, clubIds: ids }, ctx.user);
      if (!r.ok) return fail(root, null, r.error);
      N.toast('Compte créé.', 'success'); showTemp('Compte créé', v.email.trim(), r.temporaryPassword, () => ctx.go('marraines-parrains', {}));
    });
  });

  /* ---------- administration ---------- */
  const ROLES = Object.entries(N.ROLES).map(([k, v]) => ({ value: k, label: v.label }));
  N.views.register('administration-comptes', (main, ctx) => {
    const me = ctx.user; const st = { q: '', role: '', status: '' };
    const root = K.mount(main, K.page('Administration des comptes', 'Gestion des accès aux portails', `<div class="flex flex-wrap gap-2">${K.btn('Exporter CSV', 'data-act="csv"', 's', 'download')}${K.btn('Nouveau compte', 'data-act="new"', 'p', 'person_add')}</div>`,
      `<section class="${cls.card} flex flex-col gap-4"><div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center"><div class="relative sm:col-span-2 lg:col-span-6"><span class="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-light-on-surface-variant pointer-events-none" aria-hidden="true">search</span><input type="search" data-q aria-label="Rechercher" placeholder="Rechercher un compte…" class="${cls.input} !pl-10"></div><div class="lg:col-span-3">${K.combo({ name: 'c_role', placeholder: 'Tous les rôles', options: [{ value: '', label: 'Tous les rôles' }].concat(ROLES.map((r) => ({ value: r.value, label: r.label }))) })}</div><div class="lg:col-span-3">${K.combo({ name: 'c_status', placeholder: 'Tous les statuts', options: [{ value: '', label: 'Tous les statuts' }, { value: 'active', label: 'Actifs' }, { value: 'suspended', label: 'Suspendus' }] })}</div></div><div data-list></div></section>`));
    const view = () => N.users.list({ q: st.q, role: st.role || undefined, status: st.status || undefined });
    const draw = () => { root.querySelector('[data-list]').innerHTML = K.table(['Compte', 'Rôle', 'Statut', 'Dernière connexion', ''], view().map((u) => [`<div class="flex items-center gap-3 min-w-0">${K.avatar(u.hasPhoto ? u.id : null, u.name, 36)}<div class="min-w-0"><strong class="block truncate">${e(u.name)}</strong><span class="block text-label-sm text-light-on-surface-variant truncate">${e(u.email)}</span></div></div>`, `<span class="whitespace-nowrap">${e(N.ROLES[u.role].label)}</span>`, `<span class="px-2 py-0.5 border-2 border-light-outline rounded-sm font-label text-label-sm whitespace-nowrap ${u.status === 'active' ? 'bg-light-secondary-container' : 'bg-light-error-container'}">${u.status === 'active' ? 'Actif' : 'Suspendu'}</span>`, u.lastLogin ? `<span class="whitespace-nowrap">${e(N.dates.ts(u.lastLogin))}</span>` : 'Jamais', K.actions(K.btn('Modifier ' + u.name, `data-act="edit" data-id="${e(u.id)}"`, 'ic', 'edit') + K.btn('Réinitialiser le mot de passe', `data-act="pw" data-id="${e(u.id)}"`, 'ic', 'key') + (u.id === me.id ? '' : K.btn(u.status === 'active' ? 'Suspendre le compte' : 'Réactiver le compte', `data-act="tg" data-id="${e(u.id)}"`, 'ic', u.status === 'active' ? 'pause_circle' : 'play_circle') + K.btn('Supprimer ' + u.name, `data-act="del" data-id="${e(u.id)}"`, 'icd', 'delete')))]), 'Aucun compte.'); };
    draw();
    root.querySelector('[data-q]').addEventListener('input', (ev) => { st.q = ev.target.value.trim(); draw(); });
    root.querySelector('.n7-combo[data-name="c_role"]').addEventListener('change', (ev) => { st.role = K.comboVal(ev.currentTarget)[0] || ''; draw(); });
    root.querySelector('.n7-combo[data-name="c_status"]').addEventListener('change', (ev) => { st.status = K.comboVal(ev.currentTarget)[0] || ''; draw(); });
    K.on(root, {
      new: () => ctx.go('administration-nouveau-compte', {}),
      edit: (b) => ctx.go('administration-modifier-compte', { id: b.dataset.id }),
      csv: () => N.export.csv('comptes', [['Nom', 'Email', 'Rôle', 'Statut', 'Fonction']].concat(view().map((u) => [u.name, u.email, N.ROLES[u.role].label, u.status, u.title]))),
      pw: (b) => { const u = N.users.get(b.dataset.id); N.ui.ask({ title: 'Réinitialiser le mot de passe ?', text: `${u.name} devra choisir un nouveau mot de passe à sa prochaine connexion.`, submit: 'Réinitialiser' }, async () => { const r = await N.users.resetPassword(u.id, me); if (r.ok) setTimeout(() => showTemp('Mot de passe temporaire', u.email, r.temporaryPassword), 50); return r; }); },
      tg: async (b) => { const u = N.users.get(b.dataset.id); const r = await N.users.update(u.id, { status: u.status === 'active' ? 'suspended' : 'active' }, me); if (N.ui.report(r, 'Statut modifié.')) draw(); },
      del: (b) => { const u = N.users.get(b.dataset.id); N.ui.ask({ title: `Supprimer ${u.name} ?`, text: 'Action définitive.', submit: 'Supprimer', danger: true }, async () => { const r = await N.users.remove(u.id, me); if (r.ok) { N.toast('Compte supprimé.', 'success'); draw(); } return r; }); },
    });
  });

  /** students-only roles must point at a register entry (CNE). returns studentId | undefined | false (error shown) */
  const studentLink = (root, v) => {
    if (!(N.store.serverMode ? ['club'] : ['club', 'ade']).includes(v.role)) return undefined;
    if (!String(v.cne || '').trim()) { fail(root, 'cne', 'Le CNE de l\'étudiant est obligatoire pour ce rôle.'); return false; }
    const st = N.students.byCne(v.cne);
    if (!st) { fail(root, 'cne', 'CNE inconnu : créez d\'abord l\'étudiant dans le registre.'); return false; }
    return st.id;
  };
  const accountFields = (u) => {
    const clubs = N.clubs.list();
    const st = u && u.studentId ? N.students.get(u.studentId) : null;
    return `${F('CNE de l\'étudiant (rôles Bureau de club / ADE)', 'cne', inp('cne', 'text', st ? st.cne : '', 'maxlength="12"'), 'L\'étudiant doit exister au registre.')}${F('Nom complet *', 'name', inp('name', 'text', u && u.name, 'required maxlength="80"'))}${F('Email institutionnel *', 'email', inp('email', 'email', u && u.email, 'required'))}
      ${F('Rôle *', 'role', sel('role', ROLES, u ? u.role : 'club'))}${F('Fonction', 'title', inp('title', 'text', u && u.title, 'maxlength="80"'))}${F('Service (personnel)', 'service', inp('service', 'text', u && u.service, 'maxlength="60"'))}${F('Bureau', 'office', inp('office', 'text', u && u.office, 'maxlength="30"'))}${F('Téléphone', 'phone', inp('phone', 'tel', u && u.phone, 'pattern="[0-9 +]{8,16}"'))}
      ${F('Club (rôle « Bureau de club »)', 'clubId', sel('clubId', clubs.map((c) => ({ value: c.id, label: c.name })), u && u.clubId, '— Aucun —'))}${F('Statut', 'status', sel('status', [{ value: 'active', label: 'Actif' }, { value: 'suspended', label: 'Suspendu' }], u ? u.status : 'active'))}`;
  };
  N.views.register('administration-nouveau-compte', (main, ctx) => {
    const root = K.mount(main, formShell('Nouveau compte', 'Création d\'un accès à un portail', 'administration-comptes', accountFields(null)));
    back(root, ctx);
    root.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const v = val(root);
      if (!need(root, v.name, 'name', 'Nom', 3) || !checkEmail(root, v.email)) return;
      if (v.role === 'club' && !v.clubId) return fail(root, 'clubId', 'Choisissez le club de ce compte.');
      const link = studentLink(root, v); if (link === false) return;
      const r = await N.users.create({ name: v.name.trim(), email: v.email.trim(), role: v.role, title: v.title, clubId: v.role === 'club' ? v.clubId : undefined, status: v.status, studentId: link, service: v.service, office: v.office, phone: v.phone }, ctx.user);
      if (!r.ok) return fail(root, null, r.error);
      N.toast('Compte créé.', 'success'); showTemp('Compte créé', v.email.trim(), r.temporaryPassword, () => ctx.go('administration-comptes', {}));
    });
  });
  N.views.register('administration-modifier-compte', (main, ctx) => {
    const u = N.users.get(ctx.params.id);
    if (!u) { K.mount(main, K.page('Compte introuvable', '', K.btn('Retour', 'data-act="b"', 's'), N.ui.emptyState('Ce compte n\'existe pas.'))); K.on(main, { b: () => ctx.go('administration-comptes', {}) }); return; }
    const root = K.mount(main, formShell('Modifier le compte', u.email, 'administration-comptes', accountFields(u)));
    back(root, ctx);
    root.querySelector('form').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const v = val(root);
      if (!need(root, v.name, 'name', 'Nom', 3) || !checkEmail(root, v.email)) return;
      if (v.role === 'club' && !v.clubId) return fail(root, 'clubId', 'Choisissez le club de ce compte.');
      const link = studentLink(root, v); if (link === false) return;
      const r = await N.users.update(u.id, { name: v.name.trim(), email: v.email.trim(), role: v.role, title: v.title, clubId: v.role === 'club' ? v.clubId : undefined, status: v.status, studentId: link || null, service: v.service, office: v.office, phone: v.phone }, ctx.user);
      if (!r.ok) return fail(root, null, r.error);
      N.toast('Compte mis à jour.', 'success'); ctx.go('administration-comptes', {});
    });
  });

  N.views.register('parametres', (main, ctx) => K.profile(main, ctx));
})();
