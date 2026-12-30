/* Vie Étudiante — student register (Etudiant), Budget_ADE and audit journal views. */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const KIND = { aucun: 'Étudiant', membre: 'Membre de club', bureau: 'Bureau de club', ade: 'Bureau ADE' };
  const MODEL = [['CNE', 'Nom', 'Email', 'Filière', 'Niveau', 'Téléphone'], ['R130012345', 'Nom Prénom', 'nom.prenom@enset-media.ac.ma', 'Génie Informatique', '2ᵉ année', '+212 6 00 00 00 00']];
  const studentFields = (s) => [
    { name: 'cne', label: 'CNE', type: 'text', required: true, half: true, maxlength: 12, value: s ? s.cne : '', placeholder: 'R130012345' },
    { name: 'name', label: 'Nom complet', type: 'text', required: true, half: true, minlength: 3, maxlength: 80, value: s ? s.name : '' },
    { name: 'email', label: 'Email institutionnel', type: 'email', required: true, half: true, institutional: true, value: s ? s.email : '' },
    { name: 'phone', label: 'Téléphone', type: 'tel', half: true, maxlength: 20, value: s ? s.phone : '' },
    { name: 'filiere', label: 'Filière', type: 'select', required: true, half: true, options: N.FILIERES },
    { name: 'niveau', label: 'Niveau', type: 'select', required: true, half: true, options: N.NIVEAUX },
    { name: 'sexe', label: 'Sexe', type: 'select', half: true, options: [{ value: 'F', label: 'Féminin' }, { value: 'M', label: 'Masculin' }] },
    { name: 'birthDate', label: 'Date de naissance', type: 'date', half: true, value: s ? s.birthDate : '' },
    { name: 'cin', label: 'CIN', type: 'text', half: true, maxlength: 10, value: s ? s.cin : '' }];
  const setSel = (s) => { ['filiere', 'niveau', 'sexe'].forEach((k) => { const el = document.querySelector(`[data-n7sl-dialog] [name=${k}]`); if (el && s && s[k]) el.value = s[k]; }); };

  /* ---------------- registre-etudiants ---------------- */
  N.views.register('registre-etudiants', (main, ctx) => {
    const st = { q: '', filiere: '', niveau: '', kind: '', clubId: '' };
    const cnt = N.students.counts();
    const all = N.students.list();
    const kc = (k) => all.filter((s) => s.kind === k).length;
    const opts = (list, ph) => `<option value="">${e(ph)}</option>${list.map((o) => `<option value="${e(o.value || o)}">${e(o.label || o)}</option>`).join('')}`;
    const root = K.mount(main, K.page('Registre des étudiants', `${cnt.total} étudiants enregistrés`, `<div class="flex flex-wrap gap-2">${K.btn('Modèle CSV', 'data-act="model"', 's', 'description')}${K.btn('Importer CSV / XLSX', 'data-act="import"', 's', 'upload')}${K.btn('Exporter', 'data-act="export"', 's', 'download')}${K.btn('Nouvel étudiant', 'data-act="new"', 'p', 'person_add')}</div>`,
      K.kpis([['Étudiants', String(cnt.total), 'au registre'], ['Membres de clubs', String(kc('membre') + kc('bureau')), 'adhésions actives'], ['Bureaux de clubs', String(kc('bureau')), 'mandats en cours'], ['Bureau ADE', String(kc('ade')), 'mandats en cours']])
      + `<div class="flex flex-wrap items-center gap-3"><input type="search" data-q aria-label="Rechercher" placeholder="Nom, CNE, email…" class="${cls.input} max-w-xs"><select data-filiere aria-label="Filière" class="${cls.input} w-auto">${opts(N.FILIERES, 'Toutes les filières')}</select><select data-niveau aria-label="Niveau" class="${cls.input} w-auto">${opts(N.NIVEAUX, 'Tous les niveaux')}</select><select data-kind aria-label="Statut" class="${cls.input} w-auto">${opts(Object.keys(KIND).map((k) => ({ value: k, label: KIND[k] })), 'Tous les statuts')}</select><select data-club aria-label="Club" class="${cls.input} w-auto">${opts(N.clubs.list().map((c) => ({ value: c.id, label: c.name })), 'Tous les clubs')}</select><span data-count class="font-label text-label-md text-light-on-surface-variant"></span></div><div data-list></div>`));
    const view = () => N.students.list({ q: st.q, filiere: st.filiere, niveau: st.niveau, kind: st.kind, clubId: st.clubId });
    const draw = () => {
      const l = view();
      root.querySelector('[data-list]').innerHTML = K.table(['Nom', 'CNE', 'Filière', 'Niveau', 'Email', 'Statut', ''], l.map((s) => [`<strong>${e(s.name)}</strong>`, e(s.cne), e(s.filiere || '—'), e(s.niveau || '—'), e(s.email), `${e(KIND[s.kind])}${s.adePoste ? ` · ${e(s.adePoste)}` : ''}${s.clubs.length ? `<br><span class="text-label-sm text-light-on-surface-variant">${e(s.clubs.join(', '))}</span>` : ''}`, K.btn('Fiche', `data-act="open" data-id="${e(s.id)}"`, 'sm', 'badge')]), 'Aucun étudiant ne correspond.');
      root.querySelector('[data-count]').textContent = `${l.length} / ${all.length}`;
    };
    draw();
    root.querySelector('[data-q]').addEventListener('input', (ev) => { st.q = ev.target.value.trim(); draw(); });
    [['filiere', 'filiere'], ['niveau', 'niveau'], ['kind', 'kind'], ['club', 'clubId']].forEach(([a, k]) => root.querySelector(`[data-${a}]`).addEventListener('change', (ev) => { st[k] = ev.target.value; draw(); }));
    K.on(root, {
      open: (b) => ctx.go('details-etudiant', { id: b.dataset.id }),
      model: () => N.export.csv('modele-etudiants', MODEL),
      export: () => N.export.csv('registre-etudiants', [['CNE', 'Nom', 'Email', 'Filière', 'Niveau', 'Téléphone', 'Statut', 'Clubs']].concat(view().map((s) => [s.cne, s.name, s.email, s.filiere, s.niveau, s.phone, KIND[s.kind], s.clubs.join(' | ')]))),
      new: () => { N.openDialog({ title: 'Nouvel étudiant', icon: 'person_add', submitLabel: 'Enregistrer', fields: studentFields(null),
        async onSubmit(v) { const r = await N.students.create(v, ctx.user); if (!r.ok) return { error: r.error }; N.toast('Étudiant enregistré.', 'success'); ctx.refresh(); } }); },
      import: () => K.pickSheet(async (rows) => {
        let added = 0; const errors = [];
        for (let i = 0; i < rows.length; i += 1) { const x = rows[i]; const r = await N.students.create({ cne: x.cne, name: x.name, email: x.email, filiere: x.filiere, niveau: x.niveau }, ctx.user); if (r.ok) added += 1; else errors.push({ line: i + 1, cne: x.cne, error: r.error }); }
        K.reportImport('Import des étudiants', `${added} étudiant(s) enregistré(s)`, errors); ctx.refresh();
      }),
    });
  });

  /* ---------------- details-etudiant ---------------- */
  N.views.register('details-etudiant', (main, ctx) => {
    const s = N.students.get(ctx.params.id);
    if (!s) { K.mount(main, K.page('Étudiant introuvable', '', K.btn('Retour', 'data-act="b"', 's'), N.ui.emptyState('Cette fiche n\'existe pas.'))); K.on(main, { b: () => ctx.go('registre-etudiants', {}) }); return; }
    const m = N.students.memberships(s.id);
    const part = N.participation.forStudent(s.id);
    const root = K.mount(main, K.page(s.name, `${s.cne} · ${KIND[s.kind]}`, `<div class="flex flex-wrap gap-2">${K.btn('Retour', 'data-act="b"', 's', 'arrow_back')}${K.btn('Modifier', 'data-act="edit"', 's', 'edit')}${K.btn('Supprimer', 'data-act="del"', 'd', 'delete')}</div>`,
      `<section class="grid grid-cols-2 md:grid-cols-4 gap-3">${K.box('CNE', s.cne)}${K.box('Filière', s.filiere || '—')}${K.box('Niveau', s.niveau || '—')}${K.box('Année universitaire', s.annee || '—')}${K.box('Email', s.email)}${K.box('Téléphone', s.phone || '—')}${K.box('Compte', s.userId ? 'Oui' : 'Non')}${K.box('Présences', `${m.present} présent(s) · ${m.absent} absent(s)`)}</section>`
      + `<section><h2 class="font-headline text-headline-sm mb-2">Adhésions aux clubs</h2>${K.table(['Club', 'Fonction', 'Depuis', 'Fin', 'Statut'], m.clubs.map((a) => [`<strong>${e(a.clubName)}</strong>`, e(a.fonction || 'Membre'), e(N.dates.short(a.date)), e(a.endDate ? N.dates.short(a.endDate) : '—'), a.status === 'active' ? 'Active' : 'Terminée']), 'Aucune adhésion.')}</section>`
      + `<section><h2 class="font-headline text-headline-sm mb-2">Mandats</h2>${K.table(['Structure', 'Poste', 'Mandat'], m.bureau.map((b) => [e(b.clubName), e(b.poste), 'En cours']).concat(m.ade ? [['Bureau ADE', e(m.ade.poste), `${e(m.ade.year || '')} · depuis ${e(N.dates.short(m.ade.start))}`]] : []), 'Aucun mandat.')}</section>`
      + `<section><h2 class="font-headline text-headline-sm mb-2">Participations</h2>${K.table(['Activité', 'Statut'], part.map((p) => [e(p.title), p.present ? 'Présent' : 'Absent']), 'Aucune participation enregistrée.')}</section>`));
    K.on(root, {
      b: () => ctx.go('registre-etudiants', {}),
      edit: () => { N.openDialog({ title: 'Modifier la fiche', icon: 'edit', submitLabel: 'Enregistrer', fields: studentFields(s),
        async onSubmit(v) { const r = await N.students.update(s.id, v, ctx.user); if (!r.ok) return { error: r.error }; N.toast('Fiche mise à jour.', 'success'); ctx.refresh(); } }); setSel(s); },
      del: () => N.ui.ask({ title: 'Supprimer cet étudiant ?', text: 'Ses adhésions et ses pointages seront supprimés. Impossible s\'il possède un compte ou un mandat en cours.', submit: 'Supprimer', danger: true }, async () => { const r = await N.students.remove(s.id, ctx.user); if (r.ok) { N.toast('Fiche supprimée.', 'success'); ctx.go('registre-etudiants', {}); } return r; }),
    });
  });

  /* ---------------- budget-ade ---------------- */
  N.views.register('budget-ade', (main, ctx) => {
    const list = N.budget.list(), cur = N.budget.current(), env = N.stats.adeEnvelope();
    const fields = (b) => [
      { name: 'year', label: 'Année universitaire', type: 'text', required: true, half: true, pattern: '\\d{4}-\\d{4}', placeholder: '2026-2027', value: b ? b.year : '' },
      { name: 'semester', label: 'Semestre', type: 'select', half: true, options: ['S1', 'S2'] },
      { name: 'amount', label: 'Enveloppe (MAD)', type: 'number', required: true, half: true, min: 1, step: 100, value: b ? b.amount : '' },
      { name: 'from', label: 'Début de période', type: 'date', required: true, half: true, value: b ? b.from : '' },
      { name: 'to', label: 'Fin de période', type: 'date', required: true, half: true, after: 'from', error: 'La fin doit être après le début.', value: b ? b.to : '' }];
    const root = K.mount(main, K.page('Budget ADE', 'Enveloppe de subventions par semestre', K.btn('Nouvelle enveloppe', 'data-act="new"', 'p', 'add_circle'),
      K.kpis([['Enveloppe en cours', N.money(env.total), cur ? `${cur.semester || ''} ${cur.year}` : '—'], ['Engagé', N.money(env.used), `${env.total ? Math.round((env.used / env.total) * 100) : 0} %`], ['Restant', N.money(env.remaining)]])
      + K.table(['Année', 'Semestre', 'Période', 'Enveloppe', 'Engagé', 'Restant', ''], list.map((b) => { const u = N.budget.usage(b.id); return [`<strong>${e(b.year)}</strong>${cur && cur.id === b.id ? ' <span class="font-label text-label-sm">(en cours)</span>' : ''}`, e(b.semester || '—'), `${e(N.dates.short(b.from))} → ${e(N.dates.short(b.to))}`, e(N.money(b.amount)), e(N.money(u.used)), e(N.money(u.remaining)), `<div class="flex flex-wrap gap-2">${K.btn('Modifier', `data-act="edit" data-id="${e(b.id)}"`, 'sm', 'edit')}${K.btn('Supprimer', `data-act="del" data-id="${e(b.id)}"`, 'sm', 'delete')}</div>`]; }), 'Aucune enveloppe.')));
    const pick = (b) => { const sel = document.querySelector('[data-n7sl-dialog] [name=semester]'); if (sel) sel.value = (b && b.semester) || N.semesterOf(N.dates.todayISO()); };
    K.on(root, {
      new: () => { N.openDialog({ title: 'Nouvelle enveloppe', icon: 'savings', submitLabel: 'Créer', fields: fields(null), async onSubmit(v) { const r = await N.budget.create(v, ctx.user); if (!r.ok) return { error: r.error }; N.toast('Enveloppe créée.', 'success'); ctx.refresh(); } }); pick(null); },
      edit: (x) => { const b = list.find((y) => y.id === x.dataset.id); N.openDialog({ title: 'Modifier l\'enveloppe', icon: 'edit', submitLabel: 'Enregistrer', fields: fields(b), async onSubmit(v) { const r = await N.budget.update(b.id, v, ctx.user); if (!r.ok) return { error: r.error }; N.toast('Enveloppe mise à jour.', 'success'); ctx.refresh(); } }); pick(b); },
      del: (x) => N.ui.ask({ title: 'Supprimer cette enveloppe ?', text: 'Impossible si des subventions ont déjà été accordées sur la période.', submit: 'Supprimer', danger: true }, async () => { const r = await N.budget.remove(x.dataset.id, ctx.user); if (r.ok) { N.toast('Enveloppe supprimée.', 'success'); ctx.refresh(); } return r; }),
    });
  });

  /* ---------------- journal-audit ---------------- */
  const ACTIONS = { login: 'Connexions', user: 'Comptes', club: 'Clubs', ade: 'ADE', student: 'Étudiants', request: 'Dossiers', workflow: 'Circuit', booking: 'Réservations', room: 'Salles', budget: 'Budget', document: 'Documents', prize: 'Prix', attendance: 'Présences' };
  N.views.register('journal-audit', (main, ctx) => {
    const st = { q: '', action: '', from: '', to: '' };
    const kinds = N.journal.actions();
    const root = K.mount(main, K.page('Journal d\'audit', 'Traçabilité des actions sensibles', K.btn('Exporter CSV', 'data-act="csv"', 's', 'download'),
      `<div data-kpis></div><div class="flex flex-wrap items-center gap-3"><input type="search" data-q aria-label="Rechercher" placeholder="Rechercher (action, cible, auteur)…" class="${cls.input} max-w-xs"><select data-action aria-label="Type d'action" class="${cls.input} w-auto"><option value="">Toutes les actions</option>${kinds.map((k) => `<option value="${e(k)}">${e(ACTIONS[k] || k)}</option>`).join('')}</select><label class="flex items-center gap-2 font-label text-label-md">Du<input type="date" data-from class="${cls.input} w-auto"></label><label class="flex items-center gap-2 font-label text-label-md">Au<input type="date" data-to class="${cls.input} w-auto"></label><span data-count class="font-label text-label-md text-light-on-surface-variant"></span></div><div data-list></div>`));
    const view = () => N.journal.list({ q: st.q, action: st.action, from: st.from, to: st.to });
    const draw = () => {
      const l = view();
      root.querySelector('[data-kpis]').innerHTML = K.kpis([['Événements', String(N.journal.list({}).length), 'journalisés'], ['Échecs de connexion (24 h)', String(N.journal.failedLogins()), 'tentatives refusées'], ['Résultats', String(l.length), 'selon les filtres']]);
      root.querySelector('[data-count]').textContent = l.length > 300 ? 'affichage : 300 plus récents' : '';
      root.querySelector('[data-list]').innerHTML = K.table(['Date', 'Auteur', 'Action', 'Cible', 'Détail'], l.slice(0, 300).map((a) => [e(N.dates.ts(a.at)), e(a.byName), `<span class="font-mono text-label-sm">${e(a.action)}</span>`, e(a.target || '—'), e(a.detail || '')]), 'Aucun événement.');
    };
    draw();
    root.querySelector('[data-q]').addEventListener('input', (ev) => { st.q = ev.target.value.trim(); draw(); });
    root.querySelector('[data-action]').addEventListener('change', (ev) => { st.action = ev.target.value; draw(); });
    root.querySelector('[data-from]').addEventListener('change', (ev) => { st.from = ev.target.value; draw(); });
    root.querySelector('[data-to]').addEventListener('change', (ev) => { st.to = ev.target.value; draw(); });
    K.on(root, { csv: () => { const l = view(); if (!l.length) return N.toast('Rien à exporter.', 'error'); N.export.csv('journal-audit', [['Date', 'Auteur', 'Action', 'Cible', 'Détail']].concat(l.map((a) => [N.dates.ts(a.at), a.byName, a.action, a.target, a.detail]))); } });
  });
})();
