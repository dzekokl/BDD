/* ==========================================================================
   N7SL — api.js
   Pont entre le serveur PHP et le moteur du front (store.js).
   - adapt(snapshot)  : transforme l'instantané serveur (api/src/snapshot.php) en jeu de données du front ;
   - refresh()        : recharge l'instantané après chaque écriture ;
   - requests/workflow: écritures asynchrones qui portent les noms de l'ancienne version localStorage.
   Chargé AVANT store.js. Le serveur reste la source de vérité des règles (rôles, circuit, CSRF, salles).
   ========================================================================== */
(function (global) {
  'use strict';
  const N7SL = (global.N7SL = global.N7SL || {});
  const API = './api/public';
  const state = { csrf: (global.n7Snapshot && global.n7Snapshot.csrf) || null, byId: {}, ready: !!global.n7Snapshot };

  /* ------------------------------------------------------------- transport */
  async function call(path, opts) {
    opts = opts || {};
    const init = { credentials: 'same-origin', method: opts.method || (opts.body ? 'POST' : 'GET'), headers: {} };
    if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    if (init.method !== 'GET' && state.csrf) init.headers['X-CSRF-Token'] = state.csrf;
    let res;
    try { res = await fetch(`${API}/${path}`, init); } catch (e) { return { ok: false, error: 'Connexion au serveur impossible.' }; }
    if (res.status === 401) { global.location.replace('./auth.html'); return { ok: false, error: 'Session expirée.' }; }
    let data;
    try { data = await res.json(); } catch (e) { return { ok: false, error: `Réponse invalide du serveur (${res.status}).` }; }
    return data;
  }

  /* --------------------------------------------------------------- helpers */
  const pad = (n) => String(n).padStart(2, '0');
  const ms = (s) => (s ? Date.parse(String(s).replace(' ', 'T')) || 0 : 0);
  const hm = (t) => String(t || '').slice(0, 5);
  const uid = (idPersonne) => `db-${idPersonne}`;
  const refOf = (a) => a.reference || `ACT-${pad(a.id_activite).padStart(3, '0')}`;
  const POSTE = { 'Président': 'Président(e)', 'Vice-président': 'Vice-président(e)', 'Secrétaire général': 'Secrétaire général(e)', 'Trésorier': 'Trésorier(ère)' };
  const STATUS = {
    BROUILLON: 'draft', EN_ATTENTE_PARRAINS: 'pending_parrain', EN_ATTENTE_ADE: 'pending_ade',
    EN_ATTENTE_ADMINISTRATION: 'pending_direction', EN_ATTENTE_SG: 'pending_logistics',
    ACCEPTEE: 'validated', CLOTUREE: 'archived',
    REFUSEE_PARRAIN: 'refused', REFUSEE_ADE: 'refused', REFUSEE_ADMINISTRATION: 'refused', REFUSEE_SG: 'refused',
  };
  const STAGE = { AVIS_PARRAIN: 'parrain', VERIF_ADE: 'ade', VALIDATION_ADMINISTRATION: 'direction', VISA_SG: 'logistics', CREATION: null };

  function mapActivite(a, clubIdOf) {
    const id = refOf(a);
    const clubs = a.clubs || [];
    const init = clubs.find((c) => Number(c.est_initiateur) === 1) || clubs[0];
    const resa = a.salles || [];
    const confirmed = resa.find((r) => r.statut_reservation === 'CONFIRMEE');
    const wish = resa.find((r) => r.statut_reservation !== 'ANNULEE') || resa[0];
    const log = []; const approvals = {}; let note = '';
    (a.validations || []).forEach((v) => {
      const at = ms(v.date_decision); const by = uid(v.id_personne); const stage = STAGE[v.code_etape];
      if (v.code_etape === 'CREATION') { log.push({ at, by, action: v.nouveau_statut === 'BROUILLON' ? 'created' : 'submitted', stage: null, note: '' }); return; }
      if (v.decision === 'ACCEPTE') {
        log.push({ at, by, action: 'approved', stage, note: '' });
        if (v.code_etape === 'AVIS_PARRAIN' && v.id_club != null) approvals[String(v.id_club)] = { by, at, note: '' };
      } else if (v.decision === 'REFUSE') { log.push({ at, by, action: 'refused', stage, note: v.motif_refus || '' }); note = v.motif_refus || note; }
    });
    const status = STATUS[a.statut] || a.statut;
    const created = ms(a.date_creation + ' 12:00:00');
    return {
      id, dbId: Number(a.id_activite), organizer: a.organisateur_type || 'CLUB',
      clubId: init ? String(init.id_club) : 'ADE',
      clubIds: clubs.length ? clubs.map((c) => String(c.id_club)) : ['ADE'],
      parrainApprovals: approvals,
      title: a.titre, type: a.type || 'Autre',
      roomWishId: wish ? String(wish.id_salle) : null, roomId: confirmed ? String(confirmed.id_salle) : null, place: '',
      date: a.date_debut, endDate: a.date_fin, start: hm(a.heure_debut), end: hm(a.heure_fin),
      objectives: a.objectifs || '', audience: a.public_cible || '', speakers: a.intervenants || '',
      attendance: Number(a.nb_participants_prevus) || 0, budget: Number(a.budget_prevu) || 0, description: a.description || '',
      logistics: { needed: Number(a.logistique_requise) === 1, detail: a.logistique_detail || '' }, files: [],
      status, rawStatus: a.statut, returnTo: null, note: status === 'refused' ? note : '',
      createdBy: null, createdAt: created, updatedAt: log.length ? log[log.length - 1].at : created,
      ade: { subvention: Number(a.subvention_accordee) || 0, material: a.materiel_ade || '', note: '' },
      paper: { received: Number(a.recu_papier) === 1, posters: Number(a.nb_affiches) || 0, note: '' },
      signatures: { vd: null, sg: null }, bilan: null, log,
      documentId: a.id_document ? Number(a.id_document) : null,
    };
  }

  /* ------------------------------------------------------------ adaptation */
  function adapt(snap) {
    const me = snap.actor;
    const myId = uid(me.id_personne);
    const users = new Map(); const students = new Map();
    const addUser = (idp, nom, prenom, email, extra) => {
      const id = uid(idp);
      if (!users.has(id)) users.set(id, Object.assign({ id, name: `${prenom} ${nom}`, firstName: prenom, lastName: nom, email: email || '', role: 'x', initials: `${(prenom || '?')[0]}${(nom || '?')[0]}`, title: '', status: 'active', prefs: {}, clubIds: [] }, extra || {}));
      return users.get(id);
    };
    const meUser = addUser(me.id_personne, me.nom, me.prenom, me.email, { role: me.portal, wf: me.role_workflow, studentId: me.id_etudiant ? `st-${me.id_etudiant}` : null, clubId: me.clubs_diriges && me.clubs_diriges[0] ? String(me.clubs_diriges[0].id_club) : undefined });

    const clubs = (snap.clubs || []).map((c) => {
      const cid = String(c.id_club);
      const bureau = (c.bureau || []).map((b, i) => {
        const sid = `st-${b.id_etudiant}`;
        const u = addUser(b.id_personne, b.nom, b.prenom, b.email, { role: 'club', clubId: cid, studentId: sid });
        if (!students.has(sid)) students.set(sid, { id: sid, cne: b.cne, name: `${b.prenom} ${b.nom}`, firstName: b.prenom, lastName: b.nom, email: b.email, filiere: b.filiere || '', niveau: b.niveau || '', annee: b.annee_poste_club || '', phone: '', userId: u.id, createdAt: 0 });
        return { id: `${cid}-b${i}`, studentId: sid, poste: POSTE[b.poste] || b.poste, year: b.annee_poste_club, start: b.date_debut_poste, end: null, userId: u.id };
      });
      const parrainIds = (c.parrains || []).map((p) => { const u = addUser(p.id_personne, p.nom, p.prenom, p.email, { role: 'parrain', title: `${p.grade || ''} · ${p.departement || ''}`.trim() }); u.clubIds.push(cid); return u.id; });
      return { id: cid, name: c.nom_club, short: c.sigle, category: c.domaine || '', description: c.description || '', email: c.email || '', logo: null, createdAt: c.date_creation || '', parrainIds, bureau, bureauHistory: [], status: c.statut === 'ACTIF' ? 'active' : 'suspended', memberCount: Number(c.nb_membres) || 0 };
    });

    const todayISO = snap.today;
    const activeRow = (end) => !end || end >= todayISO;
    (snap.etudiants || []).forEach((e) => {
      const sid = `st-${e.id_etudiant}`;
      const hasAccount = Number(e.actif) === 1;
      const prev = students.get(sid) || {};
      students.set(sid, Object.assign({}, prev, { id: sid, dbId: Number(e.id_etudiant), cne: e.cne, name: `${e.prenom} ${e.nom}`, firstName: e.prenom, lastName: e.nom, email: e.email, filiere: e.filiere || '', niveau: e.niveau || '', annee: e.annee_universitaire || '', phone: e.telephone || '', sexe: e.sexe || '', cin: e.cin || '', birthDate: e.date_naissance || '', userId: hasAccount ? uid(e.id_personne) : null, createdAt: 0 }));
    });
    const adhesions = (snap.adhesions || []).map((a) => ({ id: `adh-${a.id_adhesion}`, clubId: String(a.id_club), studentId: `st-${a.id_etudiant}`, fonction: a.fonction, date: a.date_adhesion, endDate: a.date_fin, status: activeRow(a.date_fin) ? 'active' : 'ended' }));
    const adeAll = (snap.mandats_ade || []).map((m) => ({ id: `ade-${m.id_mandat_ade}`, dbId: Number(m.id_mandat_ade), studentId: `st-${m.id_etudiant}`, poste: m.poste, year: m.annee_universitaire, start: m.date_debut, end: m.date_fin, userId: null }));
    const rooms = (snap.salles || []).map((s) => ({ id: String(s.id_salle), code: s.code, name: s.nom_salle, capacity: Number(s.capacite), type: s.type_salle || '', label: `${s.nom_salle} (${s.capacite} places)`, building: s.batiment || '', equipment: s.equipements || '', available: Number(s.disponible) === 1 }));

    state.byId = {};
    const requests = (snap.activites || []).map((a) => {
      (a.validations || []).forEach((v) => addUser(v.id_personne, v.nom, v.prenom, ''));
      const r = mapActivite(a); state.byId[r.id] = r; return r;
    });
    const refByDb = {}; requests.forEach((r) => { refByDb[r.dbId] = r.id; });

    const bookings = (snap.reservations || []).map((r, i) => ({
      id: `bk-${r.id_activite}-${r.id_salle}-${i}`, roomId: String(r.id_salle), requestId: refByDb[r.id_activite] || `ACT-${r.id_activite}`,
      date: r.date_reservation, start: hm(r.heure_debut_res), end: hm(r.heure_fin_res),
      status: r.statut_reservation === 'CONFIRMEE' ? 'confirmed' : 'preBooked', reason: 'Réservé', createdBy: null, createdAt: 0,
    }));

    const notifications = (snap.notifications || []).map((n) => ({
      id: `n-${n.id_notification}`, to: [myId], text: n.message, requestId: n.id_activite ? (refByDb[n.id_activite] || null) : null,
      type: n.type, at: ms(n.date_creation), read: { [myId]: Number(n.lu) === 1 },
    }));

    return {
      schema: 2, server: true, seededAt: 0, seq: { act: 0 }, today: snap.today,
      users: Array.from(users.values()), students: Array.from(students.values()), clubs, adhesions, adeMembers: adeAll.filter((m) => activeRow(m.end)), adeHistory: adeAll.filter((m) => !activeRow(m.end)), adeProfile: {},
      budgets: (snap.budgets || []).map((b) => ({ id: `bud-${b.id_budget}`, dbId: Number(b.id_budget), year: b.annee_universitaire, semester: b.semestre, amount: Number(b.montant), from: b.date_debut, to: b.date_fin })), rooms, requests, participations: [], prizes: [], documents: [], bookings, notifications, audit: (snap.journal || []).map((j) => ({ id: `j-${j.id_journal}`, at: ms(j.date_evenement), by: j.auteur || '—', action: j.action, target: j.cible || '', detail: j.detail || '' })), resets: [],
    };
  }

  /* --------------------------------------------------------------- refresh */
  async function refresh() {
    const r = await call('snapshot.php');
    if (!r.ok) return r;
    state.csrf = r.snapshot.csrf || state.csrf;
    global.n7Snapshot = r.snapshot;
    if (N7SL.store && N7SL.store.replace) N7SL.store.replace(adapt(r.snapshot));
    return { ok: true };
  }

  /* ---------------------------------------------------------------- writes */
  const fail = (error, extra) => Object.assign({ ok: false, error }, extra || {});
  const toPayload = (data, clubId) => {
    const logi = data.logistics || {};
    const initiateur = Number(clubId);
    const clubs = Array.from(new Set([initiateur].concat((data.clubIds || []).map(Number)).filter(Boolean)));
    return {
      titre: data.title, type: data.type || 'Autre', description: data.description || '', objectifs: data.objectives || '',
      public_cible: data.audience || '', date_debut: data.date, date_fin: data.endDate || data.date,
      heure_debut: `${data.start || '09:00'}:00`, heure_fin: `${data.end || '18:00'}:00`,
      nb_participants_prevus: Number(data.attendance) || null, budget_prevu: Number(data.budget) || 0, intervenants: data.speakers || '',
      clubs, id_club_initiateur: initiateur, salles: data.roomWishId ? [Number(data.roomWishId)] : [],
      logistique_requise: logi.needed ? 1 : 0, logistique_detail: logi.needed ? (logi.detail || '') : null,
    };
  };
  const dbIdOf = (id) => { const r = state.byId[id]; return r ? r.dbId : 0; };

  const requests = {
    async create(clubId, data, user, opts) {
      opts = opts || {};
      const errors = N7SL.requests.validate(data);
      if (!opts.draft && Object.keys(errors).length) return fail('Le dossier est incomplet ou invalide.', { errors });
      if (opts.draft && (String(data.title || '').trim().length < 3 || !data.date)) return fail('Un brouillon doit au moins avoir un titre et une date.', { errors: { title: String(data.title || '').trim().length < 3 ? 'Titre requis.' : undefined, date: data.date ? undefined : 'Date requise.' } });
      const r = await call('activites.php', { body: Object.assign({ action: opts.draft ? 'save_draft' : 'submit' }, toPayload(data, clubId)) });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true, request: state.byId[Object.keys(state.byId).find((k) => state.byId[k].dbId === r.id_activite)] };
    },
    async update(id, patch, user) {
      const cur = state.byId[id];
      if (!cur) return fail('Dossier introuvable.');
      if (cur.status !== 'draft') return fail('Ce dossier n’est plus modifiable.');
      const merged = Object.assign({}, cur, patch, { logistics: patch.logistics || cur.logistics });
      const errors = N7SL.requests.validate(merged);
      const r = await call('activites.php', { body: Object.assign({ action: 'update_draft', id_activite: cur.dbId }, toPayload(merged, cur.clubId)) });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true, request: state.byId[id], errors };
    },
    async remove(id) {
      const r = await call('activites.php', { body: { action: 'delete_draft', id_activite: dbIdOf(id) } });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true };
    },
  };

  const workflow = {
    async submit(id) {
      const cur = state.byId[id];
      if (!cur) return fail('Dossier introuvable.');
      const errors = N7SL.requests.validate(cur);
      if (Object.keys(errors).length) return fail('Le dossier est incomplet ou invalide.', { errors });
      const r = await call('activites.php', { body: { action: 'submit_draft', id_activite: cur.dbId } });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true, request: state.byId[id] };
    },
    /** decide(id, user, {decision:'approve'|'refuse', note, clubId}) ; 'revise' n'existe plus dans le circuit. */
    async decide(id, user, opts) {
      const cur = state.byId[id];
      if (!cur) return fail('Dossier introuvable.');
      const decision = opts && opts.decision;
      if (decision === 'revise') return fail('Le circuit ne prévoit pas de demande de révision : acceptez ou refusez avec un motif.');
      if (!['approve', 'refuse'].includes(decision)) return fail('Décision inconnue.');
      const note = String((opts && opts.note) || '').trim();
      if (decision === 'refuse' && note.length < 10) return fail('Un motif de 10 caractères minimum est obligatoire.', { field: 'motif' });
      const body = { id_activite: cur.dbId, decision: decision === 'approve' ? 'ACCEPTE' : 'REFUSE', motif: note, subvention: Number((opts && opts.subvention) || 0), materiel: String((opts && opts.material) || '') };
      if (cur.status === 'pending_parrain') body.id_club = Number(opts.clubId);
      const r = await call('changer_statut.php', { body });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true, request: state.byId[id], nouveau_statut: r.nouveau_statut };
    },
  };

  const rooms = {
    /** decide(booking, 'confirmer'|'refuser'|'affecter'|'suggerer', {roomId, message, confirm}) — Administration (refus: ADE aussi) */
    async decide(booking, action, opts) {
      opts = opts || {};
      const cur = state.byId[booking.requestId];
      if (!cur) return fail('Dossier introuvable.');
      const body = { id_activite: cur.dbId, id_salle: Number(booking.roomId), date: booking.date, debut: `${booking.start}:00`, action };
      if (opts.roomId) body.id_salle_nouvelle = Number(opts.roomId);
      if (opts.message) body.message = opts.message;
      if (opts.confirm) body.confirmer = true;
      const r = await call('decider_reservation.php', { body });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true };
    },
  };

  const act = async (path, body) => { const r = await call(path, { body }); if (!r.ok) return fail(r.error, r.field ? { field: r.field } : undefined); await refresh(); return { ok: true, result: r }; };
  const roomBody = (d) => ({ nom_salle: d.name, type: d.type, capacite: Number(d.capacity), batiment: d.building || '', equipements: d.equipment || '', disponible: d.available !== false });
  rooms.create = (data) => act('gestion_salles.php', Object.assign({ action: 'creer' }, roomBody(data)));
  rooms.update = (id, patch) => { const cur = (N7SL.rooms.get(id)) || {}; return act('gestion_salles.php', Object.assign({ action: 'modifier', id_salle: Number(id) }, roomBody(Object.assign({}, cur, patch)))); };
  const budgetBody = (d) => ({ annee_universitaire: d.year, semestre: d.semester, montant: Number(d.amount), date_debut: d.from, date_fin: d.to });
  const budget = {
    create: (data) => act('budgets.php', Object.assign({ action: 'creer' }, budgetBody(data))),
    update: (id, patch) => { const cur = (N7SL.budget.list().find((b) => b.id === id)) || {}; return act('budgets.php', Object.assign({ action: 'modifier', id_budget: cur.dbId }, budgetBody(Object.assign({}, cur, patch)))); },
    remove: (id) => { const cur = (N7SL.budget.list().find((b) => b.id === id)) || {}; return act('budgets.php', { action: 'supprimer', id_budget: cur.dbId }); },
  };
  const notifications = {
    async markRead(user, id) { const n = id ? Number(String(id).replace('n-', '')) : 0; return act('notifications.php', n ? { id_notification: n } : {}); },
  };

  const dbNum = (x) => Number(String(x).replace(/^(st-|db-)/, ''));
  const splitName = (n) => { const t = String(n || '').trim().replace(/^(Pr\.|Dr\.|Mme|M\.)\s+/, '').split(/\s+/); return { prenom: t[0] || '', nom: t.slice(1).join(' ') }; };
  const studentBody = (d) => { const nm = splitName(d.name); return { cne: d.cne, prenom: nm.prenom, nom: nm.nom, email: d.email, telephone: d.phone || '', filiere: d.filiere || '', niveau: d.niveau || '', sexe: d.sexe || '', date_naissance: d.birthDate || '', cin: d.cin || '' }; };
  const students = {
    async create(data) { const r = await act('gestion_etudiants.php', Object.assign({ action: 'creer' }, studentBody(data))); return r.ok ? { ok: true, student: N7SL.students.byCne(data.cne) } : r; },
    update(id, patch) { const cur = N7SL.students.get(id) || {}; return act('gestion_etudiants.php', Object.assign({ action: 'modifier', id_etudiant: dbNum(id) }, studentBody(Object.assign({}, cur, patch)))); },
    remove: (id) => act('gestion_etudiants.php', { action: 'supprimer', id_etudiant: dbNum(id) }),
  };
  const clubs = {
    async create(data) {
      let presId = 0;
      if (data.presidentId || data.presidentCne) {
        let st = data.presidentId ? N7SL.students.get(data.presidentId) : N7SL.students.byCne(data.presidentCne);
        if (!st) {
          const c = await students.create({ cne: data.presidentCne, name: data.presidentName, email: data.presidentEmail, filiere: data.presidentFiliere, niveau: data.presidentNiveau });
          if (!c.ok) return c; st = c.student;
        }
        presId = dbNum(st.id);
      }
      const r = await act('gestion_clubs.php', { action: 'creer', nom_club: data.name, sigle: data.short, domaine: data.category, description: data.description, email: data.email, president_id_etudiant: presId, id_parrain_personne: data.parrainId ? dbNum(data.parrainId) : 0 });
      return r.ok ? { ok: true, club: N7SL.clubs.get(String(r.result.id_club)), temporaryPassword: r.result.mot_de_passe_provisoire } : r;
    },
    update(id, patch) { const cur = N7SL.clubs.get(id) || {}; const m = Object.assign({}, cur, patch); return act('gestion_clubs.php', { action: 'modifier', id_club: Number(id), nom_club: m.name, sigle: m.short, domaine: m.category, description: m.description, email: m.email, statut: m.status === 'suspended' ? 'SUSPENDU' : 'ACTIF' }); },
    remove: (id) => act('gestion_clubs.php', { action: 'supprimer', id_club: Number(id) }),
  };

  N7SL.api = { students, clubs, call, refresh, adapt, state, requests, workflow, rooms, budget, notifications, mapActivite };
}(window));
