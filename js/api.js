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
    if (opts.form) { init.method = 'POST'; init.body = opts.form; }
    else if (opts.body) { init.headers['Content-Type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
    if (init.method !== 'GET' && state.csrf) init.headers['X-CSRF-Token'] = state.csrf;
    let res;
    try { res = await fetch(`${API}/${path}`, init); } catch (e) { return { ok: false, error: 'Connexion au serveur impossible : vérifiez votre réseau puis réessayez.' }; }
    if (res.status === 401) { global.location.replace(`./auth.html?expired=1&next=${encodeURIComponent((global.location.pathname.split('/').pop() || '') + (global.location.hash || ''))}`); return { ok: false, error: 'Session expirée.' }; }
    let data;
    try { data = await res.json(); } catch (e) { return { ok: false, error: httpMessage(res.status) }; }
    if (data && data.ok === false && !data.error) data.error = httpMessage(res.status);
    return data;
  }
  /** Message clair selon le code HTTP quand le serveur ne renvoie pas de JSON exploitable. */
  function httpMessage(status) {
    if (status === 403) return 'Accès refusé : votre rôle ne permet pas cette action.';
    if (status === 404) return 'Le service demandé est introuvable. Rechargez la page ; si le problème persiste, prévenez l’administrateur.';
    if (status === 413) return 'Fichier trop volumineux pour le serveur.';
    if (status === 429) return 'Trop de demandes : patientez quelques instants.';
    if (status >= 500) return 'Le serveur a rencontré une erreur. Réessayez dans un instant ; si elle persiste, prévenez l’administrateur.';
    return `Réponse inattendue du serveur (${status}).`;
  }

  /* --------------------------------------------------------------- helpers */
  const pad = (n) => String(n).padStart(2, '0');
  const ms = (s) => (s ? Date.parse(String(s).replace(' ', 'T')) || 0 : 0);
  const hm = (t) => String(t || '').slice(0, 5);
  const uid = (idPersonne) => `db-${idPersonne}`;
  const refOf = (a) => a.reference || `ACT-${pad(a.id_activite).padStart(3, '0')}`;
  const POSTE = { 'Président': 'Président(e)', 'Vice-président': 'Vice-président(e)', 'Secrétaire général': 'Secrétaire général(e)', 'Trésorier': 'Trésorier(ère)' };
  const STATUS = {
    BROUILLON: 'draft', EN_ATTENTE_PARRAINS: 'pending_parrain', EN_ATTENTE_ADE: 'pending_ade', EN_ATTENTE_RESPONSABLE: 'pending_ve',
    EN_ATTENTE_ADMINISTRATION: 'pending_direction', EN_ATTENTE_SG: 'pending_logistics',
    ACCEPTEE: 'validated', CLOTUREE: 'archived',
    REFUSEE_PARRAIN: 'refused', REFUSEE_ADE: 'refused', REFUSEE_RESPONSABLE: 'refused', REFUSEE_ADMINISTRATION: 'refused', REFUSEE_SG: 'refused',
  };
  const STAGE = { AVIS_PARRAIN: 'parrain', VERIF_ADE: 'ade', CONTROLE_RESPONSABLE: 've', VALIDATION_ADMINISTRATION: 'direction', VISA_SG: 'logistics', CREATION: null };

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
    const collab = {}; clubs.forEach((c) => { collab[String(c.id_club)] = { reponse: c.reponse || 'ACCEPTEE', motif: c.motif_reponse || '' }; });
    return {
      id, dbId: Number(a.id_activite), organizer: a.organisateur_type || 'CLUB',
      clubId: init ? String(init.id_club) : 'ADE',
      clubIds: clubs.length ? clubs.filter((c) => (c.reponse || 'ACCEPTEE') !== 'REFUSEE').map((c) => String(c.id_club)) : ['ADE'],
      collab, invitedIds: clubs.filter((c) => c.reponse === 'EN_ATTENTE').map((c) => String(c.id_club)), refusedIds: clubs.filter((c) => c.reponse === 'REFUSEE').map((c) => String(c.id_club)),
      parrainApprovals: approvals,
      title: a.titre, type: a.type || 'Autre',
      roomWishId: wish ? String(wish.id_salle) : null, roomId: confirmed ? String(confirmed.id_salle) : null, place: a.lieu_autre || '',
      date: a.date_debut, endDate: a.date_fin, start: hm(a.heure_debut), end: hm(a.heure_fin),
      objectives: a.objectifs || '', audience: a.public_cible || '', speakers: a.intervenants || '',
      attendance: Number(a.nb_participants_prevus) || 0, budget: Number(a.budget_prevu) || 0, description: a.description || '',
      logistics: { needed: Number(a.logistique_requise) === 1, detail: a.logistique_detail || '' }, files: [],
      resources: (a.besoins || []).map((b) => ({ id: String(b.id_materiel), name: b.designation, kind: b.categorie, qty: Number(b.quantite), approved: b.approuve == null ? null : Number(b.approuve) === 1, qtyApproved: b.quantite_approuvee == null ? null : Number(b.quantite_approuvee), adminApproved: b.approuve_admin == null ? null : Number(b.approuve_admin) === 1 })),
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

    const mo = snap.moi || {};
    let myPrefs = {}; try { myPrefs = mo.preferences ? JSON.parse(mo.preferences) : {}; } catch (_) { /* ignore */ }
    Object.assign(meUser, { phone: mo.telephone || '', sexe: mo.sexe || '', birthDate: mo.date_naissance || '', cin: mo.cin || '', prefs: myPrefs, photo: Number(mo.a_photo) === 1 ? `srv-avatar-${me.id_personne}` : null,
      grade: mo.grade || '', dept: mo.departement || '', office: mo.bureau_parrain || mo.bureau_personnel || '', fonction: mo.fonction || '', service: mo.service || '', phoneInternal: mo.telephone_interne || '' });
    const ap = snap.ade_profil || {};
    const adeProfile = { name: ap.nom || '', short: ap.sigle || '', year: ap.annee_mandat || '', email: ap.email || '', description: ap.description || '', logo: Number(ap.a_logo) === 1 ? 'srv-logo' : null };

    const clubs = (snap.clubs || []).map((c) => {
      const cid = String(c.id_club);
      const bureau = (c.bureau || []).map((b, i) => {
        const sid = `st-${b.id_etudiant}`;
        const u = addUser(b.id_personne, b.nom, b.prenom, b.email, { role: 'club', clubId: cid, studentId: sid });
        if (!students.has(sid)) students.set(sid, { id: sid, cne: b.cne, name: `${b.prenom} ${b.nom}`, firstName: b.prenom, lastName: b.nom, email: b.email, filiere: b.filiere || '', niveau: b.niveau || '', annee: b.annee_poste_club || '', phone: '', userId: u.id, createdAt: 0 });
        return { id: `${cid}-b${b.id_etudiant}`, studentId: sid, poste: POSTE[b.poste] || b.poste, year: b.annee_poste_club, start: b.date_debut_poste, end: null, userId: u.id, photo: Number(b.a_photo) === 1 ? `srv-avatar-${b.id_personne}` : null };
      });
      const parrainIds = (c.parrains || []).map((p) => { const u = addUser(p.id_personne, p.nom, p.prenom, p.email, { role: 'parrain', title: `${p.grade || ''} · ${p.departement || ''}`.trim(), photo: Number(p.a_photo) === 1 ? `srv-avatar-${p.id_personne}` : null }); u.clubIds.push(cid); return u.id; });
      return { id: cid, name: c.nom_club, short: c.sigle, category: c.domaine || '', description: c.description || '', email: c.email || '', logo: Number(c.a_logo) === 1 ? `srv-clublogo-${cid}` : null, createdAt: c.date_creation || '', parrainIds, bureau, bureauHistory: (snap.bureau_historique || []).filter((h) => String(h.id_club) === cid).map((h) => ({ id: `${cid}-h${h.id_etudiant}-${h.annee_poste_club}`, studentId: `st-${h.id_etudiant}`, poste: POSTE[h.poste] || h.poste, year: h.annee_poste_club, start: h.date_debut_poste, end: h.date_fin_poste, userId: null })), status: c.statut === 'ACTIF' ? 'active' : 'suspended', memberCount: Number(c.nb_membres) || 0 };
    });

    const todayISO = snap.today;
    const activeRow = (end) => !end || end >= todayISO;
    (snap.etudiants || []).forEach((e) => {
      const sid = `st-${e.id_etudiant}`;
      const hasAccount = Number(e.actif) === 1;
      const prev = students.get(sid) || {};
      students.set(sid, Object.assign({}, prev, { id: sid, dbId: Number(e.id_etudiant), cne: e.cne, name: `${e.prenom} ${e.nom}`, firstName: e.prenom, lastName: e.nom, email: e.email, filiere: e.filiere || '', niveau: e.niveau || '', annee: e.annee_universitaire || '', phone: e.telephone || '', sexe: e.sexe || '', cin: e.cin || '', birthDate: e.date_naissance || '', userId: hasAccount ? uid(e.id_personne) : null, createdAt: 0 }));
    });
    const adhesions = (snap.adhesions || []).map((a) => ({ id: `adh-${a.id_adhesion}`, clubId: String(a.id_club), studentId: `st-${a.id_etudiant}`, fonction: a.fonction, date: a.date_adhesion, endDate: a.date_fin && a.date_fin < a.date_adhesion ? a.date_adhesion : a.date_fin, status: activeRow(a.date_fin) ? 'active' : 'ended' }));
    const adeAll = (snap.mandats_ade || []).map((m) => ({ id: `ade-${m.id_mandat_ade}`, dbId: Number(m.id_mandat_ade), studentId: `st-${m.id_etudiant}`, poste: POSTE[m.poste] || m.poste, year: m.annee_universitaire, start: m.date_debut, end: m.date_fin, userId: null, photo: Number(m.a_photo) === 1 ? `srv-avatar-${m.id_personne}` : null }));
    (snap.comptes || []).forEach((c) => {
      const id = uid(c.id_personne);
      const role = c.id_parrain ? 'parrain' : (c.role_workflow === 'ADE' ? 'ade' : c.role_workflow === 'ADMINISTRATION' ? 'vd' : c.role_workflow === 'SG' ? 'sg' : c.role_workflow === 'RVE' ? 've' : 'club');
      const prev = users.get(id) || {};
      const clubId = c.id_club_dirige ? String(c.id_club_dirige) : undefined;
      users.set(id, Object.assign({}, prev, {
        id, name: `${c.prenom} ${c.nom}`, firstName: c.prenom, lastName: c.nom, email: c.email, role, wf: c.role_workflow || undefined,
        initials: `${(c.prenom || '?')[0]}${(c.nom || '?')[0]}`, status: Number(c.actif) === 1 ? 'active' : 'suspended', phone: c.telephone || '',
        title: c.fonction || [c.grade, c.departement].filter(Boolean).join(' · '), grade: c.grade || '', dept: c.departement || '', office: c.bureau_parrain || c.bureau_personnel || '',
        fonction: c.fonction || '', service: c.service || '', phoneInternal: c.telephone_interne || '', studentId: c.id_etudiant ? `st-${c.id_etudiant}` : null,
        clubId, clubIds: c.id_club_parraine ? [String(c.id_club_parraine)] : (prev.clubIds || []), lastLogin: ms(c.derniere_connexion), mustChange: Number(c.doit_changer_mdp) === 1, prefs: prev.prefs || {},
      }));
    });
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
    })).concat((snap.blocages || []).map((b) => ({
      id: `blk-${b.id_blocage}`, roomId: String(b.id_salle), requestId: null, date: b.date_blocage, start: hm(b.heure_debut), end: hm(b.heure_fin),
      status: 'blocked', reason: b.motif, createdBy: null, createdAt: 0,
    })));

    const dbToRef = refByDb;
    const photosBy = {};
    (snap.photos || []).forEach((p) => { (photosBy[p.id_activite] = photosBy[p.id_activite] || []).push({ id: `srv-photo-${p.id_photo}`, name: p.legende || 'Photo', type: 'image/jpeg' }); });
    const presentsBy = {};
    const participations = (snap.presences || []).map((p) => {
      if (Number(p.present) === 1) presentsBy[p.id_activite] = (presentsBy[p.id_activite] || 0) + 1;
      return { requestId: dbToRef[p.id_activite], studentId: `st-${p.id_etudiant}`, present: Number(p.present) === 1, at: ms(p.date_pointage) };
    }).filter((p) => p.requestId);
    const byRef = {}; requests.forEach((r) => { byRef[r.id] = r; });
    (snap.bilans || []).forEach((b) => {
      const r = byRef[dbToRef[b.id_activite]]; if (!r) return;
      r.bilan = { summary: b.resume, strengths: b.points_forts || '', difficulties: b.difficultes || '', participants: Number(b.nb_participants_reel), guests: Number(b.nb_invites), budgetReal: Number(b.budget_reel), photos: photosBy[b.id_activite] || [], attendance: { count: presentsBy[b.id_activite] || 0, source: 'registre', fileId: null, profiles: {} }, submittedAt: ms(b.date_saisie) };
    });
    const prizes = (snap.prix || []).map((p) => ({ id: `pz-${p.id_prix}`, requestId: dbToRef[p.id_activite], title: p.intitule, rank: p.rang == null ? null : Number(p.rang), amount: Number(p.montant || 0), description: p.description || '', studentId: p.id_etudiant ? `st-${p.id_etudiant}` : null })).filter((p) => p.requestId);

    const DOC_FROM_SERVER = { FICHE_ACTIVITE: 'fiche_activite', AFFICHE: 'affiche', BILAN: 'bilan', DEMANDE: 'dossier', AUTORISATION: 'autorisation' };
    const docLabel = { fiche_activite: 'Fiche d’activité', autorisation: 'Autorisation d’activité', affiche: 'Affiche', programme: 'Programme', dossier: 'Dossier de demande', bilan: 'Rapport de bilan', autre: 'Document' };
    const documents = (snap.documents || []).filter((d) => dbToRef[d.id_activite]).map((d) => {
      const up = String(d.type).startsWith('DEPOT_');
      const type = up ? String(d.type).slice(6).toLowerCase() : (DOC_FROM_SERVER[d.type] || 'autre');
      const file = String(d.fichier || '').split('/').pop();
      const name = up && file.includes('__') ? file.slice(file.indexOf('__') + 2) : `${docLabel[type] || type} ${dbToRef[d.id_activite]}.html`;
      return { id: `srv-doc-${d.id_document}`, requestId: dbToRef[d.id_activite], type, name, version: Number(d.version), generated: !up, fileId: null, serverUrl: `./api/public/document.php?id_document=${d.id_document}`, mime: d.mime || 'text/html', size: Number(d.taille) || 0, by: d.id_etudiant_deposant ? `st-${d.id_etudiant_deposant}` : null, at: ms(d.date_generation) };
    });

    const notifications = (snap.notifications || []).map((n) => ({
      id: `n-${n.id_notification}`, to: [myId], text: n.message, requestId: n.id_activite ? (refByDb[n.id_activite] || null) : null,
      type: n.type, at: ms(n.date_creation), read: { [myId]: Number(n.lu) === 1 },
    }));

    return {
      schema: 2, server: true, seededAt: 0, seq: { act: 0 }, today: snap.today,
      users: Array.from(users.values()), students: Array.from(students.values()), clubs, adhesions, adeMembers: adeAll.filter((m) => activeRow(m.end)), adeHistory: adeAll.filter((m) => !activeRow(m.end)).map((m) => Object.assign({}, m, { end: m.end < m.start ? m.start : m.end })), adeProfile: adeProfile,
      catalog: (snap.catalogue || []).map((m) => ({ id: String(m.id_materiel), kind: m.categorie, name: m.designation, active: Number(m.actif) === 1 })),
      budgets: (snap.budgets || []).map((b) => ({ id: `bud-${b.id_budget}`, dbId: Number(b.id_budget), year: b.annee_universitaire, semester: b.semestre, amount: Number(b.montant), from: b.date_debut, to: b.date_fin })), rooms, requests, participations, prizes, documents, bookings, notifications, audit: (snap.journal || []).map((j) => ({ id: `j-${j.id_journal}`, at: ms(j.date_evenement), by: j.auteur || '—', action: j.action, target: j.cible || '', detail: j.detail || '' })), resets: [],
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
      nb_participants_prevus: Number(data.attendance) || null, budget_prevu: Number(data.budget) || 0, intervenants: data.speakers || '', lieu_autre: data.roomWishId ? '' : (data.place || ''),
      clubs, id_club_initiateur: initiateur, salles: data.roomWishId ? [Number(data.roomWishId)] : [],
      logistique_requise: logi.needed ? 1 : 0, logistique_detail: logi.needed ? (logi.detail || '') : null,
      ressources: (data.resources || []).map((x) => ({ id_materiel: Number(x.id), quantite: Number(x.qty) || 1 })),
    };
  };
  const FIELD = { titre: 'title', type: 'type', description: 'description', objectifs: 'objectives', public_cible: 'audience', intervenants: 'speakers', lieu_autre: 'place',
    date_debut: 'date', date_fin: 'endDate', heure_debut: 'start', heure_fin: 'end', nb_participants_prevus: 'attendance', budget_prevu: 'budget', roomWishId: 'roomWishId', logistique_detail: 'logiDetail' };
  const mapErrors = (errs) => { const o = {}; Object.keys(errs || {}).forEach((k) => { o[FIELD[k] || k] = errs[k]; }); return o; };
  const dbIdOf = (id) => { const r = state.byId[id]; return r ? r.dbId : 0; };

  const requests = {
    async create(clubId, data, user, opts) {
      opts = opts || {};
      const errors = N7SL.requests.validate(data);
      if (!opts.draft && Object.keys(errors).length) return fail('Le dossier est incomplet ou invalide.', { errors });
      if (opts.draft && (String(data.title || '').trim().length < 3 || !data.date)) return fail('Un brouillon doit au moins avoir un titre et une date.', { errors: { title: String(data.title || '').trim().length < 3 ? 'Titre requis.' : undefined, date: data.date ? undefined : 'Date requise.' } });
      const r = await call('activites.php', { body: Object.assign({ action: opts.draft ? 'save_draft' : 'submit' }, toPayload(data, clubId)) });
      if (!r.ok) return fail(r.error, r.errors ? { errors: mapErrors(r.errors) } : undefined);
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
      if (!r.ok) return fail(r.error, r.errors ? { errors: mapErrors(r.errors) } : undefined);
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
      if (opts && Array.isArray(opts.needs)) body.besoins = opts.needs.map((n) => ({ id_materiel: Number(n.id), approuve: !!n.approved, quantite: Number(n.qty) || 1 }));
      if (cur.status === 'pending_parrain') body.id_club = Number(opts.clubId);
      const r = await call('changer_statut.php', { body });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true, request: state.byId[id], nouveau_statut: r.nouveau_statut };
    },
  };

  const roomBlocks = {
    block: (data) => act('gestion_salles.php', { action: 'bloquer', id_salle: Number(data.roomId), date: data.date, heure_debut: data.start, heure_fin: data.end, motif: data.reason }),
    unblock: (id) => act('gestion_salles.php', { action: 'debloquer', id_blocage: Number(String(id).replace('blk-', '')) }),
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
  rooms.createSeries = (d) => act('gestion_salles.php', { action: 'creer_serie', prefixe: d.prefix, de: Number(d.from), a: Number(d.to), capacite: Number(d.capacity), type: d.type || '', batiment: d.building || '', equipements: d.equipment || '', disponible: d.available !== false });
  const catalog = {
    create: (d) => act('gestion_materiel.php', { action: 'creer', categorie: d.kind, designation: d.name, actif: d.active !== false }),
    update: (id, d) => act('gestion_materiel.php', { action: 'modifier', id_materiel: Number(id), categorie: d.kind, designation: d.name, actif: d.active !== false }),
    remove: (id) => act('gestion_materiel.php', { action: 'supprimer', id_materiel: Number(id) }),
  };
  const budgetBody = (d) => ({ annee_universitaire: d.year, semestre: d.semester, montant: Number(d.amount), date_debut: d.from, date_fin: d.to });
  const budget = {
    create: (data) => act('budgets.php', Object.assign({ action: 'creer' }, budgetBody(data))),
    update: (id, patch) => { const cur = (N7SL.budget.list().find((b) => b.id === id)) || {}; return act('budgets.php', Object.assign({ action: 'modifier', id_budget: cur.dbId }, budgetBody(Object.assign({}, cur, patch)))); },
    remove: (id) => { const cur = (N7SL.budget.list().find((b) => b.id === id)) || {}; return act('budgets.php', { action: 'supprimer', id_budget: cur.dbId }); },
  };
  const notifications = {
    async markRead(user, id) { const n = id ? Number(String(id).replace('n-', '')) : 0; return act('notifications.php', n ? { id_notification: n } : {}); },
  };

  const toServerPoste = (p) => ({ 'Président(e)': 'Président', 'Vice-président(e)': 'Vice-président', 'Secrétaire général(e)': 'Secrétaire général', 'Trésorier(ère)': 'Trésorier' }[p] || p);
  const studentRef = (d) => { const o = {}; const sid = d.studentId; if (sid) o.id_etudiant = Number(String(sid).replace('st-', '')); else { o.cne = d.cne; const nm = splitName(d.name); o.prenom = nm.prenom; o.nom = nm.nom; o.email = d.email; o.filiere = d.filiere; o.niveau = d.niveau; o.telephone = d.phone; } return o; };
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
    async update(id, patch) {
      if ('logo' in patch) {
        if (patch.logo === null) return act('profil.php', { action: 'logo_club_retirer', id_club: Number(id) });
        const blob = await N7SL.files.blob(patch.logo);
        if (!blob) return fail('Image introuvable : rajoutez-la.');
        const fd = new FormData(); fd.append('action', 'logo_club'); fd.append('id_club', String(id)); fd.append('image', blob, 'logo.jpg');
        const up = await call('profil.php', { form: fd }); N7SL.files.remove(patch.logo);
        if (!up.ok) return fail(up.error); await refresh(); return { ok: true };
      }
      const cur = N7SL.clubs.get(id) || {}; const m = Object.assign({}, cur, patch); return act('gestion_clubs.php', { action: 'modifier', id_club: Number(id), nom_club: m.name, sigle: m.short, domaine: m.category, description: m.description, email: m.email, statut: m.status === 'suspended' ? 'SUSPENDU' : 'ACTIF' });
    },
    remove: (id) => act('gestion_clubs.php', { action: 'supprimer', id_club: Number(id) }),
  };

  const ade = {
    add: (m) => act('gestion_ade.php', Object.assign({ action: 'ajouter', poste: toServerPoste(m.poste), annee_universitaire: m.year }, studentRef(m))),
    update: (id, patch) => act('gestion_ade.php', { action: 'modifier', id_mandat_ade: Number(String(id).replace('ade-', '')), poste: toServerPoste(patch.poste) }),
    remove: (id) => act('gestion_ade.php', { action: 'terminer', id_mandat_ade: Number(String(id).replace('ade-', '')) }),
    async updateProfile(patch) {
      if ('logo' in patch) {
        if (patch.logo === null) return act('profil.php', { action: 'logo_retirer' });
        const blob = await N7SL.files.blob(patch.logo);
        if (!blob) return fail('Image introuvable : rajoutez-la.');
        const fd = new FormData(); fd.append('action', 'logo'); fd.append('image', blob, 'logo.jpg');
        const up = await call('profil.php', { form: fd }); N7SL.files.remove(patch.logo);
        if (!up.ok) return fail(up.error); await refresh(); return { ok: true };
      }
      const cur = N7SL.ade.profile(); const m = Object.assign({}, cur, patch);
      return act('profil.php', { action: 'ade', nom: m.name, sigle: m.short, annee_mandat: m.year, email: m.email, description: m.description });
    },
  };
  const bureau = {
    async add(clubId, m) {
      const r = await act('gestion_bureau.php', Object.assign({ action: 'ajouter', id_club: Number(clubId), poste: toServerPoste(m.poste) }, studentRef(m)));
      if (r.ok && m.photoBlob) {
        const fd = new FormData(); fd.append('action', 'photo_etudiant'); fd.append('id_club', String(clubId)); fd.append('cne', String(m.cne || '').toUpperCase()); fd.append('image', m.photoBlob, 'membre.jpg');
        const up = await call('profil.php', { form: fd });
        if (up.ok) await refresh(); else r.photoError = up.error || true;
      }
      return r;
    },
    remove: (clubId, memberId) => act('gestion_bureau.php', { action: 'terminer', id_club: Number(clubId), id_etudiant: Number(String(memberId).split('-b')[1]) }),
  };
  const adhesions = {
    join: async (clubId, data) => { const r = await act('gestion_adhesions.php', Object.assign({ action: 'joindre', id_club: Number(clubId), fonction: data.fonction }, studentRef(data))); return r.ok ? { ok: true, created: !!r.result.cree } : r; },
    update: (id, patch) => act('gestion_adhesions.php', { action: 'modifier', id_adhesion: Number(String(id).replace('adh-', '')), fonction: patch.fonction }),
    leave: (id) => act('gestion_adhesions.php', { action: 'quitter', id_adhesion: Number(String(id).replace('adh-', '')) }),
  };
  const SRV_TYPE = { parrain: 'PARRAIN', ade: 'ADE', vd: 'ADMINISTRATION', sg: 'SG', ve: 'RVE', club: 'CLUB' };
  const userBody = (d) => { const nm = splitName(d.name); return { type: SRV_TYPE[d.role], nom: nm.nom, prenom: nm.prenom, email: d.email, telephone: d.phone || '', grade: d.grade, departement: d.dept, bureau: d.office, fonction: d.fonction || d.title, service: d.service, telephone_interne: d.phoneInternal, id_club: d.role === 'club' ? Number(d.clubId) : (d.clubIds && d.clubIds[0] ? Number(d.clubIds[0]) : 0), id_etudiant: d.studentId ? dbNum(d.studentId) : undefined }; };
  const users = {
    async create(data) { if (data.clubIds && data.clubIds.length > 1) return fail('Un parrain ne peut encadrer qu’un seul club.'); const r = await act('gestion_comptes.php', Object.assign({ action: 'creer' }, userBody(data))); return r.ok ? { ok: true, user: N7SL.users.get(`db-${r.result.id_personne}`), temporaryPassword: r.result.mot_de_passe_provisoire } : r; },
    async update(id, patch, by) {
      const keys = Object.keys(patch);
      const SELF = ['phone', 'prefs', 'photo', 'firstName', 'lastName', 'name', 'sexe', 'birthDate', 'cin', 'grade', 'dept', 'office', 'fonction', 'service', 'phoneInternal'];
      if (by && by.id === id && keys.every((k) => SELF.includes(k))) {
        const cur0 = N7SL.users.get(id) || {};
        if ('photo' in patch) {
          if (patch.photo === null) { const r = await act('profil.php', { action: 'photo_retirer' }); if (!r.ok) return r; }
          else {
            const blob = await N7SL.files.blob(patch.photo);
            if (!blob) return fail('Image introuvable : rajoutez-la.');
            const fd = new FormData(); fd.append('action', 'photo'); fd.append('image', blob, 'profil.jpg');
            const up = await call('profil.php', { form: fd }); N7SL.files.remove(patch.photo);
            if (!up.ok) return fail(up.error); await refresh();
          }
        }
        if (patch.prefs) { const r = await act('profil.php', { action: 'preferences', emailNotif: !!patch.prefs.emailNotif, digest: !!patch.prefs.digest }); if (!r.ok) return r; }
        if (keys.some((k) => !['photo', 'prefs'].includes(k))) {
          const m = Object.assign({}, cur0, patch);
          const nm = (patch.firstName || patch.lastName) ? { prenom: m.firstName, nom: m.lastName } : splitName(m.name);
          const body = { action: 'profil', prenom: nm.prenom || m.firstName, nom: nm.nom || m.lastName, telephone: m.phone || '', sexe: m.sexe || '', date_naissance: m.birthDate || '', cin: m.cin || '' };
          if (m.role === 'parrain') Object.assign(body, { grade: m.grade || '', departement: m.dept || '', bureau: m.office || '' });
          else if (['ade', 'vd', 'sg', 've'].includes(m.role)) Object.assign(body, { service: m.service || '', bureau: m.office || '', telephone_interne: m.phoneInternal || '' });
          return act('profil.php', body);
        }
        return { ok: true };
      }
      const cur = N7SL.users.get(id) || {}; const m = Object.assign({}, cur, patch);
      return act('gestion_comptes.php', Object.assign({ action: 'modifier', id_personne: dbNum(id), actif: m.status === 'active' }, userBody(m)));
    },
    resetPassword: async (id) => { const r = await act('gestion_comptes.php', { action: 'reinitialiser', id_personne: dbNum(id) }); return r.ok ? { ok: true, temporaryPassword: r.result.mot_de_passe_provisoire } : r; },
    remove: (id) => act('gestion_comptes.php', { action: 'supprimer', id_personne: dbNum(id) }),
  };

  const participation = {
    set: (requestId, studentId, present) => act('presences.php', { action: 'pointer', id_activite: state.byId[requestId].dbId, lignes: [{ id_etudiant: dbNum(studentId), present: !!present }] }),
    remove: (requestId, studentId) => act('presences.php', { action: 'retirer', id_activite: state.byId[requestId].dbId, id_etudiant: dbNum(studentId) }),
    async importRows(requestId, rows) {
      const r = await act('presences.php', { action: 'pointer', id_activite: state.byId[requestId].dbId, lignes: (rows || []).map((x) => ({ cne: x.cne, email: x.email, present: x.present })) });
      return r.ok ? { ok: true, matched: r.result.pointes, unmatched: (r.result.inconnus || []).map((u) => ({ line: u.ligne, cne: u.cne, email: u.email })) } : r;
    },
  };
  const prizes = {
    add: (requestId, d) => act('prix.php', { action: 'ajouter', id_activite: state.byId[requestId].dbId, intitule: d.title, rang: d.rank, montant: d.amount, description: d.description || '', cne: d.cne || (d.studentId ? (N7SL.students.get(d.studentId) || {}).cne : '') }),
    remove: (id) => act('prix.php', { action: 'supprimer', id_prix: Number(String(id).replace('pz-', '')) }),
  };
  const documents = {
    add: async (requestId, meta) => {
      const cur = state.byId[requestId];
      if (!cur) return fail('Dossier introuvable.');
      if (!meta.type || !N7SL.DOC_TYPES[meta.type]) return fail('Type de document inconnu.', { field: 'type' });
      if (meta.type === 'autorisation') return fail('L’autorisation est générée par l’administration.', { field: 'type' });
      const blob = meta.fileId ? await N7SL.files.blob(meta.fileId) : null;
      if (!blob) return fail('Joignez un fichier.', { field: 'file' });
      const fd = new FormData(); fd.append('action', 'deposer'); fd.append('id_activite', cur.dbId); fd.append('type', meta.type); fd.append('fichier', blob, meta.name || 'document');
      const r = await call('documents.php', { form: fd });
      if (!r.ok) return fail(r.error);
      await refresh();
      const doc = N7SL.documents.list({ requestId }).find((x) => x.id === `srv-doc-${r.document.id_document}`);
      return { ok: true, document: doc || { version: r.document.version } };
    },
    generate: async (requestId, type) => {
      const cur = state.byId[requestId];
      if (!cur) return fail('Dossier introuvable.');
      const t = { autorisation: 'AUTORISATION', dossier: 'DEMANDE', bilan: 'BILAN', affiche: 'AFFICHE' }[type];
      if (!t) return fail('Type non générable.');
      const r = await act('documents.php', { id_activite: cur.dbId, type: t });
      if (!r.ok) return r;
      const doc = N7SL.documents.list({ requestId }).find((x) => x.id === `srv-doc-${r.result.document.id_document}`);
      return { ok: true, document: doc || { version: r.result.document.version } };
    },
    remove: (id) => act('documents.php', { action: 'supprimer', id_document: Number(String(id).replace('srv-doc-', '')) }),
  };
  const bilanFieldMap = { resume: 'summary', nb_participants_reel: 'participants', nb_invites: 'guests', budget_reel: 'budgetReal' };
  async function submitBilan(id, user, b) {
    const cur = state.byId[id];
    if (!cur) return fail('Dossier introuvable.');
    const errors = {};
    if (String(b.summary || '').trim().length < 30) errors.summary = 'Résumé : 30 caractères minimum.';
    if (b.participants === '' || b.participants == null || !(Number(b.participants) >= 0)) errors.participants = 'Nombre de participants requis.';
    if (b.budgetReal === '' || b.budgetReal == null || !(Number(b.budgetReal) >= 0)) errors.budgetReal = 'Budget réel requis.';
    if (!b.photos || b.photos.length < 1) errors.photos = 'Ajoutez au moins une photo.';
    if (Object.keys(errors).length) return fail('Bilan incomplet.', { errors });
    for (const ph of b.photos) {
      if (String(ph.id).startsWith('srv-photo-')) continue;
      const blob = await N7SL.files.blob(ph.id);
      if (!blob) return fail(`Photo « ${ph.name} » introuvable : rajoutez-la.`);
      const fd = new FormData(); fd.append('id_activite', cur.dbId); fd.append('legende', ph.name || ''); fd.append('photo', blob, ph.name || 'photo.jpg');
      const up = await call('photo.php', { form: fd });
      if (!up.ok) return fail(up.error);
    }
    const r = await call('bilan.php', { body: { id_activite: cur.dbId, resume: String(b.summary).trim(), points_forts: b.strengths || '', difficultes: b.difficulties != null ? b.difficulties : (b.recommendations || ''), nb_participants_reel: b.participants, nb_invites: b.guests || 0, budget_reel: b.budgetReal, cloturer: true } });
    if (!r.ok) { const e2 = {}; Object.keys(r.errors || {}).forEach((k) => { if (bilanFieldMap[k]) e2[bilanFieldMap[k]] = r.errors[k]; }); return fail(r.error, Object.keys(e2).length ? { errors: e2 } : undefined); }
    await refresh();
    return { ok: true, request: N7SL.requests.get(id) };
  }
  workflow.submitBilan = submitBilan;
  workflow.saveAttendance = async () => ({ ok: true });

  /** Réponse d'un club invité à une demande de collaboration. */
  const collab = {
    async respond(id, clubId, decision, motif) {
      const cur = state.byId[id];
      if (!cur) return fail('Dossier introuvable.');
      const r = await call('collaboration.php', { body: { id_activite: cur.dbId, id_club: Number(clubId), decision: decision === 'accept' ? 'ACCEPTE' : 'REFUSE', motif: motif || '' } });
      if (!r.ok) return fail(r.error);
      await refresh();
      return { ok: true, result: r };
    },
  };
  /** Réouverture exceptionnelle d'un bilan clôturé (Responsable de la Vie Estudiantine). */
  workflow.reopenBilan = async (id, motif) => {
    const cur = state.byId[id];
    if (!cur) return fail('Dossier introuvable.');
    const r = await call('bilan.php', { body: { action: 'rouvrir', id_activite: cur.dbId, motif: String(motif || '').trim() } });
    if (!r.ok) return fail(r.error);
    await refresh();
    return { ok: true };
  };

  N7SL.collab = collab;
  N7SL.api = { catalog, roomBlocks, csrf: () => state.csrf, documents, participation, prizes, ade, bureau, adhesions, users, students, clubs, call, refresh, adapt, state, requests, workflow, rooms, budget, notifications, mapActivite };
}(window));
