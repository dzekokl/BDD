/* ==========================================================================
   N7SL - store.js  (Phase 3 data layer)
   --------------------------------------------------------------------------
   Client-side persistence (localStorage) + the approval workflow engine.
   Everything is synchronous except file blobs (IndexedDB).

   IMPORTANT: this is a front-end simulation of a backend. Passwords are
   salted+hashed in the browser, which is NOT real security. Phase 4 replaces
   this module by an API with the same function names.

   Public surface (all on window.N7SL):
     N7SL.clock, N7SL.dates          date helpers (testable clock)
     N7SL.store                      get / commit / subscribe / reset / seedDemo
     N7SL.auth                       login, logout, current, guard, passwords
     N7SL.users / clubs / ade / rooms / bookings / requests / notifications
     N7SL.workflow                   every status transition (role-checked)
     N7SL.stats                      derived counters for dashboards
     N7SL.files                      IndexedDB blob store (photos, documents)
     N7SL.csv                        parse / stringify / download
   Every mutating call returns {ok:true, ...} or {ok:false, error:'message'}.
   ========================================================================== */
(function (global) {
  'use strict';

  const N7SL = (global.N7SL = global.N7SL || {});
  const DATA_KEY = 'n7sl.data.v2';
  const SESSION_KEY = 'n7sl.session.v1';
  const SCHEMA = 2;
  const DEMO_PASSWORD = 'Demo@2026';
  const SESSION_HOURS = 8;
  const ADE_ENVELOPE = 24500; // default MAD per semester (real value: Budget_ADE record)
  const BUREAU_MAX = 7;

  /* ------------------------------------------------------------------ utils */
  const memStore = {};
  const storage = {
    get(k) { try { const v = global.localStorage.getItem(k); return v == null ? null : v; } catch (e) { return k in memStore ? memStore[k] : null; } },
    set(k, v) { try { global.localStorage.setItem(k, v); } catch (e) { memStore[k] = v; } },
    del(k) { try { global.localStorage.removeItem(k); } catch (e) { delete memStore[k]; } },
  };
  const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const pad = (n) => String(n).padStart(2, '0');
  let idSeq = 0;
  const uid = (p) => `${p}-${Date.now().toString(36)}${(++idSeq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  /* ----------------------------------------------------------------- clock */
  const clock = {
    override: null, // ISO datetime string, for tests
    now() { return this.override ? new Date(this.override) : new Date(); },
    todayISO() { const d = this.now(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
  };
  const MONTHS = ['Janv', 'Févr', 'Mars', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sept', 'Oct', 'Nov', 'Déc'];
  const DAYS = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
  const dates = {
    parse(iso) { const [y, m, d] = String(iso).split('-').map(Number); return new Date(y, m - 1, d, 12, 0, 0); },
    iso(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    range(from, to) { const out = []; let d = from; for (let i = 0; i < 31 && d <= to; i++) { out.push(d); d = dates.addDays(d, 1); } return out; },
    addDays(iso, n) { const d = dates.parse(iso); d.setDate(d.getDate() + n); return dates.iso(d); },
    diffDays(a, b) { return Math.round((dates.parse(a) - dates.parse(b)) / 86400000); },
    short(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; },
    long(iso) { if (!iso) return ''; const d = dates.parse(iso); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; },
    dayMonth(iso) { if (!iso) return ''; const d = dates.parse(iso); return `${pad(d.getDate())} ${MONTHS[d.getMonth()]}`; },
    weekday(iso) { return DAYS[dates.parse(iso).getDay()]; },
    ts(t) { const d = new Date(t); return `${dates.short(dates.iso(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`; },
    todayISO() { return clock.todayISO(); },
  };
  const money = (n) => `${Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ')} MAD`;

  /* ---------------------------------------------------------------- sha256 */
  // Pure-JS SHA-256 (constants derived at runtime; verified against Node crypto in tests).
  const sha = (function () {
    const primes = [];
    for (let n = 2; primes.length < 64; n++) { if (primes.every((p) => n % p)) primes.push(n); }
    const frac = (x) => Math.floor((x - Math.floor(x)) * 4294967296) >>> 0;
    const K = primes.map((p) => frac(Math.cbrt(p)));
    const H0 = primes.slice(0, 8).map((p) => frac(Math.sqrt(p)));
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    function utf8(str) {
      const out = [];
      for (let i = 0; i < str.length; i++) {
        let c = str.charCodeAt(i);
        if (c >= 0xd800 && c < 0xdc00 && i + 1 < str.length) { c = 0x10000 + ((c - 0xd800) << 10) + (str.charCodeAt(++i) - 0xdc00); }
        if (c < 0x80) out.push(c);
        else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
        else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
        else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
      return out;
    }
    return function sha256(str) {
      const bytes = utf8(str);
      const bitLen = bytes.length * 8;
      bytes.push(0x80);
      while (bytes.length % 64 !== 56) bytes.push(0);
      const hi = Math.floor(bitLen / 4294967296);
      const lo = bitLen >>> 0;
      for (let i = 3; i >= 0; i--) bytes.push((hi >>> (i * 8)) & 255);
      for (let i = 3; i >= 0; i--) bytes.push((lo >>> (i * 8)) & 255);
      const h = H0.slice();
      const w = new Array(64);
      for (let off = 0; off < bytes.length; off += 64) {
        for (let i = 0; i < 16; i++) w[i] = ((bytes[off + 4 * i] << 24) | (bytes[off + 4 * i + 1] << 16) | (bytes[off + 4 * i + 2] << 8) | bytes[off + 4 * i + 3]) >>> 0;
        for (let i = 16; i < 64; i++) {
          const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
          const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }
        let [a, b, c, d, e, f, g, hh] = h;
        for (let i = 0; i < 64; i++) {
          const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
          const ch = (e & f) ^ (~e & g);
          const t1 = (hh + S1 + ch + K[i] + w[i]) >>> 0;
          const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
          const maj = (a & b) ^ (a & c) ^ (b & c);
          const t2 = (S0 + maj) >>> 0;
          hh = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
        }
        h[0] = (h[0] + a) >>> 0; h[1] = (h[1] + b) >>> 0; h[2] = (h[2] + c) >>> 0; h[3] = (h[3] + d) >>> 0;
        h[4] = (h[4] + e) >>> 0; h[5] = (h[5] + f) >>> 0; h[6] = (h[6] + g) >>> 0; h[7] = (h[7] + hh) >>> 0;
      }
      return h.map((x) => x.toString(16).padStart(8, '0')).join('');
    };
  }());
  const hashPassword = (pw, salt) => { let h = pw; for (let i = 0; i < 1200; i++) h = sha(`${salt}:${h}`); return h; };
  const randomToken = (len) => { const c = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < len; i++) s += c[Math.floor(Math.random() * c.length)]; return s; };
  const tempPassword = () => `${randomToken(4)}-${Math.floor(1000 + Math.random() * 9000)}-${randomToken(3)}x`;

  /* ----------------------------------------------------------- static data */
  const ROLES = {
    club: { label: 'Bureau de club', home: 'club.html' },
    parrain: { label: 'Marraine / Parrain', home: 'parrain.html' },
    ade: { label: 'Bureau ADE', home: 'ade.html' },
    vd: { label: 'Vice-Direction', home: 'direction.html' },
    sg: { label: 'Secrétaire Général (SG)', home: 'direction.html' },
    ve: { label: 'RVE · Responsable N7SL', home: 'vie-etudiante.html' },
  };
  const ROOMS = [
    { id: 'amphi-a', name: 'Amphi A', capacity: 250, type: 'amphi', label: 'Amphi A (250 places)', building: 'Bloc A', equipment: 'Vidéoprojecteur, sonorisation, micros sans fil, climatisation', available: true },
    { id: 'amphi-b', name: 'Amphi B', capacity: 180, type: 'amphi', label: 'Amphi B (180 places)', building: 'Bloc A', equipment: 'Vidéoprojecteur, sonorisation, climatisation', available: true },
    { id: 'conf-c1', name: 'Salle Conférences C1', capacity: 120, type: 'td', label: 'Salle Conférences C1 (120 places)', building: 'Bloc C', equipment: 'Vidéoprojecteur, visioconférence, tableau interactif', available: true },
    { id: 'b12', name: 'Salle B12', capacity: 45, type: 'td', label: 'Salle B12 (45 places)', building: 'Bloc B', equipment: 'Vidéoprojecteur, tableau blanc, prises électriques', available: true },
    { id: 'hall', name: 'Hall Principal', capacity: 500, type: 'espace', label: 'Hall Principal', building: 'Entrée principale', equipment: 'Stands modulables, prises électriques', available: true },
    { id: 'terrain', name: 'Terrain Sportif', capacity: 400, type: 'espace', label: 'Terrain Sportif', building: 'Extérieur', equipment: 'Éclairage, vestiaires', available: true },
  ];
  const STATUS = {
    draft: { label: 'Brouillon', tone: 'neutral', step: 0 },
    pending_parrain: { label: 'Chez la marraine / le parrain', short: 'Marraine / Parrain', tone: 'warning', step: 1, stage: 'parrain' },
    pending_ade: { label: 'Chez le Bureau ADE', short: 'Bureau ADE', tone: 'warning', step: 2, stage: 'ade' },
    pending_direction: { label: 'Chez la Vice-Direction', short: 'Vice-Direction', tone: 'warning', step: 3, stage: 'direction' },
    pending_logistics: { label: 'Chez le Secrétariat général', short: 'SG', tone: 'warning', step: 5, stage: 'logistics' },
    pending_ve: { label: 'Chez la Responsable Vie Estudiantine', short: 'Responsable VE', tone: 'warning', step: 4, stage: 've' },
    validated: { label: 'Acceptée', tone: 'success', step: 6 },
    revision: { label: 'À corriger par le club', tone: 'error', step: 0 },
    refused: { label: 'Refusée', tone: 'error', step: 0 },
    archived: { label: 'Archivée (bilan déposé)', tone: 'neutral', step: 7 },
  };
  const STAGE_STATUS = { parrain: 'pending_parrain', ade: 'pending_ade', direction: 'pending_direction', ve: 'pending_ve' };
  const DOC_TYPES = { fiche_activite: 'Fiche d’activité', autorisation: 'Autorisation d’activité', affiche: 'Affiche', programme: 'Programme', dossier: 'Dossier complet', bilan: 'Rapport de bilan', autre: 'Autre document' };
  const STAGE_ORDER = ['parrain', 'ade', 'direction', 've', 'logistics'];
  const NIVEAUX = [{ value: '1A', label: '1ʳᵉ année' }, { value: '2A', label: '2ᵉ année' }, { value: '3A', label: '3ᵉ année' }];
  const FILIERE_LIST = [
    { value: 'GLSID', label: 'GLSID - Logiciel et systèmes distribués', cycle: 'Cycle ingénieur' },
    { value: 'II-BDCC', label: 'II-BDCC - Big data et cloud', cycle: 'Cycle ingénieur' },
    { value: 'II-CCN', label: 'II-CCN - Cybersécurité', cycle: 'Cycle ingénieur' },
    { value: 'GIL', label: 'GIL - Industriel et logistique', cycle: 'Cycle ingénieur' },
    { value: 'GMSI', label: 'GMSI - Mécanique', cycle: 'Cycle ingénieur' },
    { value: 'GECSI', label: 'GECSI - Électrique', cycle: 'Cycle ingénieur' },
    { value: 'GEER', label: 'GEER - Électrique', cycle: 'Cycle ingénieur' },
    { value: 'SDIA', label: 'SDIA - IA et systèmes distribués', cycle: 'Cycle master' },
    { value: 'MRMI', label: 'MRMI - Robotique et matériaux', cycle: 'Cycle master' },
    { value: 'GESII', label: 'GESII - Systèmes électriques intelligents', cycle: 'Cycle master' },
    { value: 'ICMD', label: 'ICMD - Marketing digital', cycle: 'Cycle master' },
    { value: 'TNPEIC', label: 'TNPEIC - Numérique éducatif', cycle: 'Cycle master' },
    { value: 'SES-SEG', label: 'SES-SEG - Enseignement en économie et gestion', cycle: 'Licence d\'éducation' }];
  const FILIERES = FILIERE_LIST.map((f) => f.value);
  const acadYear = (iso) => { const y = Number(String(iso).slice(0, 4)); const m = Number(String(iso).slice(5, 7)); return m >= 9 ? `${y}-${y + 1}` : `${y - 1}-${y}`; };
  const semesterOf = (iso) => { const m = Number(String(iso).slice(5, 7)); return m >= 9 || m === 1 ? 'S1' : 'S2'; };
  const UNIQUE_POSTS = ['Président(e)', 'Vice-président(e)', 'Secrétaire général(e)', 'Trésorier(ère)'];
  const ACTIVE_STATUSES = ['pending_parrain', 'pending_ade', 'pending_direction', 'pending_logistics', 'pending_ve', 'validated'];

  const splitName = (n) => {
    const t = String(n || '').trim();
    const m = t.match(/^(Pr\.|Dr\.|Mme|M\.)\s+/);
    const rest = t.replace(/^(Pr\.|Dr\.|Mme|M\.)\s+/, '').split(/\s+/);
    return { prefix: m ? m[1] : '', firstName: rest[0] || '', lastName: rest.slice(1).join(' ') };
  };
  /** canonical post names so the unique-post rule works whatever gendered spelling is typed. */
  const canonPoste = (p) => {
    const t = String(p || '').trim();
    if (/^vice[- ]?pr[ée]sident/i.test(t)) return 'Vice-président(e)';
    if (/^pr[ée]sident/i.test(t)) return 'Président(e)';
    if (/^secr[ée]taire g[ée]n[ée]ral/i.test(t)) return 'Secrétaire général(e)';
    if (/^tr[ée]sorier|^tr[ée]sori[èe]re/i.test(t)) return 'Trésorier(ère)';
    return t;
  };
  const initialsOf = (name) => String(name || '').replace(/^(Pr\.|Dr\.|Mme|M\.)\s+/, '').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  const dayRange = (from, to) => { const out = []; let d = from; const end = to && to >= from ? to : from; for (let i = 0; i < 31 && d <= end; i++) { out.push(d); d = dates.addDays(d, 1); } return out; };
  /* ------------------------------------------------------------------ seed */
  function seedData(todayISO) {
    const T = (n) => dates.addDays(todayISO, n);
    const now = clock.now().getTime();
    const salt = () => randomToken(12);
    const mkUser = (id, name, email, role, extra) => {
      const s = salt();
      const nmx = splitName(name);
      const initials = name.replace(/^(Pr\.|Dr\.|Mme|M\.)\s+/, '').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
      return Object.assign({ id, name, email, role, initials, title: '', status: 'active', salt: s, hash: hashPassword(DEMO_PASSWORD, s), mustChange: false, failed: 0, lockedUntil: 0, lastLogin: 0, createdAt: now, prefs: {}, firstName: nmx.firstName, lastName: nmx.lastName, sexe: '', birthDate: '', cin: '', photo: null, studentId: null }, extra || {});
    };
    const users = [
      mkUser('u-ve', 'Pr. Nadia Benmoussa', 'n.benmoussa@enset-media.ac.ma', 've', { title: 'Responsable N7SL · Service Vie Estudiantine', phone: '+212 5 37 00 00 01', fonction: 'Responsable N7SL', service: 'Service Vie Estudiantine', office: 'B-102', phoneInternal: '101', sexe: 'F' }),
      mkUser('u-vd', 'Pr. Khalid Mansouri', 'k.mansouri@enset-media.ac.ma', 'vd', { title: 'Vice-Directeur VEI', phone: '+212 5 37 00 00 02', fonction: 'Vice-Directeur chargé de la Vie Estudiantine et des Innovations', service: 'Direction', office: 'A-201', phoneInternal: '201', sexe: 'M' }),
      mkUser('u-sg', 'Mme Samira Bennani', 's.bennani@enset-media.ac.ma', 'sg', { title: 'Secrétaire Générale', phone: '+212 5 37 00 00 03', fonction: 'Secrétaire Générale', service: 'Secrétariat Général', office: 'A-105', phoneInternal: '105', sexe: 'F' }),
      mkUser('u-ade1', 'Othmane Amrani', 'othmane.amrani@enset-media.ac.ma', 'ade', { title: 'Président ADE', phone: '+212 6 11 22 33 44' }),
      mkUser('u-ade2', 'Ayoub Rahmani', 'a.rahmani@enset-media.ac.ma', 'ade', { title: 'Trésorier ADE' }),
      mkUser('p-elamrani', 'Pr. Karim El Amrani', 'parrain.gi@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Génie Industriel', grade: 'Pr.', office: 'D-201', dept: 'Génie Industriel', clubIds: ['club-gi'] }),
      mkUser('p-elfassi', 'Pr. Hassan El Fassi', 'h.elfassi@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club SecOps', grade: 'Pr.', office: 'D-202', dept: 'Génie Électrique', clubIds: ['club-secops'] }),
      mkUser('p-bennani', 'Pr. Rachid Bennani', 'r.bennani@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Arts & Culture', grade: 'Pr.', office: 'D-203', dept: 'Génie Informatique', clubIds: ['club-arts'] }),
      mkUser('p-alaoui', 'Pr. Mohamed Alaoui', 'm.alaoui@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Sportif', grade: 'Pr.', office: 'D-204', dept: 'Génie Mécanique', clubIds: ['club-sport'] }),
      mkUser('p-tazi', 'Pr. Nadia Tazi', 'n.tazi@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Robotique & IA', grade: 'Pr.', office: 'D-205', dept: 'Génie Électrique', clubIds: ['club-robo'] }),
      mkUser('p-chraibi', 'Pr. Omar Chraibi', 'o.chraibi@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Échecs', grade: 'Pr.', office: 'D-206', dept: 'Mathématiques', clubIds: ['club-echecs'] }),
      mkUser('p-idrissi', 'Pr. Salma Idrissi', 's.idrissi@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Social', grade: 'Pr.', office: 'D-207', dept: 'Humanités', clubIds: ['club-social'] }),
      mkUser('p-filali', 'Pr. Youssef Filali', 'y.filali@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Enactus', grade: 'Pr.', office: 'D-208', dept: 'Économie & Gestion', clubIds: ['club-enactus'] }),
      mkUser('p-sefrioui', 'Pr. Amine Sefrioui', 'a.sefrioui@enset-media.ac.ma', 'parrain', { title: 'Parrain · Club Génie Logiciel', grade: 'Pr.', office: 'D-209', dept: 'Génie Informatique', clubIds: ['club-it'] }),
    ];
    const clubDefs = [
      ['club-gi', 'Club Génie Industriel', 'GI', 'Académique & scientifique', 'Génie Industriel', 'p-elamrani', ['Salma El Amrani', 's.elamrani@enset-media.ac.ma', 'Présidente'], ['Reda Chraibi|Vice-président', 'Nour Haddad|Secrétaire générale', 'Amine Zahidi|Trésorier', 'Ghita Moussaoui|Resp. Communication', 'Ilyas Tahiri|Resp. Logistique', 'Hiba Ouali|Resp. Événements']],
      ['club-robo', 'Club Robotique & IA', 'CRIA', 'Académique & scientifique', 'Génie Électrique', 'p-tazi', ['Youssef Mansouri', 'y.mansouri@enset-media.ac.ma', 'Président'], ['Sofia Lamrani|Vice-présidente', 'Anas Kettani|Secrétaire général', 'Meryem Akhdar|Trésorière']],
      ['club-secops', 'Club SecOps', 'SEC', 'Académique & scientifique', 'Génie Informatique', 'p-elfassi', ['Hamza Idrissi', 'h.idrissi@enset-media.ac.ma', 'Président'], ['Rim Skalli|Vice-présidente', 'Yahya Daoudi|Trésorier']],
      ['club-echecs', 'Club Échecs', 'ECH', 'Culturel & artistique', 'Toutes filières', 'p-chraibi', ['Imane Tazi', 'i.tazi@enset-media.ac.ma', 'Présidente'], ['Adam Bouzid|Secrétaire général']],
      ['club-arts', 'Club Arts & Culture', 'ARTS', 'Culturel & artistique', 'Toutes filières', 'p-bennani', ['Lina Bennis', 'l.bennis@enset-media.ac.ma', 'Présidente'], ['Zakaria Fennan|Vice-président', 'Salwa Cherkaoui|Resp. Communication']],
      ['club-social', 'Club Social', 'SOC', 'Social & citoyen', 'Toutes filières', 'p-idrissi', ['Anas Berrada', 'a.berrada@enset-media.ac.ma', 'Président'], ['Chaimae Filali|Trésorière']],
      ['club-sport', 'Club Sportif', 'SPT', 'Sportif', 'Toutes filières', 'p-alaoui', ['Walid Chraibi', 'w.chraibi@enset-media.ac.ma', 'Président'], ['Oussama Naciri|Resp. Événements']],
      ['club-enactus', 'Club Enactus', 'ENA', 'Entrepreneuriat', 'Toutes filières', 'p-filali', ['Sara Kabbaj', 's.kabbaj@enset-media.ac.ma', 'Présidente'], ['Driss Benali|Vice-président']],
      ['club-it', 'Club Génie Logiciel', 'CGL', 'Académique & scientifique', 'Génie Informatique', 'p-sefrioui', ['Mehdi Ouazzani', 'm.ouazzani@enset-media.ac.ma', 'Président'], ['Nada Sefrioui|Secrétaire générale']],
    ];
    const acad = acadYear(todayISO);
    const students = [];
    let stSeq = 0;
    const slug = (n) => n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '.').replace(/^\.|\.$/g, '');
    const mkStudent = (name, email, filiere, niveau, extra) => {
      stSeq += 1;
      const nm = splitName(name);
      const st = Object.assign({ id: `st-${String(stSeq).padStart(3, '0')}`, cne: `R${String(131000000 + stSeq * 7919).padStart(9, '0')}`, name, firstName: nm.firstName, lastName: nm.lastName, email: email || `${slug(name)}@enset-media.ac.ma`, filiere, niveau, annee: acad, phone: '', sexe: '', cin: '', birthDate: '', photo: null, userId: null, createdAt: now }, extra || {});
      students.push(st);
      return st;
    };
    const clubs = [];
    const adhesions = [];
    let adhSeq = 0;
    const adh = (clubId, studentId, fonction, off, statut, endOff) => { adhSeq += 1; adhesions.push({ id: `adh-${String(adhSeq).padStart(3, '0')}`, clubId, studentId, fonction: fonction || '', date: T(off), endDate: endOff != null ? T(endOff) : null, status: statut || 'active' }); };
    const NIV = ['1A', '2A', '3A'];
    clubDefs.forEach((c, ci) => {
      const uidc = `u-${c[0]}`;
      const fil = FILIERES.includes(c[4]) ? c[4] : FILIERES[ci % FILIERES.length];
      const pres = mkStudent(c[6][0], c[6][1], fil, NIV[2], { userId: uidc });
      c[6][2] = canonPoste(c[6][2]);
      users.push(mkUser(uidc, c[6][0], c[6][1], 'club', { title: `${c[6][2]} · ${c[1]}`, clubId: c[0], studentId: pres.id }));
      const bureau = [{ id: `${c[0]}-b0`, studentId: pres.id, poste: c[6][2], year: acad, start: T(-300), end: null, userId: uidc }];
      adh(c[0], pres.id, c[6][2], -300);
      c[7].forEach((m, i) => {
        const [n, p0] = m.split('|'); const p = canonPoste(p0);
        const st = mkStudent(n, null, FILIERES[(ci + i + 1) % FILIERES.length], NIV[(ci + i) % 3]);
        bureau.push({ id: `${c[0]}-b${i + 1}`, studentId: st.id, poste: p, year: acad, start: T(-300), end: null, userId: null });
        adh(c[0], st.id, p, -300);
      });
      clubs.push({ id: c[0], name: c[1], short: c[2], category: c[3], description: `${c[1]} : activités étudiantes ${c[3].toLowerCase()} au sein de l'ENSET.`, email: `${c[2].toLowerCase()}@enset-media.ac.ma`, logo: null, createdAt: T(-700), parrainIds: [c[5]], bureau, bureauHistory: [], status: 'active' });
    });
    const adeDefs = [
      ['ade-1', 'Othmane Amrani', 'othmane.amrani@enset-media.ac.ma', 'Président(e)', 'Génie Industriel', '3ᵉ année', -200, '+212 6 11 22 33 44', 'u-ade1'],
      ['ade-2', 'Salma Fassi', 's.fassi@enset-media.ac.ma', 'Vice-président(e)', 'Génie Informatique', '3ᵉ année', -200, '', null],
      ['ade-3', 'Ayoub Rahmani', 'a.rahmani@enset-media.ac.ma', 'Trésorier(ère)', 'Génie Électrique', '2ᵉ année', -200, '', 'u-ade2'],
      ['ade-4', 'Kenza Lahlou', 'k.lahlou@enset-media.ac.ma', 'Secrétaire général(e)', 'Génie Civil', '2ᵉ année', -200, '', null],
      ['ade-5', 'Reda Benjelloun', 'r.benjelloun@enset-media.ac.ma', 'Resp. Communication', 'Génie Informatique', '2ᵉ année', -150, '', null],
      ['ade-6', 'Imad Sebti', 'i.sebti@enset-media.ac.ma', 'Resp. Logistique', 'Génie Mécanique', '1ʳᵉ année', -150, '', null],
    ];
    const adeMembers = adeDefs.map((m) => {
      const st = mkStudent(m[1], m[2], m[4], m[5], { phone: m[7], userId: m[8] });
      if (m[8]) { const u = users.find((x) => x.id === m[8]); if (u) u.studentId = st.id; }
      return { id: m[0], studentId: st.id, poste: m[3], year: acad, start: T(m[6]), end: null, userId: m[8] };
    });
    const FIRSTS = ['Yassine', 'Meryem', 'Soufiane', 'Hajar', 'Ilyas', 'Khadija', 'Badr', 'Ghita', 'Taha', 'Asmae'];
    const LASTS = ['El Idrissi', 'Benali', 'Tahiri', 'Zahidi'];
    const pool = [];
    for (let i = 0; i < 40; i++) pool.push(mkStudent(`${FIRSTS[i % 10]} ${LASTS[Math.floor(i / 10)]}`, null, FILIERES[i % FILIERES.length], NIV[i % 3]));
    clubs.forEach((c, ci) => {
      pool.forEach((st, j) => { if ((j + ci * 3) % 4 === 0) adh(c.id, st.id, j % 5 === 0 ? 'Membre actif' : '', -200 + ((j * 3) % 150)); });
    });
    const firstClubMember = adhesions.find((a2) => a2.clubId === 'club-gi' && pool.some((p) => p.id === a2.studentId));
    if (firstClubMember) { firstClubMember.status = 'left'; firstClubMember.endDate = T(-30); }
    const budgets = [
      { id: 'bud-0', year: acadYear(T(-200)), semester: semesterOf(T(-200)), amount: 22000, from: T(-320), to: T(-121) },
      { id: 'bud-1', year: acad, semester: semesterOf(todayISO), amount: ADE_ENVELOPE, from: T(-120), to: T(90) },
    ];
    const adeProfile = { name: 'Association des Étudiants de l’ENSET', short: 'ADE', year: acad, email: 'ade@enset-media.ac.ma', logo: null, description: 'Association représentant les étudiants de l’ENSET : vie associative, clubs, événements et relais auprès de l’administration.' };

    const requests = [];
    const bookings = [];
    const L = (action, by, note, stage, offsetDays) => ({ at: now + (offsetDays || 0) * 86400000, by, action, stage: stage || null, note: note || '' });
    const who = { parrain: 'p-elamrani', ade: 'u-ade1', ve: 'u-ve', vd: 'u-vd', sg: 'u-sg' };
    let seq = 0;
    const R = (num, clubId, title, type, roomWishId, dOff, start, end, att, budget, desc, status, o) => {
      o = o || {};
      const club = clubs.find((c) => c.id === clubId);
      const id = `ACT-2026-${String(num).padStart(3, '0')}`;
      seq = Math.max(seq, num);
      const log = [L('created', `u-${clubId}`, '', null, dOff < 0 ? dOff - 14 : -3)];
      const steps = ['pending_parrain', 'pending_ade', 'pending_direction', 'pending_ve', 'pending_logistics', 'validated', 'archived'];
      const idx = steps.indexOf(status);
      const parrainId = club.parrainIds[0];
      if (status !== 'draft') log.push(L('submitted', `u-${clubId}`, '', null, dOff < 0 ? dOff - 13 : -3));
      if (idx > 0 || o.passedParrain) log.push(L('approved', parrainId, o.parrainNote || 'Avis favorable : activité alignée avec le projet pédagogique.', 'parrain', dOff < 0 ? dOff - 12 : -2));
      if (idx > 1 || o.passedAde) log.push(L('approved', who.ade, 'Visa ADE accordé.', 'ade', dOff < 0 ? dOff - 11 : -2));
      if (o.vdSigned || idx > 2) log.push(L('signed', who.vd, '', 'direction', dOff < 0 ? dOff - 10 : -1));
      if (o.sgSigned || idx > 2) log.push(L('signed', who.sg, '', 'direction', dOff < 0 ? dOff - 10 : -1));
      if (idx > 3) log.push(L('approved', who.ve, 'Dossier accepté par la Vice-Direction : décision finale de la Responsable VE.', 've', dOff < 0 ? dOff - 9 : -1));
      if (idx > 4) log.push(L('approved', who.sg, 'Logistique validée.', 'logistics', dOff < 0 ? dOff - 8 : 0));
      const date = T(dOff);
      const r = {
        id, clubId, title, type: type || 'Conférence', roomWishId: roomWishId || null, place: o.place || '', date, endDate: T(dOff + (o.days || 0)), start, end, objectives: '', audience: '', speakers: '', attendance: att, budget, description: desc,
        logistics: { needed: !!o.logistics, detail: o.logistics || '' },
        status, returnTo: null, note: '',
        createdBy: `u-${clubId}`, createdAt: now + (dOff < 0 ? dOff - 14 : -3) * 86400000, updatedAt: now,
        ade: { subvention: o.subvention || 0, material: o.material || '', note: o.adeNote || '' },
        paper: { received: !!o.paper, posters: o.posters || 0, note: '' },
        signatures: { vd: o.vdSigned || idx > 2 ? { by: who.vd, at: now } : null, sg: o.sgSigned || idx > 2 ? { by: who.sg, at: now } : null },
        roomId: null, bilan: o.bilan || null, log,
      };
      if (o.roomId) {
        r.roomId = o.roomId;
        dayRange(date, r.endDate).forEach((dy, k) => bookings.push({ id: k ? `bk-${id}-d${k + 1}` : `bk-${id}`, roomId: o.roomId, requestId: id, date: dy, start, end, status: idx >= 5 || status === 'archived' ? 'confirmed' : 'preBooked', reason: title, createdBy: who.ve, createdAt: now }));
      }
      if (status === 'revision') { r.returnTo = o.returnTo; r.note = o.revisionNote; r.log.push(L('revision', o.by, o.revisionNote, o.returnTo, -1)); }
      if (status === 'refused') { r.note = o.refusalNote; r.log.push(L('refused', o.by, o.refusalNote, o.stage, -1)); }
      requests.push(r);
      return r;
    };
    const bilan = (sum, part, guests, real, count, prof) => ({ summary: sum, strengths: 'Forte mobilisation et bonne organisation.', difficulties: 'Communication tardive : affiches diffusées moins de deux semaines avant l’événement.', participants: part, guests, budgetReal: real, photos: [], attendance: { count, source: 'csv', fileId: null, profiles: prof }, submittedAt: now - 20 * 86400000 });
    const prof = (a, b, c, d) => ({ ci1: a, ci2: b, ci3: c, guests: d });

    // pending_parrain
    R(49, 'club-gi', 'Conférence IA & Industrie', 'Conférence', 'amphi-a', 30, '15:00', '18:00', 200, 2200, "Conférence sur l'intégration de l'IA dans les chaînes de production industrielles, avec trois intervenants du secteur.", 'pending_parrain');
    R(50, 'club-gi', 'Visite Usine OCP Safi', 'Visite', null, 24, '08:00', '18:00', 40, 3200, "Visite d'un site de production phosphatier : sécurité industrielle, lean et maintenance.", 'pending_parrain', { place: 'Déplacement - OCP Safi', logistics: 'Transport universitaire aller-retour (autocar 50 places) et déjeuner.' });
    R(51, 'club-robo', 'Atelier Robotique ROS2', 'Atelier', 'b12', 10, '14:00', '17:30', 45, 1800, "Atelier pratique d'initiation à ROS2 et à la navigation autonome sur simulateur Gazebo, encadré par deux doctorants du laboratoire L2TI.", 'pending_parrain');
    // pending_ade
    R(46, 'club-enactus', 'Journée Portes Ouvertes', 'Événement', 'amphi-a', 12, '09:00', '17:00', 300, 4200, 'Présentation des clubs et des projets sociaux aux nouveaux étudiants et aux lycéens.', 'pending_ade', { adeNote: '' });
    R(47, 'club-arts', 'Soirée Culturelle ENSET', 'Événement', 'amphi-a', 12, '15:00', '20:00', 220, 2800, 'Soirée de spectacles : musique, théâtre et poésie portés par les étudiants.', 'pending_ade');
    R(48, 'club-sport', 'Tournoi Futsal Inter-Filières', 'Tournoi', 'terrain', 20, '14:00', '19:00', 120, 1500, 'Tournoi de futsal entre les cinq filières, remise de trophées en fin de journée.', 'pending_ade');
    R(52, 'club-secops', 'Hackathon Cybersécurité', 'Hackathon', 'amphi-b', 35, '09:00', '21:00', 80, 2000, 'CTF de 12 heures en équipes de quatre, avec jury de professionnels.', 'pending_ade', { logistics: 'Wi-Fi dédié, 80 repas et rafraîchissements.' });
    // pending_ve
    R(42, 'club-robo', 'Hackathon IA & Robotique', 'Hackathon', 'amphi-a', 9, '09:00', '18:00', 180, 6500, 'Hackathon de 9 heures autour de la vision par ordinateur et de la robotique mobile.', 'pending_ve', { paper: true, posters: 2, roomId: 'amphi-a', subvention: 2000, logistics: 'Rallonges, 6 tables et pause café pour 180 participants.' });
    R(44, 'club-secops', 'Conférence Cybersécurité', 'Conférence', 'amphi-b', 6, '14:00', '17:00', 150, 1200, 'Conférence sur la sécurité des systèmes industriels (SCADA) avec deux RSSI invités.', 'pending_ve', { subvention: 600 });
    R(41, 'club-echecs', "Tournoi d'Échecs", 'Tournoi', 'hall', 4, '10:00', '18:00', 60, 600, "Tournoi rapide d'échecs en 7 rondes ouvert à tous les étudiants.", 'pending_ve', { paper: true, posters: 1, roomId: 'hall', subvention: 300 });
    // pending_direction
    R(43, 'club-it', 'Atelier Cloud & DevOps', 'Atelier', 'b12', 7, '14:00', '18:00', 40, 900, "Atelier pratique : conteneurs, CI/CD et déploiement sur le cloud.", 'pending_direction', { paper: true, posters: 1, roomId: 'b12', vdSigned: true, subvention: 400 });
    R(40, 'club-social', 'Journée Don du Sang', 'Événement', 'hall', 5, '09:00', '16:00', 150, 800, 'Collecte de sang en partenariat avec le centre régional de transfusion.', 'pending_direction', { paper: true, posters: 2, roomId: 'hall', subvention: 400 });
    R(39, 'club-arts', 'Soirée Poésie & Musique', 'Événement', 'amphi-b', 8, '18:00', '21:00', 100, 700, 'Soirée de lecture et de musique acoustique.', 'pending_direction', { paper: true, posters: 1, roomId: 'amphi-b', sgSigned: true, subvention: 300 });
    // pending_logistics
    R(36, 'club-gi', 'Forum Entreprises ENSET 2026', 'Forum', 'hall', 15, '09:00', '18:00', 450, 4500, 'Forum de recrutement et de stages avec une trentaine d’entreprises partenaires.', 'pending_logistics', { paper: true, posters: 3, roomId: 'hall', subvention: 2500, logistics: "12 tables d'exposition, sonorisation Grand Amphi, 4 kakémonos d'accueil et pause café pour 40 intervenants." });
    R(37, 'club-it', 'Hackathon IA & Data 24h', 'Hackathon', 'conf-c1', 18, '09:00', '23:00', 60, 2500, 'Hackathon data de jour et de soirée avec mentors.', 'pending_logistics', { paper: true, posters: 2, roomId: 'conf-c1', days: 1, subvention: 1200, logistics: '6 multiprises sécurisées, accès Wi-Fi invité et rafraîchissements nocturnes pour 60 participants.' });
    // validated (future)
    R(31, 'club-social', 'Conférence Leadership Féminin', 'Conférence', 'conf-c1', 3, '10:00', '12:30', 90, 500, 'Table ronde avec des ingénieures et cheffes d’entreprise.', 'validated', { paper: true, posters: 2, roomId: 'conf-c1', subvention: 300 });
    R(32, 'club-sport', 'Match de Gala Basket', 'Tournoi', 'terrain', 11, '16:00', '19:00', 200, 1100, 'Match de gala entre anciens et étudiants.', 'validated', { paper: true, posters: 2, roomId: 'terrain', subvention: 600 });
    R(33, 'club-arts', 'Exposition Photo ENSET', 'Exposition', 'hall', 14, '10:00', '18:00', 300, 900, "Exposition des meilleures photos de l'année.", 'validated', { paper: true, posters: 3, roomId: 'hall', subvention: 400 });
    // validated (past, bilan due)
    R(25, 'club-gi', 'Conférence Supply Chain 4.0', 'Conférence', 'amphi-b', -12, '14:00', '17:00', 210, 2000, 'Conférence sur la digitalisation de la supply chain.', 'validated', { paper: true, posters: 2, roomId: 'amphi-b', subvention: 1000 });
    R(26, 'club-gi', 'Hackathon Logistique', 'Hackathon', 'conf-c1', -30, '09:00', '19:00', 155, 2400, 'Hackathon autour de l’optimisation des flux logistiques.', 'validated', { paper: true, posters: 2, roomId: 'conf-c1', subvention: 1200 });
    // archived (past with bilan)
    R(10, 'club-gi', 'Forum Entreprises & Stages', 'Forum', 'hall', -85, '09:00', '18:00', 450, 4300, 'Forum de recrutement avec 28 entreprises.', 'archived', { paper: true, posters: 3, roomId: 'hall', subvention: 2500, bilan: bilan('Forum très réussi : 28 entreprises et 450 étudiants présents. 62 entretiens planifiés.', 450, 40, 4180, 450, prof(140, 190, 80, 40)) });
    R(11, 'club-gi', 'Atelier Lean Six Sigma', 'Atelier', 'b12', -60, '14:00', '17:30', 45, 500, 'Atelier pratique Lean Six Sigma.', 'archived', { paper: true, posters: 1, roomId: 'b12', subvention: 200, bilan: bilan("Atelier complet, jeux de simulation très appréciés.", 45, 0, 470, 45, prof(10, 25, 10, 0)) });
    R(12, 'club-gi', 'Visite Usine Renault Tanger', 'Visite', null, -100, '07:00', '19:00', 40, 3000, "Visite de l'usine Renault Tanger Med.", 'archived', { place: 'Déplacement - Tanger', paper: true, posters: 1, subvention: 1500, bilan: bilan('Visite très instructive, accueil excellent.', 40, 0, 2950, 40, prof(0, 20, 20, 0)) });
    R(13, 'club-robo', 'Workshop Arduino', 'Atelier', 'b12', -50, '14:00', '18:00', 40, 700, "Initiation à l'électronique et à Arduino.", 'archived', { paper: true, posters: 1, roomId: 'b12', subvention: 300, bilan: bilan('Workshop apprécié, kits distribués aux participants.', 40, 0, 690, 40, prof(30, 10, 0, 0)) });
    R(14, 'club-echecs', "Tournoi d'automne", 'Tournoi', 'hall', -45, '10:00', '18:00', 55, 400, "Tournoi d'automne en 7 rondes.", 'archived', { paper: true, posters: 1, roomId: 'hall', subvention: 200, bilan: bilan('52 joueurs, très bonne ambiance.', 52, 0, 380, 52, prof(20, 15, 12, 5)) });
    R(15, 'club-social', 'Collecte Hiver', 'Événement', 'hall', -20, '09:00', '15:00', 120, 600, 'Collecte de vêtements et de couvertures.', 'archived', { paper: true, posters: 1, roomId: 'hall', subvention: 300, bilan: bilan('Plus de 300 articles collectés.', 120, 0, 560, 120, prof(50, 40, 30, 0)) });
    R(16, 'club-arts', 'Nuit des Talents', 'Événement', 'amphi-a', -70, '18:00', '22:00', 230, 2100, 'Soirée de talents étudiants.', 'archived', { paper: true, posters: 2, roomId: 'amphi-a', subvention: 900, bilan: bilan('Salle comble, 14 prestations.', 230, 10, 2050, 230, prof(60, 100, 60, 10)) });
    // revision / refused / draft
    R(53, 'club-gi', 'Visite Industrielle - Site OCP Jorf Lasfar', 'Visite', null, 25, '08:00', '18:00', 40, 3500, "Visite d'un site industriel : sécurité, procédés et logistique portuaire.", 'revision', { place: 'Déplacement - Jorf Lasfar', passedParrain: true, passedAde: false, returnTo: 'ade', by: 'u-ade1', revisionNote: "Merci de préciser le budget du transport et d'ajouter l'accord écrit de l'entreprise visitée." });
    R(54, 'club-arts', "Soirée Gala Fin d'Année", 'Événement', 'amphi-a', 26, '18:00', '23:00', 250, 3000, "Gala de fin d'année.", 'refused', { by: 'p-bennani', stage: 'parrain', refusalNote: 'Date en conflit avec les examens de fin de semestre.' });
    R(55, 'club-gi', 'Atelier Lean Manufacturing & Six Sigma', 'Atelier', 'conf-c1', 28, '14:00', '17:30', 45, 800, '', 'draft');
    // blocks
    bookings.push({ id: 'bk-block-1', roomId: 'amphi-a', requestId: null, date: T(2), start: '08:00', end: '12:00', status: 'blocked', reason: 'Examens de rattrapage', createdBy: 'u-vd', createdAt: now });
    bookings.push({ id: 'bk-block-2', roomId: 'b12', requestId: null, date: T(6), start: '08:00', end: '18:00', status: 'blocked', reason: 'Maintenance des vidéoprojecteurs', createdBy: 'u-ve', createdAt: now });

    const notifications = [
      { id: 'n-1', to: ['p-elamrani'], text: 'Nouveau dossier à viser : « Atelier Robotique ROS2 ».', requestId: 'ACT-2026-051', type: 'workflow', at: now - 3600000, read: {} },
      { id: 'n-2', to: ['u-ade1'], text: 'Nouveau dossier à viser : « Journée Portes Ouvertes ».', requestId: 'ACT-2026-046', type: 'workflow', at: now - 7200000, read: {} },
      { id: 'n-3', to: ['u-club-gi'], text: 'Votre dossier « Visite Industrielle - Site OCP Jorf Lasfar » doit être corrigé.', requestId: 'ACT-2026-053', type: 'revision', at: now - 86400000, read: {} },
    ];
    // --- extra activity fields (MCD: objectifs, public_cible, intervenants)
    const extras = {
      'ACT-2026-049': ['Sensibiliser les étudiants aux usages de l’IA en production industrielle.', 'Étudiants du cycle ingénieur', 'Trois responsables industriels (secteur automobile et agroalimentaire).'],
      'ACT-2026-042': ['Faire collaborer des équipes pluridisciplinaires sur un défi de vision par ordinateur.', 'Tous les étudiants', 'Jury : enseignants-chercheurs du laboratoire L2TI.'],
      'ACT-2026-036': ['Faciliter l’accès aux stages et aux premiers emplois.', 'Étudiants de dernière année', 'Responsables RH de 30 entreprises partenaires.'],
      'ACT-2026-044': ['Présenter les enjeux de cybersécurité des systèmes industriels.', 'Étudiants Génie Informatique et Électrique', 'Deux RSSI invités.'],
    };
    requests.forEach((r) => { const e = extras[r.id]; if (e) { r.objectives = e[0]; r.audience = e[1]; r.speakers = e[2]; } else { r.audience = r.audience || 'Tous les étudiants'; } });
    // --- Participer: identified attendees per archived activity
    const participations = [];
    requests.filter((r) => r.status === 'archived').forEach((r) => {
      adhesions.filter((a2) => a2.clubId === r.clubId && a2.status === 'active').slice(0, 14).forEach((a2, i) => participations.push({ requestId: r.id, studentId: a2.studentId, present: i % 5 !== 4, at: now - 20 * 86400000 }));
    });
    // --- Prix
    const firstOf = (clubId) => (adhesions.find((a2) => a2.clubId === clubId && a2.status === 'active') || {}).studentId || null;
    const prizes = [
      { id: 'pz-1', requestId: 'ACT-2026-014', title: 'Champion du tournoi', rank: 1, amount: 300, description: 'Coupe et prime offertes par le club.', studentId: firstOf('club-echecs') },
      { id: 'pz-2', requestId: 'ACT-2026-014', title: 'Vice-champion', rank: 2, amount: 150, description: '', studentId: null },
      { id: 'pz-3', requestId: 'ACT-2026-016', title: 'Prix du public', rank: 1, amount: 500, description: 'Voté par la salle à la fin de la soirée.', studentId: null },
    ].filter((p) => requests.some((r) => r.id === p.requestId));
    // --- Documents generated for validated / archived activities
    const documents = [];
    requests.filter((r) => ['validated', 'archived'].includes(r.status)).forEach((r) => documents.push({ id: `doc-${r.id}-1`, requestId: r.id, type: 'autorisation', name: `Autorisation d’activité ${r.id}.pdf`, version: 1, generated: true, fileId: null, mime: 'application/pdf', size: 0, by: 'u-sg', at: now - 2 * 86400000 }));
    return { schema: SCHEMA, seededAt: now, seq: { act: seq }, users, students, clubs, adhesions, adeMembers, adeHistory: [], adeProfile, budgets, rooms: clone(ROOMS), requests, participations, prizes, documents, bookings, notifications, audit: [], resets: [] };
  }

  /* ----------------------------------------------------------------- store */
  let cache = null;
  const subs = [];
  function load() {
    if (cache) return cache;
    if (global.n7Snapshot && N7SL.api) { cache = N7SL.api.adapt(global.n7Snapshot); return cache; }
    const raw = storage.get(DATA_KEY);
    if (raw) { try { const d = JSON.parse(raw); if (d && d.schema === SCHEMA) { cache = d; return cache; } } catch (e) { /* reseed */ } }
    cache = seedData(clock.todayISO());
    storage.set(DATA_KEY, JSON.stringify(cache));
    return cache;
  }
  function emit(src) { subs.slice().forEach((fn) => { try { fn(src || 'local'); } catch (e) { /* ignore */ } }); }
  function commit(fn) {
    const d = load();
    const out = fn(d);
    if (!d.server) storage.set(DATA_KEY, JSON.stringify(d));
    emit('local');
    return out;
  }
  const store = {
    get: () => load(),
    commit,
    /** server mode: replaces the whole dataset with a fresh server snapshot (never persisted locally). */
    replace(d) { cache = d; emit('remote'); },
    get serverMode() { return !!(global.n7Snapshot && N7SL.api); },
    subscribe(fn) { subs.push(fn); return () => { const i = subs.indexOf(fn); if (i >= 0) subs.splice(i, 1); }; },
    reset() { cache = null; storage.del(DATA_KEY); storage.del(SESSION_KEY); load(); emit('reset'); },
    clear() { cache = null; storage.del(DATA_KEY); storage.del(SESSION_KEY); },
    seedDemo() { cache = null; storage.del(DATA_KEY); load(); emit('reset'); },
    /** wipe every request/booking/notification but keep accounts, clubs, parrains and ADE. */
    clearActivity() { return commit((d) => { d.requests = []; d.bookings = []; d.notifications = []; d.audit = []; d.seq.act = 0; return { ok: true }; }); },
    exportJSON() { return JSON.stringify(load(), null, 2); },
    DEMO_PASSWORD,
  };
  if (global.addEventListener) {
    global.addEventListener('storage', (e) => { if (e.key === DATA_KEY) { cache = null; emit('remote'); } });
  }

  const fail = (error, extra) => Object.assign({ ok: false, error }, extra || {});
  const ok = (extra) => Object.assign({ ok: true }, extra || {});
  const publicUser = (u) => { if (!u) return null; const c = clone(u); delete c.hash; delete c.salt; return c; };

  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/;
  const roomList = () => load().rooms || ROOMS;
  function enrichMandate(d, m) {
    const st = d.students.find((x) => x.id === m.studentId) || {};
    return Object.assign(clone(m), { name: st.name || '', email: st.email || '', cne: st.cne || '', filiere: st.filiere || '', niveau: st.niveau || '', annee: st.niveau || '', phone: st.phone || '' });
  }
  const memberCountOf = (d, clubId) => d.adhesions.filter((a) => a.clubId === clubId && a.status === 'active').length;
  function clubView(d, c) {
    const o = clone(c);
    o.bureau = c.bureau.map((b) => enrichMandate(d, b));
    o.bureauHistory = (c.bureauHistory || []).map((b) => enrichMandate(d, b));
    o.memberCount = memberCountOf(d, c.id);
    return o;
  }
  /** finds a student by id or CNE; an unknown CNE with name + e-mail describes a NEW student (isNew, committed by the caller). */
  function resolveStudent(d, data) {
    data = data || {};
    if (data.studentId) { const st = d.students.find((x) => x.id === data.studentId); return st ? { st } : { error: 'Étudiant introuvable.' }; }
    const cne = String(data.cne || '').trim().toUpperCase();
    if (!cne) return { error: 'Le CNE est obligatoire.', field: 'cne' };
    const ex = d.students.find((x) => String(x.cne).toUpperCase() === cne);
    if (ex) return { st: ex };
    if (!/^[A-Z0-9]{8,12}$/.test(cne)) return { error: 'CNE invalide (8 à 12 caractères, lettres et chiffres).', field: 'cne' };
    const name = String(data.name || '').trim();
    const email = String(data.email || '').trim().toLowerCase();
    if (name.length < 3) return { error: 'CNE inconnu : le nom de l’étudiant est requis pour créer sa fiche.', field: 'name' };
    if (!EMAIL_RE.test(email)) return { error: 'Adresse e-mail invalide.', field: 'email' };
    if (d.students.some((x) => x.email.toLowerCase() === email) || d.users.some((x) => x.email.toLowerCase() === email)) return { error: 'Cette adresse e-mail est déjà utilisée.', field: 'email' };
    const nm = splitName(name);
    const st = { id: uid('st'), cne, name, firstName: nm.firstName, lastName: nm.lastName, email, filiere: data.filiere || '', niveau: data.niveau || '', annee: acadYear(clock.todayISO()), phone: data.phone || '', sexe: data.sexe || '', cin: data.cin || '', birthDate: data.birthDate || '', photo: null, userId: null, createdAt: clock.now().getTime() };
    return { st, isNew: true };
  }
  const inAde = (d, studentId) => d.adeMembers.find((m) => m.studentId === studentId);
  function clubOf(d, studentId) {
    const a = d.adhesions.find((x) => x.studentId === studentId && x.status === 'active');
    if (a) { const c = d.clubs.find((x) => x.id === a.clubId); return c ? c.name : a.clubId; }
    const c = d.clubs.find((x) => x.bureau.some((b) => b.studentId === studentId));
    return c ? c.name : null;
  }
  /** account ↔ student rules: club / ADE accounts belong to a student (same e-mail), one account per student, never club+ADE. */
  function checkStudentLink(d, role, studentId, email, exceptUserId) {
    const needs = role === 'club' || role === 'ade';
    if (!studentId) return needs ? { error: 'Un compte « Bureau de club » ou « ADE » doit être lié à un étudiant (CNE).', field: 'cne' } : null;
    if (!needs) return { error: 'Seuls les comptes « Bureau de club » et « ADE » sont liés à un étudiant.', field: 'cne' };
    const st = d.students.find((x) => x.id === studentId);
    if (!st) return { error: 'Étudiant introuvable.', field: 'cne' };
    if (st.userId && st.userId !== exceptUserId) return { error: 'Cet étudiant possède déjà un compte : une personne ne peut avoir qu’un seul rôle.', field: 'cne' };
    if (email && st.email.toLowerCase() !== String(email).toLowerCase()) return { error: `L’adresse doit correspondre à celle de la fiche étudiant (${st.email}).`, field: 'email' };
    if (role === 'ade') { const cn = clubOf(d, studentId); if (cn) return { error: `Cet étudiant est membre du club « ${cn} » : il ne peut pas avoir un compte ADE.`, field: 'cne' }; }
    if (role === 'club' && inAde(d, studentId)) return { error: 'Cet étudiant est membre du bureau ADE : il ne peut pas avoir un compte de club.', field: 'cne' };
    return null;
  }
  const canManageClub = (by, clubId) => !by || !by.role || by.role === 've' || (by.role === 'club' && by.clubId === clubId);

  /* ----------------------------------------------------------------- audit */
  function audit(d, by, action, target, detail) { d.audit.push({ at: clock.now().getTime(), by: by ? by.id || by : null, action, target, detail: detail || '' }); if (d.audit.length > 1000) d.audit.splice(0, d.audit.length - 1000); }

  /* ------------------------------------------------------------------ auth */
  const csrfToken = () => (N7SL.api && N7SL.api.csrf && N7SL.api.csrf()) || (global.n7Snapshot && global.n7Snapshot.csrf) || '';
  async function postJson(path, body, withCsrf) {
    try {
      const res = await fetch('./api/public/' + path, { method: 'POST', credentials: 'same-origin', headers: Object.assign({ 'Content-Type': 'application/json' }, withCsrf ? { 'X-CSRF-Token': csrfToken() } : {}), body: JSON.stringify(body) });
      return await res.json();
    } catch (e) { return { ok: false, error: 'Connexion au serveur impossible.' }; }
  }
  const auth = {
    ROLES,
    DEMO_PASSWORD,
    hash: sha,
    async login(email, password) {
      try {
        const res = await fetch('./api/public/login.php', {
          method: 'POST', headers: {'Content-Type':'application/json'},
          body: JSON.stringify({email, password})
        });
        const data = await res.json();
        if (!data.ok) return data;
        return {ok:true, user:{role:data.actor.portal}};
      } catch {
        return {ok:false, error:'Connexion au serveur impossible.'};
      }
    },
    async logout() {
      const res = await fetch('./api/public/logout.php', {method:'POST', credentials:'same-origin', headers:{'X-CSRF-Token': csrfToken()}});
      if (!res.ok || !(await res.json()).ok) throw new Error('Déconnexion impossible');
    },
    current() {
      const a = global.n7Actor;
      if (!a) return null;
      const base = {id:'db-'+a.id_personne, role:a.portal, wf:a.role_workflow, name:a.prenom+' '+a.nom,
        initials:a.prenom[0]+a.nom[0], title:(a.role_workflow === 'SG' ? ROLES.sg : ROLES[a.portal]).label, email:a.email,
        firstName:a.prenom, lastName:a.nom, prefs:{}, status:'active', mustChange: !!a.doit_changer_mdp,
        clubId:a.clubs_diriges[0] ? String(a.clubs_diriges[0].id_club) : undefined, studentId:a.id_etudiant ? 'st-'+a.id_etudiant : undefined};
      // Profil à jour (nom, téléphone, préférences, photo…) tel que le serveur l'a enregistré
      const rec = store.serverMode && N7SL.users && N7SL.users.get ? N7SL.users.get(base.id) : null;
      if (rec) ['name', 'firstName', 'lastName', 'initials', 'phone', 'sexe', 'birthDate', 'cin', 'prefs', 'photo', 'grade', 'dept', 'office', 'fonction', 'service', 'phoneInternal'].forEach((k) => { if (rec[k] !== undefined) base[k] = rec[k]; });
      return base;
    },
    homeFor(user) { return (ROLES[user.role] || ROLES.club).home; },
    /** Redirects when there is no session or the role is not allowed. Returns true when the page may render. */
    guard(roles) {
      const u = auth.current();
      const loc = global.location;
      if (!u) {
        if (loc) { const page = (loc.pathname.split('/').pop() || 'index.html') + (loc.hash || ''); loc.replace(`auth.html?next=${encodeURIComponent(page)}`); }
        return false;
      }
      if (roles && roles.indexOf(u.role) < 0) { if (loc) loc.replace(auth.homeFor(u)); return false; }
      N7SL.currentUser = u;
      return true;
    },
    /** Changement de mot de passe (compte connecté) : vérifié et enregistré par le serveur. */
    async changePassword(userId, current, next) {
      const bad = auth.passwordProblem(next);
      if (bad) return fail(bad, { field: 'nouveau' });
      if (next === current) return fail('Le nouveau mot de passe doit être différent de l’actuel.', { field: 'nouveau' });
      const r = await postJson('mot_de_passe.php', { action: 'changer', actuel: current, nouveau: next }, true);
      if (!r.ok) return fail(r.error, r.field ? { field: r.field } : undefined);
      if (global.n7Actor) global.n7Actor.doit_changer_mdp = false;
      return ok();
    },
    passwordProblem(pw) { pw = String(pw || ''); return pw.length < 8 || !/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw) ? '8 caractères minimum, avec une majuscule, une minuscule et un chiffre.' : ''; },
    /** Toujours ok (pas d'énumération de comptes) : le lien est envoyé par le serveur, jamais renvoyé au navigateur. */
    async requestReset(email) {
      const r = await postJson('mot_de_passe.php', { action: 'demander', email: String(email || '').trim() }, false);
      if (!r.ok) return fail(r.error);
      return ok();
    },
    async resetPassword(token, next) {
      const bad = auth.passwordProblem(next);
      if (bad) return fail(bad, { field: 'nouveau' });
      const r = await postJson('mot_de_passe.php', { action: 'confirmer', token: String(token || ''), nouveau: next }, false);
      if (!r.ok) return fail(r.error, r.field ? { field: r.field } : undefined);
      return ok();
    },
  };

  /* ----------------------------------------------------------------- users */
  const users = {
    ROLES,
    list(filter) {
      filter = filter || {};
      let l = load().users.map(publicUser);
      if (filter.role) l = l.filter((u) => (Array.isArray(filter.role) ? filter.role.includes(u.role) : u.role === filter.role));
      if (filter.status) l = l.filter((u) => u.status === filter.status);
      if (filter.clubId) l = l.filter((u) => u.clubId === filter.clubId);
      if (filter.q) { const q = String(filter.q).toLowerCase(); l = l.filter((u) => `${u.name} ${u.email} ${u.title}`.toLowerCase().includes(q)); }
      return l;
    },
    get(id) { return publicUser(load().users.find((u) => u.id === id)); },
    byEmail(email) { return publicUser(load().users.find((u) => u.email.toLowerCase() === String(email).toLowerCase())); },
    /** creates an account with a temporary password (returned once). */
    create(data, by) {
      if (store.serverMode) return N7SL.api.users.create(data, by);
      const name = String(data.name || '').trim();
      const email = String(data.email || '').trim().toLowerCase();
      if (name.length < 3) return fail('Nom trop court.');
      if (!EMAIL_RE.test(email)) return fail('Adresse e-mail invalide.');
      if (!ROLES[data.role]) return fail('Rôle inconnu.');
      const d = load();
      if (d.users.some((u) => u.email.toLowerCase() === email)) return fail('Un compte existe déjà avec cette adresse.');
      if (data.role === 'club' && !d.clubs.some((c) => c.id === data.clubId)) return fail('Un club est requis pour un compte de bureau de club.');
      const pw = data.password || tempPassword();
      const salt = randomToken(12);
      const user = { id: uid('u'), name, email, role: data.role, initials: name.replace(/^(Pr\.|Dr\.|Mme|M\.)\s+/, '').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase(), title: data.title || '', status: data.status === 'suspended' ? 'suspended' : 'active', salt, hash: hashPassword(pw, salt), mustChange: data.mustChange !== false, failed: 0, lockedUntil: 0, lastLogin: 0, createdAt: clock.now().getTime(), prefs: {} };
      ['clubId', 'clubIds', 'grade', 'dept', 'phone', 'studentId', 'sexe', 'birthDate', 'cin', 'photo', 'office', 'fonction', 'service', 'phoneInternal'].forEach((k) => { if (data[k] != null) user[k] = data[k]; });
      { const nm = splitName(name); user.firstName = data.firstName || nm.firstName; user.lastName = data.lastName || nm.lastName; }
      if (data.role === 'parrain' && Array.isArray(data.clubIds) && data.clubIds.length > 1) return fail('Un parrain ne peut encadrer qu\'un seul club.');
      { const bad = checkStudentLink(d, data.role, data.studentId, email, null); if (bad) return fail(bad.error, { field: bad.field }); }
      commit((dd) => { dd.users.push(user); if (user.studentId) { const st = dd.students.find((x) => x.id === user.studentId); if (st) st.userId = user.id; } if (user.role === 'parrain' && user.clubIds && user.clubIds.length) { const cid = user.clubIds[0]; user.clubIds = [cid]; const c = dd.clubs.find((x) => x.id === cid); if (c && !c.parrainIds.includes(user.id)) c.parrainIds.push(user.id); } audit(dd, by, 'user.create', user.id, `${user.role} ${user.email}`); });
      return ok({ user: publicUser(user), temporaryPassword: pw });
    },
    update(id, patch, by) {
      if (store.serverMode) return N7SL.api.users.update(id, patch, by);
      const d = load();
      const u = d.users.find((x) => x.id === id);
      if (!u) return fail('Compte introuvable.');
      if (patch.email != null) {
        const email = String(patch.email).trim().toLowerCase();
        if (!EMAIL_RE.test(email)) return fail('Adresse e-mail invalide.');
        if (d.users.some((x) => x.id !== id && x.email.toLowerCase() === email)) return fail('Un compte existe déjà avec cette adresse.');
      }
      if (patch.role && !ROLES[patch.role]) return fail('Rôle inconnu.');
      if (by && by.id === id && patch.status === 'suspended') return fail('Vous ne pouvez pas suspendre votre propre compte.');
      if (by && by.id === id && patch.role && patch.role !== u.role) return fail('Vous ne pouvez pas modifier votre propre rôle.');
      if ((patch.role || u.role) === 'parrain' && Array.isArray(patch.clubIds) && patch.clubIds.length > 1) return fail('Un parrain ne peut encadrer qu\'un seul club.');
      if (['role', 'studentId', 'email'].some((k) => patch[k] !== undefined)) {
        const role = patch.role || u.role; const sid = patch.studentId !== undefined ? patch.studentId : u.studentId;
        const bad = checkStudentLink(d, role, sid, patch.email != null ? patch.email : u.email, id);
        if (bad) return fail(bad.error, { field: bad.field });
      }
      commit((dd) => {
        const x = dd.users.find((y) => y.id === id);
        if (patch.studentId !== undefined && patch.studentId !== x.studentId) { dd.students.forEach((st) => { if (st.userId === id) st.userId = null; }); x.studentId = patch.studentId || null; const nst = x.studentId && dd.students.find((st) => st.id === x.studentId); if (nst) nst.userId = id; }
        ['name', 'title', 'role', 'status', 'clubId', 'clubIds', 'grade', 'dept', 'phone', 'prefs', 'sexe', 'birthDate', 'cin', 'photo', 'office', 'fonction', 'service', 'phoneInternal', 'firstName', 'lastName'].forEach((k) => { if (patch[k] !== undefined) x[k] = patch[k]; });
        if ((patch.firstName !== undefined || patch.lastName !== undefined) && !patch.name) { const pre = splitName(x.name).prefix; x.name = `${pre ? `${pre} ` : ''}${x.firstName || ''} ${x.lastName || ''}`.trim(); x.initials = initialsOf(x.name); const st = x.studentId && dd.students.find((y) => y.id === x.studentId); if (st) { st.name = x.name; st.firstName = x.firstName; st.lastName = x.lastName; } }
        if (patch.email != null) x.email = String(patch.email).trim().toLowerCase();
        if (patch.name) x.initials = x.name.replace(/^(Pr\.|Dr\.|Mme|M\.)\s+/, '').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
        if (x.role === 'parrain' && patch.clubIds) dd.clubs.forEach((c) => { const has = c.parrainIds.includes(x.id); const want = patch.clubIds.includes(c.id); if (want && !has) c.parrainIds.push(x.id); if (!want && has) c.parrainIds = c.parrainIds.filter((p) => p !== x.id); });
        audit(dd, by, 'user.update', id, Object.keys(patch).join(','));
      });
      return ok({ user: users.get(id) });
    },
    remove(id, by) {
      if (store.serverMode) return N7SL.api.users.remove(id, by);
      const d = load();
      const u = d.users.find((x) => x.id === id);
      if (!u) return fail('Compte introuvable.');
      if (by && by.id === id) return fail('Vous ne pouvez pas supprimer votre propre compte.');
      if (u.role === 've' && d.users.filter((x) => x.role === 've' && x.status === 'active').length <= 1) return fail('Il doit rester au moins un administrateur actif.');
      commit((dd) => { dd.users = dd.users.filter((x) => x.id !== id); dd.clubs.forEach((c) => { c.parrainIds = c.parrainIds.filter((p) => p !== id); c.bureau.forEach((b) => { if (b.userId === id) b.userId = null; }); }); dd.adeMembers.forEach((m) => { if (m.userId === id) m.userId = null; }); dd.students.forEach((st) => { if (st.userId === id) st.userId = null; }); audit(dd, by, 'user.remove', id, u.email); });
      return ok();
    },
    resetPassword(id, by) {
      if (store.serverMode) return N7SL.api.users.resetPassword(id, by);
      const d = load();
      if (!d.users.find((x) => x.id === id)) return fail('Compte introuvable.');
      const pw = tempPassword();
      commit((dd) => { const x = dd.users.find((y) => y.id === id); x.salt = randomToken(12); x.hash = hashPassword(pw, x.salt); x.mustChange = true; x.failed = 0; x.lockedUntil = 0; audit(dd, by, 'user.resetPassword', id); });
      return ok({ temporaryPassword: pw });
    },
    clearMustChange(id) { commit((d) => { const u = d.users.find((x) => x.id === id); if (u) u.mustChange = false; }); },
    counts() {
      const l = load().users;
      return { total: l.length, active: l.filter((u) => u.status === 'active').length, suspended: l.filter((u) => u.status !== 'active').length, club: l.filter((u) => u.role === 'club').length, parrain: l.filter((u) => u.role === 'parrain').length, ade: l.filter((u) => u.role === 'ade').length, direction: l.filter((u) => u.role === 'vd' || u.role === 'sg' || u.role === 've').length };
    },
  };

  /* ----------------------------------------------------------------- clubs */
  const clubs = {
    BUREAU_MAX, UNIQUE_POSTS,
    list() { const d = load(); return d.clubs.map((c) => clubView(d, c)); },
    get(id) { const d = load(); const c = d.clubs.find((x) => x.id === id); return c ? clubView(d, c) : undefined; },
    /** data: name, short, category, description, email, logo, parrainId, president{Name,Email,Cne,Filiere,Niveau} */
    create(data, by) {
      if (store.serverMode) return N7SL.api.clubs.create(data, by);
      const name = String(data.name || '').trim();
      if (name.length < 3) return fail('Nom du club trop court.', { field: 'name' });
      const d = load();
      if (d.clubs.some((c) => c.name.toLowerCase() === name.toLowerCase())) return fail('Un club porte déjà ce nom.', { field: 'name' });
      if (data.email && !EMAIL_RE.test(String(data.email).trim())) return fail('Adresse e-mail du club invalide.', { field: 'email' });
      const id = `club-${name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24)}-${Math.random().toString(36).slice(2, 5)}`;
      const club = { id, name, short: String(data.short || '').toUpperCase(), category: data.category || '', description: data.description || '', email: String(data.email || '').trim().toLowerCase(), logo: data.logo || null, createdAt: data.createdAt || clock.todayISO(), parrainIds: data.parrainId ? [data.parrainId] : [], bureau: [], bureauHistory: [], status: 'active' };
      const hasPres = !!(data.presidentName || data.presidentEmail || data.presidentCne || data.presidentId);
      let rs = null;
      if (hasPres) {
        rs = resolveStudent(d, { studentId: data.presidentId, cne: data.presidentCne, name: data.presidentName, email: data.presidentEmail, filiere: data.presidentFiliere, niveau: data.presidentNiveau });
        if (rs.error) return fail(rs.error, { field: rs.field ? `president${rs.field[0].toUpperCase()}${rs.field.slice(1)}` : undefined });
        if (rs.st.userId) return fail('Cet étudiant possède déjà un compte : une personne ne peut avoir qu’un seul rôle.', { field: 'presidentCne' });
        if (inAde(d, rs.st.id)) return fail('Cet étudiant est membre du bureau ADE : il ne peut pas présider un club.', { field: 'presidentCne' });
        if (d.users.some((u) => u.email.toLowerCase() === rs.st.email.toLowerCase())) return fail('Un compte existe déjà avec l’adresse du président.', { field: 'presidentEmail' });
      }
      commit((dd) => { dd.clubs.push(club); if (rs && rs.isNew) dd.students.push(rs.st); if (data.parrainId) { const p = dd.users.find((u) => u.id === data.parrainId); if (p) { p.clubIds = (p.clubIds || []).concat(id); } } audit(dd, by, 'club.create', id, name); });
      let temp = null;
      if (rs) {
        const ur = users.create({ name: rs.st.name, email: rs.st.email, role: 'club', clubId: id, studentId: rs.st.id, title: `Président(e) · ${name}` }, by);
        if (!ur.ok) { commit((dd) => { dd.clubs = dd.clubs.filter((c) => c.id !== id); if (rs.isNew) dd.students = dd.students.filter((x) => x.id !== rs.st.id); }); return ur; }
        temp = ur.temporaryPassword;
        commit((dd) => {
          const c = dd.clubs.find((x) => x.id === id);
          c.bureau.push({ id: `${id}-b0`, studentId: rs.st.id, poste: 'Président(e)', year: acadYear(clock.todayISO()), start: clock.todayISO(), end: null, userId: ur.user.id });
          dd.adhesions.push({ id: uid('adh'), clubId: id, studentId: rs.st.id, fonction: 'Président(e)', date: clock.todayISO(), endDate: null, status: 'active' });
        });
      }
      return ok({ club: clubs.get(id), temporaryPassword: temp });
    },
    update(id, patch, by) {
      if (store.serverMode) return N7SL.api.clubs.update(id, patch, by);
      const d = load();
      if (!d.clubs.find((c) => c.id === id)) return fail('Club introuvable.');
      if (by && by.role === 'club') {
        if (by.clubId !== id) return fail('Action non autorisée.');
        if (Object.keys(patch).some((k) => !['email', 'description', 'logo'].includes(k))) return fail('Le bureau du club ne peut modifier que l’e-mail, la description et le logo.');
      } else if (by && by.role && by.role !== 've') return fail('Action non autorisée.');
      if (patch.name != null) {
        const n = String(patch.name).trim();
        if (n.length < 3) return fail('Nom du club trop court.', { field: 'name' });
        if (d.clubs.some((c) => c.id !== id && c.name.toLowerCase() === n.toLowerCase())) return fail('Un club porte déjà ce nom.', { field: 'name' });
      }
      if (patch.email && !EMAIL_RE.test(String(patch.email).trim())) return fail('Adresse e-mail du club invalide.', { field: 'email' });
      commit((dd) => { const c = dd.clubs.find((x) => x.id === id); ['name', 'short', 'category', 'description', 'status', 'email', 'logo'].forEach((k) => { if (patch[k] !== undefined) c[k] = k === 'email' ? String(patch[k]).trim().toLowerCase() : patch[k]; }); audit(dd, by, 'club.update', id); });
      return ok({ club: clubs.get(id) });
    },
    /** m: {studentId | cne(+name,email,filiere,niveau for a new student), poste, year?} - becomes a Mandat_club. */
    addBureauMember(clubId, m, by) {
      if (store.serverMode) return N7SL.api.bureau.add(clubId, m, by);
      const d = load();
      const c = d.clubs.find((x) => x.id === clubId);
      if (!c) return fail('Club introuvable.');
      if (!canManageClub(by, clubId)) return fail('Action non autorisée.');
      if (!String(m.poste || '').trim()) return fail('Le poste est obligatoire.', { field: 'poste' });
      m = Object.assign({}, m, { poste: canonPoste(m.poste) });
      const rs = resolveStudent(d, m);
      if (rs.error) return fail(rs.error, { field: rs.field });
      const st = rs.st;
      if (c.bureau.some((b) => b.studentId === st.id)) return fail('Cette personne fait déjà partie du bureau.');
      if (UNIQUE_POSTS.includes(m.poste) && c.bureau.some((b) => b.poste === m.poste)) return fail(`Le poste « ${m.poste} » est déjà occupé.`, { field: 'poste' });
      if (inAde(d, st.id)) return fail('Cet étudiant est membre du bureau ADE : il ne peut pas appartenir à un club.', { field: 'cne' });
      const member = { id: uid(`${clubId}-b`), studentId: st.id, poste: m.poste, year: m.year || acadYear(clock.todayISO()), start: m.start || clock.todayISO(), end: null, userId: null };
      commit((dd) => {
        if (rs.isNew) dd.students.push(rs.st);
        dd.clubs.find((x) => x.id === clubId).bureau.push(member);
        const a = dd.adhesions.find((x) => x.clubId === clubId && x.studentId === st.id && x.status === 'active');
        if (a) a.fonction = m.poste; else dd.adhesions.push({ id: uid('adh'), clubId, studentId: st.id, fonction: m.poste, date: clock.todayISO(), endDate: null, status: 'active' });
        audit(dd, by, 'club.bureau.add', clubId, `${st.cne} ${m.poste}`);
      });
      return ok({ member: enrichMandate(load(), member) });
    },
    /** ends the mandate (kept in bureauHistory). */
    removeBureauMember(clubId, memberId, by) {
      if (store.serverMode) return N7SL.api.bureau.remove(clubId, memberId, by);
      const c = load().clubs.find((x) => x.id === clubId);
      if (!c) return fail('Club introuvable.');
      if (!canManageClub(by, clubId)) return fail('Action non autorisée.');
      const b = c.bureau.find((x) => x.id === memberId);
      if (!b) return fail('Membre introuvable.');
      commit((dd) => {
        const cc = dd.clubs.find((x) => x.id === clubId);
        cc.bureau = cc.bureau.filter((x) => x.id !== memberId);
        cc.bureauHistory = (cc.bureauHistory || []).concat(Object.assign({}, b, { end: clock.todayISO() }));
        const a = dd.adhesions.find((x) => x.clubId === clubId && x.studentId === b.studentId && x.status === 'active');
        if (a) a.fonction = 'Membre';
        audit(dd, by, 'club.bureau.remove', clubId, b.studentId);
      });
      return ok();
    },
    bureauHistory(clubId) { const d = load(); const c = d.clubs.find((x) => x.id === clubId); return c ? (c.bureauHistory || []).map((b) => enrichMandate(d, b)) : []; },
    members(clubId, opts) { return adhesions.list({ clubId, status: (opts && opts.status) || 'active' }); },
    remove(id, by) {
      if (store.serverMode) return N7SL.api.clubs.remove(id, by);
      const d = load();
      if (d.requests.some((r) => r.clubId === id && ACTIVE_STATUSES.includes(r.status))) return fail('Ce club a des dossiers en cours : suspendez-le plutôt que de le supprimer.');
      commit((dd) => { dd.clubs = dd.clubs.filter((c) => c.id !== id); dd.adhesions = dd.adhesions.filter((a) => a.clubId !== id); audit(dd, by, 'club.remove', id); });
      return ok();
    },
    parrains(clubId) { const c = load().clubs.find((x) => x.id === clubId); return c ? c.parrainIds.map((p) => users.get(p)).filter(Boolean) : []; },
    forParrain(userId) { const d = load(); return d.clubs.filter((c) => c.parrainIds.includes(userId)).map((c) => clubView(d, c)); },
  };

  /* ------------------------------------------------------------- ADE roster */
  const ade = {
    UNIQUE_POSTS,
    get ENVELOPE() { return budget.currentAmount(); },
    list(opts) { const d = load(); let l = d.adeMembers.map((m) => enrichMandate(d, m)); if (opts && opts.history) l = l.concat(d.adeHistory.map((m) => enrichMandate(d, m))); return l; },
    history() { const d = load(); return d.adeHistory.map((m) => enrichMandate(d, m)); },
    /** m: {studentId | cne(+name,email,filiere,niveau), poste, year?, mandateStart?, invite?} - becomes a Mandat_ADE. */
    add(m, by) {
      if (store.serverMode) return N7SL.api.ade.add(m, by);
      const d = load();
      if (by && by.role && !['ve', 'ade'].includes(by.role)) return fail('Action non autorisée.');
      if (!String(m.poste || '').trim()) return fail('Le poste est obligatoire.', { field: 'poste' });
      m = Object.assign({}, m, { poste: canonPoste(m.poste) });
      const rs = resolveStudent(d, m);
      if (rs.error) return fail(rs.error, { field: rs.field });
      const st = rs.st;
      if (inAde(d, st.id)) return fail('Cette personne fait déjà partie du bureau ADE.');
      if (UNIQUE_POSTS.includes(m.poste) && d.adeMembers.some((x) => x.poste === m.poste)) return fail(`Le poste « ${m.poste} » est déjà occupé.`, { field: 'poste' });
      const cn = clubOf(d, st.id);
      if (cn) return fail(`Cet étudiant est membre du club « ${cn} » : un étudiant ne peut pas appartenir à la fois à un club et à l’ADE.`, { field: 'cne' });
      if (m.invite && st.userId) return fail('Cet étudiant possède déjà un compte.', { field: 'invite' });
      const member = { id: uid('ade'), studentId: st.id, poste: m.poste, year: m.year || acadYear(clock.todayISO()), start: m.mandateStart || clock.todayISO(), end: null, userId: null };
      commit((dd) => { if (rs.isNew) dd.students.push(rs.st); if (m.phone) { const x = dd.students.find((y) => y.id === st.id) || rs.st; x.phone = m.phone; } });
      let temp = null;
      if (m.invite) { const ur = users.create({ name: st.name, email: st.email, role: 'ade', studentId: st.id, title: `${m.poste} ADE` }, by); if (ur.ok) { member.userId = ur.user.id; temp = ur.temporaryPassword; } else return ur; }
      commit((dd) => { dd.adeMembers.push(member); audit(dd, by, 'ade.add', member.id, st.cne); });
      return ok({ member: enrichMandate(load(), member), temporaryPassword: temp });
    },
    update(id, patch, by) {
      if (store.serverMode) return N7SL.api.ade.update(id, patch, by);
      const d = load();
      const cur = d.adeMembers.find((x) => x.id === id);
      if (!cur) return fail('Membre introuvable.');
      if (patch.poste) patch = Object.assign({}, patch, { poste: canonPoste(patch.poste) });
      if (patch.poste && UNIQUE_POSTS.includes(patch.poste) && d.adeMembers.some((x) => x.id !== id && x.poste === patch.poste)) return fail(`Le poste « ${patch.poste} » est déjà occupé.`, { field: 'poste' });
      commit((dd) => { const x = dd.adeMembers.find((y) => y.id === id); ['poste', 'year', 'start'].forEach((k) => { if (patch[k] !== undefined) x[k] = patch[k]; }); if (patch.phone !== undefined) { const st = dd.students.find((y) => y.id === x.studentId); if (st) st.phone = patch.phone; } audit(dd, by, 'ade.update', id); });
      return ok();
    },
    /** ends the mandate (kept in adeHistory). */
    remove(id, by) {
      if (store.serverMode) return N7SL.api.ade.remove(id, by);
      const m = load().adeMembers.find((x) => x.id === id);
      if (!m) return fail('Membre introuvable.');
      commit((d) => { d.adeMembers = d.adeMembers.filter((x) => x.id !== id); d.adeHistory.push(Object.assign({}, m, { end: clock.todayISO() })); audit(d, by, 'ade.remove', id); });
      return ok();
    },
    profile() { return clone(load().adeProfile); },
    updateProfile(patch, by) {
      if (store.serverMode) return N7SL.api.ade.updateProfile(patch, by);
      if (by && by.role && !['ve', 'ade'].includes(by.role)) return fail('Action non autorisée.');
      if (patch.name != null && String(patch.name).trim().length < 3) return fail('Nom trop court.', { field: 'name' });
      if (patch.email && !EMAIL_RE.test(String(patch.email).trim())) return fail('Adresse e-mail invalide.', { field: 'email' });
      commit((d) => { ['name', 'short', 'year', 'email', 'logo', 'description'].forEach((k) => { if (patch[k] !== undefined) d.adeProfile[k] = patch[k]; }); audit(d, by, 'ade.profile', 'ade'); });
      return ok({ profile: ade.profile() });
    },
  };

  /* ----------------------------------------------------------------- rooms */
  const slugCode = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20);
  const roomLabel = (r) => (r.type === 'espace' ? r.name : `${r.name} (${r.capacity} places)`);
  const rooms = {
    TYPES: ['amphi', 'td', 'espace'],
    list(opts) { let l = roomList(); if (opts && opts.available) l = l.filter((r) => r.available !== false); return clone(l); },
    get(id) { return clone(roomList().find((r) => r.id === id)); },
    byLabel(label) { return clone(roomList().find((r) => r.label === label || r.name === label)); },
    createSeries(data, by) { return store.serverMode ? N7SL.api.rooms.createSeries(data, by) : fail('Création en série réservée au serveur.'); },
    create(data, by) {
      if (store.serverMode) return N7SL.api.rooms.create(data, by);
      if (by && by.role && !['ve', 'vd', 'sg'].includes(by.role)) return fail('Action non autorisée.');
      const name = String(data.name || '').trim();
      const code = slugCode(data.code || name);
      if (name.length < 2) return fail('Nom de salle requis.', { field: 'name' });
      if (!code) return fail('Code de salle requis.', { field: 'code' });
      if (roomList().some((r) => r.id === code)) return fail('Ce code de salle existe déjà.', { field: 'code' });
      const cap = Number(data.capacity);
      if (!(cap >= 1)) return fail('Capacité : 1 minimum.', { field: 'capacity' });
      const r = { id: code, name, capacity: cap, type: data.type || 'td', building: data.building || '', equipment: data.equipment || '', available: data.available !== false };
      r.label = roomLabel(r);
      commit((d) => { d.rooms.push(r); audit(d, by, 'room.create', code); });
      return ok({ room: clone(r) });
    },
    update(id, patch, by) {
      if (store.serverMode) return N7SL.api.rooms.update(id, patch, by);
      if (by && by.role && !['ve', 'vd', 'sg'].includes(by.role)) return fail('Action non autorisée.');
      const d = load();
      const cur = d.rooms.find((r) => r.id === id);
      if (!cur) return fail('Salle introuvable.');
      if (patch.capacity != null && !(Number(patch.capacity) >= 1)) return fail('Capacité : 1 minimum.', { field: 'capacity' });
      if (patch.name != null && String(patch.name).trim().length < 2) return fail('Nom de salle requis.', { field: 'name' });
      if (patch.available === false) {
        const n = d.bookings.filter((b) => b.roomId === id && b.date >= clock.todayISO() && b.status !== 'blocked').length;
        if (n) return fail(`${n} réservation(s) à venir : déplacez-les avant de rendre la salle indisponible.`, { field: 'available' });
      }
      commit((dd) => { const r = dd.rooms.find((x) => x.id === id); ['name', 'type', 'building', 'equipment', 'available'].forEach((k) => { if (patch[k] !== undefined) r[k] = patch[k]; }); if (patch.capacity != null) r.capacity = Number(patch.capacity); r.label = roomLabel(r); audit(dd, by, 'room.update', id); });
      return ok({ room: rooms.get(id) });
    },
    remove(id, by) {
      if (by && by.role && !['ve', 'vd', 'sg'].includes(by.role)) return fail('Action non autorisée.');
      const d = load();
      if (d.bookings.some((b) => b.roomId === id) || d.requests.some((r) => r.roomId === id || r.roomWishId === id)) return fail('Cette salle est référencée par des réservations ou des dossiers : rendez-la indisponible plutôt que de la supprimer.');
      commit((dd) => { dd.rooms = dd.rooms.filter((r) => r.id !== id); audit(dd, by, 'room.remove', id); });
      return ok();
    },
  };

  /* -------------------------------------------------------------- bookings */
  const overlap = (a0, a1, b0, b1) => a0 < b1 && b0 < a1;
  const bookings = {
    list(filter) {
      filter = filter || {};
      let l = load().bookings;
      if (filter.roomId) l = l.filter((b) => b.roomId === filter.roomId);
      if (filter.date) l = l.filter((b) => b.date === filter.date);
      if (filter.from) l = l.filter((b) => b.date >= filter.from);
      if (filter.to) l = l.filter((b) => b.date <= filter.to);
      if (filter.status) l = l.filter((b) => (Array.isArray(filter.status) ? filter.status.includes(b.status) : b.status === filter.status));
      return clone(l).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    },
    conflicts(roomId, date, start, end, excludeRequestId, excludeBookingId) {
      return clone(load().bookings.filter((b) => b.roomId === roomId && b.date === date && (excludeRequestId == null || b.requestId !== excludeRequestId)).filter((b) => b.id !== excludeBookingId && overlap(start, end, b.start, b.end)));
    },
    /** Situation d'une salle sur un créneau : réservations confirmées, demandes en cours de validation et blocages qui se chevauchent. */
    situation(roomId, date, start, end, excludeRequestId) {
      const all = bookings.conflicts(roomId, date, start, end, excludeRequestId);
      return { confirmed: all.filter((b) => b.status === 'confirmed'), pending: all.filter((b) => b.status === 'preBooked'), blocked: all.filter((b) => b.status === 'blocked') };
    },
    /** Plages libres les plus proches (même durée, entre 07:00 et 22:00) pour une salle : au plus une avant et une après l'horaire souhaité. */
    nearestFree(roomId, date, start, end, excludeRequestId, limit) {
      const toMin = (t) => { const p = String(t).split(':'); return (+p[0]) * 60 + (+p[1] || 0); };
      const toHm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
      const OPEN = 7 * 60, CLOSE = 22 * 60, dur = toMin(end) - toMin(start);
      if (!(dur > 0)) return [];
      const busy = load().bookings.filter((b) => b.roomId === roomId && b.date === date && (excludeRequestId == null || b.requestId !== excludeRequestId)).map((b) => [toMin(b.start), toMin(b.end)]).sort((a, b) => a[0] - b[0]);
      const gaps = []; let cur = OPEN;
      busy.forEach((iv) => { if (iv[0] > cur) gaps.push([cur, iv[0]]); cur = Math.max(cur, iv[1]); });
      if (cur < CLOSE) gaps.push([cur, CLOSE]);
      const want = toMin(start), out = [];
      gaps.forEach((g) => { if (g[1] - g[0] >= dur) { const s0 = Math.min(Math.max(want, g[0]), g[1] - dur); out.push({ start: toHm(s0), end: toHm(s0 + dur), gap: Math.abs(s0 - want) }); } });
      return out.sort((a, b) => a.gap - b.gap).slice(0, limit || 3);
    },
    /** Salles sans réservation confirmée ni blocage sur le créneau, de capacité suffisante, les plus proches de la capacité demandée d'abord. */
    freeRooms(date, start, end, attendance, excludeRequestId, exceptRoomId) {
      return roomList().filter((r) => r.available !== false && r.id !== exceptRoomId && !(attendance > 0 && attendance > r.capacity))
        .filter((r) => { const s = bookings.situation(r.id, date, start, end, excludeRequestId); return !s.confirmed.length && !s.blocked.length; })
        .sort((a, b) => Math.abs(a.capacity - (attendance || 0)) - Math.abs(b.capacity - (attendance || 0)));
    },
    block(data, by) {
      if (store.serverMode) return N7SL.api.roomBlocks.block(data, by);
      if (!roomList().some((r) => r.id === data.roomId)) return fail('Salle inconnue.');
      if (!data.date || data.date < clock.todayISO()) return fail('La date ne peut pas être dans le passé.');
      if (!data.start || !data.end || data.end <= data.start) return fail('La fin doit être après le début.');
      if (String(data.reason || '').trim().length < 5) return fail('Motif requis (5 caractères minimum).');
      const c = bookings.conflicts(data.roomId, data.date, data.start, data.end);
      if (c.length) return fail('Ce créneau chevauche déjà une réservation ou un blocage.', { conflicts: c });
      const b = { id: uid('bk'), roomId: data.roomId, requestId: null, date: data.date, start: data.start, end: data.end, status: 'blocked', reason: data.reason.trim(), createdBy: by && by.id ? by.id : null, createdAt: clock.now().getTime() };
      commit((d) => { d.bookings.push(b); audit(d, by, 'booking.block', b.id, `${b.roomId} ${b.date}`); });
      return ok({ booking: b });
    },
    unblock(id, by) {
      if (store.serverMode) return N7SL.api.roomBlocks.unblock(id, by);
      const b = load().bookings.find((x) => x.id === id);
      if (!b || b.status !== 'blocked') return fail('Blocage introuvable.');
      commit((d) => { d.bookings = d.bookings.filter((x) => x.id !== id); audit(d, by, 'booking.unblock', id); });
      return ok();
    },
    forRequest(requestId) { return clone(load().bookings.find((b) => b.requestId === requestId)); },
    allForRequest(requestId) { return clone(load().bookings.filter((b) => b.requestId === requestId)); },
  };

  /* -------------------------------------------------------- notifications */
  function notifType(text) {
    const t = String(text);
    if (/refusé/.test(t)) return 'refus';
    if (/corrigé|corriger|modifiée/.test(t)) return 'revision';
    if (/validée|Logistique validée/.test(t)) return 'validation';
    if (/Bilan/.test(t)) return 'bilan';
    return 'workflow';
  }
  function notify(d, targets, text, requestId, type) {
    const ids = new Set();
    (targets.userIds || []).forEach((x) => ids.add(x));
    (targets.roles || []).forEach((r) => d.users.forEach((u) => { if (u.role === r && u.status === 'active') ids.add(u.id); }));
    if (targets.clubId) d.users.forEach((u) => { if (u.role === 'club' && u.clubId === targets.clubId) ids.add(u.id); });
    if (targets.parrainOfClub) { const c = d.clubs.find((x) => x.id === targets.parrainOfClub); if (c) c.parrainIds.forEach((p) => ids.add(p)); }
    if (!ids.size) return;
    d.notifications.push({ id: uid('n'), to: Array.from(ids), text, requestId: requestId || null, type: type || notifType(text), at: clock.now().getTime(), read: {} });
    if (d.notifications.length > 400) d.notifications.splice(0, d.notifications.length - 400);
  }
  const notifications = {
    list(user, opts) {
      opts = opts || {};
      let l = load().notifications.filter((n) => n.to.includes(user.id));
      if (opts.unreadOnly) l = l.filter((n) => !n.read[user.id]);
      return clone(l).sort((a, b) => b.at - a.at).slice(0, opts.limit || 50);
    },
    unreadCount(user) { return load().notifications.filter((n) => n.to.includes(user.id) && !n.read[user.id]).length; },
    markRead(user, id) { if (store.serverMode) return N7SL.api.notifications.markRead(user, id); commit((d) => { d.notifications.forEach((n) => { if (n.to.includes(user.id) && (!id || n.id === id)) n.read[user.id] = true; }); }); return ok(); },
  };

  /* -------------------------------------------------------------- requests */
  const requests = {
    STATUS, STAGE_ORDER,
    list(filter) {
      filter = filter || {};
      let l = load().requests;
      if (filter.status) l = l.filter((r) => (Array.isArray(filter.status) ? filter.status.includes(r.status) : r.status === filter.status));
      const hasClub = (r, cid) => r.clubId === cid || (Array.isArray(r.clubIds) && r.clubIds.includes(cid));
      if (filter.clubId) l = l.filter((r) => hasClub(r, filter.clubId));
      if (filter.clubIds) l = l.filter((r) => filter.clubIds.some((cid) => hasClub(r, cid)));
      if (filter.from) l = l.filter((r) => r.date >= filter.from);
      if (filter.to) l = l.filter((r) => r.date <= filter.to);
      if (filter.q) { const q = String(filter.q).toLowerCase(); const cl = load().clubs; l = l.filter((r) => `${r.id} ${r.title} ${(cl.find((c) => c.id === r.clubId) || {}).name || ''}`.toLowerCase().includes(q)); }
      const out = clone(l);
      const dir = filter.sort === 'date-desc' ? -1 : 1;
      out.sort((a, b) => dir * ((a.date + a.start).localeCompare(b.date + b.start)));
      return out;
    },
    get(id) { return clone(load().requests.find((r) => r.id === id)); },
    validate(data, opts) {
      const e = {};
      const t = String(data.title || '').trim();
      if (t.length < 5) e.title = 'Titre : 5 caractères minimum.';
      if (!data.date) e.date = 'Date obligatoire.';
      else if (!(opts && opts.allowPast) && data.date < clock.todayISO()) e.date = 'La date ne peut pas être dans le passé.';
      if (!data.start || !data.end) e.end = 'Horaires obligatoires.';
      else if (data.end <= data.start) e.end = 'La fin doit être après le début.';
      if (!(Number(data.attendance) >= 1)) e.attendance = 'Effectif : 1 minimum.';
      const room = roomList().find((r) => r.id === data.roomWishId);
      if (data.endDate && data.date) {
        if (data.endDate < data.date) e.endDate = 'La date de fin ne peut pas précéder le début.';
        else if (dayRange(data.date, data.endDate).length >= 31 && data.endDate > dayRange(data.date, data.endDate).slice(-1)[0]) e.endDate = 'Durée maximale : 31 jours.';
      }
      if (room && room.available === false) e.roomWishId = `${room.name} est actuellement indisponible.`;
      if (!room && !String(data.place || '').trim()) e.roomWishId = 'Choisissez une salle ou précisez le lieu.';
      if (room && Number(data.attendance) > room.capacity) e.attendance = `Effectif supérieur à la capacité (${room.capacity} places).`;
      if (data.budget != null && data.budget !== '' && Number(data.budget) < 0) e.budget = 'Budget invalide.';
      if (String(data.description || '').trim().length < 20) e.description = 'Description : 20 caractères minimum.';
      if (data.logistics && data.logistics.needed && String(data.logistics.detail || '').trim().length < 5) e.logistics = 'Précisez les besoins logistiques.';
      return e;
    },
    /** club creates a request. opts.draft saves without validation of description/date. */
    create(clubId, data, user, opts) {
      if (store.serverMode) return N7SL.api.requests.create(clubId, data, user, opts);
      opts = opts || {};
      const d = load();
      const club = d.clubs.find((c) => c.id === clubId);
      if (!club) return fail('Club introuvable.');
      if (!user || user.role !== 'club' || user.clubId !== clubId) return fail('Action réservée au bureau du club.');
      if (club.status !== 'active') return fail('Ce club est suspendu.');
      const errors = requests.validate(data);
      if (!opts.draft && Object.keys(errors).length) return fail('Le dossier est incomplet ou invalide.', { errors });
      if (opts.draft && String(data.title || '').trim().length < 3) return fail('Donnez au moins un titre au brouillon.', { errors: { title: 'Titre requis.' } });
      let id;
      const r = commit((dd) => {
        dd.seq.act += 1;
        id = `ACT-2026-${String(dd.seq.act).padStart(3, '0')}`;
        const now = clock.now().getTime();
        const req = {
          id, clubId, clubIds: Array.from(new Set([clubId].concat(Array.isArray(data.clubIds) ? data.clubIds : []).filter(Boolean))), parrainApprovals: {},
          title: String(data.title).trim(), type: data.type || 'Autre', roomWishId: data.roomWishId || null, place: data.place || '', date: data.date || '', endDate: data.endDate || data.date || '', objectives: String(data.objectives || '').trim(), audience: String(data.audience || '').trim(), speakers: String(data.speakers || '').trim(), start: data.start || '', end: data.end || '', attendance: Number(data.attendance) || 0, budget: Number(data.budget) || 0, description: String(data.description || '').trim(),
          logistics: { needed: false, detail: '' }, files: data.files || [],
          status: opts.draft ? 'draft' : 'pending_parrain', returnTo: null, note: '', createdBy: user.id, createdAt: now, updatedAt: now,
          ade: { subvention: 0, material: '', note: '' }, paper: { received: false, posters: 0, note: '' }, signatures: { vd: null, sg: null }, roomId: null, bilan: null,
          log: [{ at: now, by: user.id, action: 'created', stage: null, note: '' }],
        };
        if (!opts.draft) { req.log.push({ at: now, by: user.id, action: 'submitted', stage: null, note: '' }); req.clubIds.forEach((cid) => notify(dd, { parrainOfClub: cid }, `Nouveau dossier à viser : « ${req.title} » (${club.name}).`, id)); }
        dd.requests.push(req);
        audit(dd, user, 'request.create', id);
        return req;
      });
      return ok({ request: clone(r) });
    },
    update(id, patch, user) {
      if (store.serverMode) return N7SL.api.requests.update(id, patch, user);
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      if (!user || user.role !== 'club' || user.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      if (!['draft', 'revision'].includes(r.status)) return fail('Ce dossier n’est plus modifiable.');
      const merged = Object.assign({}, clone(r), patch, { logistics: patch.logistics || r.logistics });
      const errors = requests.validate(merged);
      if (r.status === 'revision' && Object.keys(errors).length) return fail('Le dossier est incomplet ou invalide.', { errors });
      commit((dd) => { const x = dd.requests.find((y) => y.id === id); ['title', 'type', 'roomWishId', 'place', 'date', 'endDate', 'objectives', 'audience', 'speakers', 'start', 'end', 'attendance', 'budget', 'description', 'logistics', 'files'].forEach((k) => { if (patch[k] !== undefined) x[k] = k === 'attendance' || k === 'budget' ? Number(patch[k]) || 0 : patch[k]; }); if (Array.isArray(patch.clubIds)) x.clubIds = Array.from(new Set([x.clubId].concat(patch.clubIds).filter(Boolean))); if (!x.endDate || x.endDate < x.date) x.endDate = x.date; x.updatedAt = clock.now().getTime(); });
      return ok({ request: requests.get(id), errors });
    },
    remove(id, user) {
      if (store.serverMode) return N7SL.api.requests.remove(id, user);
      const r = load().requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      if (!user || user.role !== 'club' || user.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      if (r.status !== 'draft') return fail('Seuls les brouillons peuvent être supprimés.');
      commit((d) => { d.requests = d.requests.filter((x) => x.id !== id); audit(d, user, 'request.remove', id); });
      return ok();
    },
    /** other active requests asking for the same room and an overlapping slot (ADE arbitration) */
    overlaps(id) {
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return [];
      const rid = r.roomId || r.roomWishId;
      if (!rid) return [];
      return clone(d.requests.filter((o) => o.id !== id && ACTIVE_STATUSES.includes(o.status) && (o.roomId || o.roomWishId) === rid && o.date <= (r.endDate || r.date) && r.date <= (o.endDate || o.date) && overlap(r.start, r.end, o.start, o.end)));
    },
    statusMeta(status) { return STATUS[status] || { label: status, tone: 'neutral', step: 0 }; },
  };

  /* -------------------------------------------------------------- workflow */
  function parrainPendingClubId(d, r, user) {
    if (!user || user.role !== 'parrain') return null;
    const cids = Array.isArray(r.clubIds) && r.clubIds.length ? r.clubIds : [r.clubId];
    const approvals = r.parrainApprovals || {};
    for (let i = 0; i < cids.length; i++) {
      const c = d.clubs.find((x) => x.id === cids[i]);
      if (c && c.parrainIds.includes(user.id) && !approvals[c.id]) return c.id;
    }
    return null;
  }
  function actorFor(d, r, user) {
    if (!user) return false;
    switch (r.status) {
      case 'pending_parrain': return !!parrainPendingClubId(d, r, user);
      case 'pending_ade': return user.role === 'ade';
      case 'pending_direction': return store.serverMode ? user.wf === 'ADMINISTRATION' : ['vd', 'sg'].includes(user.role);
      case 'pending_logistics': return store.serverMode ? user.wf === 'SG' : user.role === 'sg';
      case 'pending_ve': return store.serverMode ? user.wf === 'RVE' : user.role === 've';
      case 'revision': case 'draft': return user.role === 'club' && user.clubId === r.clubId;
      default: return false;
    }
  }
  const pushLog = (r, user, action, stage, note) => r.log.push({ at: clock.now().getTime(), by: user.id, action, stage: stage || null, note: note || '' });
  function envelopeUsed(d, exceptId) { const cb = budget.current(d); return d.requests.filter((r) => r.id !== exceptId && (!cb || (r.date >= cb.from && r.date <= cb.to)) && ['pending_ve', 'pending_direction', 'pending_logistics', 'validated', 'archived'].includes(r.status)).reduce((s, r) => s + (Number(r.ade && r.ade.subvention) || 0), 0); }
  function confirmBooking(d, r) { d.bookings.forEach((b) => { if (b.requestId === r.id) b.status = 'confirmed'; }); }
  function genDoc(d, r, type, byId) {
    const v = d.documents.filter((x) => x.requestId === r.id && x.type === type).reduce((m, x) => Math.max(m, x.version), 0) + 1;
    const doc = { id: uid('doc'), requestId: r.id, type, name: `${DOC_TYPES[type] || type} ${r.id}.pdf`, version: v, generated: true, fileId: null, mime: 'application/pdf', size: 0, by: byId || null, at: clock.now().getTime() };
    d.documents.push(doc);
    return doc;
  }

  const workflow = {
    STATUS, STAGE_STATUS,
    canAct(request, user) { return actorFor(load(), request, user); },
    /** requests waiting for this user's action */
    inbox(user) {
      const d = load();
      let l = d.requests.filter((r) => actorFor(d, r, user) && !['draft'].includes(r.status));
      if (!store.serverMode && (user.role === 'vd' || user.role === 'sg')) {
        l = l.filter((r) => { if (r.status === 'pending_direction') return !(r.signatures && r.signatures[user.role]); return r.status === 'pending_logistics'; });
      }
      return clone(l).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    },
    inboxCount(user) { return workflow.inbox(user).length; },
    /** club (re)submits a draft or a revised request. Goes back to the stage that asked for the changes. */
    submit(id, user) {
      if (store.serverMode) return N7SL.api.workflow.submit(id, user);
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      if (!actorFor(d, r, user) || user.role !== 'club') return fail('Action réservée au bureau du club.');
      const errors = requests.validate(r);
      if (Object.keys(errors).length) return fail('Le dossier est incomplet ou invalide.', { errors });
      const target = r.status === 'revision' && r.returnTo ? STAGE_STATUS[r.returnTo] : 'pending_parrain';
      commit((dd) => {
        const x = dd.requests.find((y) => y.id === id);
        const was = x.status;
        x.status = target; x.returnTo = null; x.note = ''; x.updatedAt = clock.now().getTime();
        pushLog(x, user, was === 'draft' ? 'submitted' : 'resubmitted', STATUS[target].stage, '');
        const st = STATUS[target].stage;
        if (st === 'parrain') { x.parrainApprovals = {}; (x.clubIds || [x.clubId]).forEach((cid) => notify(dd, { parrainOfClub: cid }, `Dossier à viser : « ${x.title} ».`, id)); }
        if (st === 'ade') notify(dd, { roles: ['ade'] }, `Dossier corrigé à viser : « ${x.title} ».`, id);
        if (st === 've') notify(dd, { roles: ['ve'] }, `Dossier corrigé à contrôler : « ${x.title} ».`, id);
        if (st === 'direction') notify(dd, { roles: ['vd', 'sg'] }, `Dossier corrigé à viser : « ${x.title} ».`, id);
        if (st === 'logistics') notify(dd, { roles: ['sg'] }, `Précisions fournies : « ${x.title} ».`, id);
      });
      return ok({ request: requests.get(id) });
    },
    /**
     * decide(id, user, {decision:'approve'|'revise'|'refuse', note, subvention, material})
     * - parrain / ade / ve / logistics(sg): approve moves the dossier to the next stage
     * - revise: back to the club (returns to the same stage when resubmitted); note >= 10 chars
     * - refuse: terminal; note >= 10 chars
     * Direction visas use sign() for approval; decide() is used there only for revise/refuse.
     */
    decide(id, user, opts) {
      if (store.serverMode) {
        const dd = load(); const rq = dd.requests.find((x) => x.id === id);
        if (!rq || !actorFor(dd, rq, user)) return Promise.resolve(fail('Vous ne pouvez pas agir sur ce dossier à cette étape.'));
        return N7SL.api.workflow.decide(id, user, Object.assign({}, opts, { clubId: parrainPendingClubId(dd, rq, user) }));
      }
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      const stage = (STATUS[r.status] || {}).stage;
      if (!stage || !actorFor(d, r, user)) return fail('Vous ne pouvez pas agir sur ce dossier à cette étape.');
      const decision = opts && opts.decision;
      const note = String((opts && opts.note) || '').trim();
      if (!['approve', 'revise', 'refuse'].includes(decision)) return fail('Décision inconnue.');
      if ((decision === 'revise' || decision === 'refuse') && note.length < 10) return fail('Un motif de 10 caractères minimum est obligatoire.', { field: 'motif' });
      if (decision === 'approve' && stage === 'direction') return fail('Utilisez le visa (signature) pour valider à cette étape.');
      let extra = {};
      if (decision === 'approve') {
        if (stage === 'ade') {
          const sub = Number((opts && opts.subvention) || 0);
          if (Number.isNaN(sub) || sub < 0) return fail('Subvention invalide.', { field: 'subvention' });
          const remaining = budget.currentAmount(d) - envelopeUsed(d, id);
          if (sub > remaining) return fail(`La subvention dépasse l’enveloppe disponible (${money(remaining)}).`, { field: 'subvention' });
          const targetRoomId = r.roomId || r.roomWishId;
          if (targetRoomId) {
            const room = roomList().find((rm) => rm.id === targetRoomId);
            if (room && room.available === false) return fail(`${room.name} est actuellement indisponible.`);
            const days = dayRange(r.date, r.endDate || r.date);
            for (let i = 0; i < days.length; i++) {
              const c = bookings.conflicts(targetRoomId, days[i], r.start, r.end, r.id);
              if (c.length) return fail(`${room ? room.name : targetRoomId} est déjà occupée le ${dates.long ? dates.long(days[i]) : days[i]} (${c[0].reason || 'réservation'} ${c[0].start}–${c[0].end}).`, { conflicts: c });
            }
          }
          extra = { subvention: sub, material: String((opts && opts.material) || ''), adeNote: note };
        }
      }
      let result;
      commit((dd) => {
        const x = dd.requests.find((y) => y.id === id);
        const club = dd.clubs.find((c) => c.id === x.clubId);
        x.updatedAt = clock.now().getTime();
        if (decision === 'approve') {
          pushLog(x, user, 'approved', stage, note);
          if (stage === 'parrain') {
            x.parrainApprovals = x.parrainApprovals || {};
            const myCid = parrainPendingClubId(dd, x, user) || x.clubId;
            x.parrainApprovals[myCid] = { by: user.id, at: clock.now().getTime(), note };
            const allCids = Array.isArray(x.clubIds) && x.clubIds.length ? x.clubIds : [x.clubId];
            if (allCids.every((cid) => !!x.parrainApprovals[cid])) {
              x.status = 'pending_ade';
              notify(dd, { roles: ['ade'] }, `Dossier à viser : « ${x.title} » (${club.name}).`, id);
              notify(dd, { clubId: x.clubId }, `Votre dossier « ${x.title} » a franchi l’étape « ${STATUS[STAGE_STATUS[stage]].short} ».`, id);
            }
          }
          else if (stage === 'ade') {
            x.status = 'pending_direction';
            x.ade = { subvention: extra.subvention, material: extra.material, note: extra.adeNote };
            if (!x.roomId && x.roomWishId) {
              x.roomId = x.roomWishId;
              dd.bookings = dd.bookings.filter((b) => b.requestId !== id);
              dayRange(x.date, x.endDate || x.date).forEach((dy, k) => dd.bookings.push({ id: k ? `bk-${id}-d${k + 1}` : `bk-${id}`, roomId: x.roomId, requestId: id, date: dy, start: x.start, end: x.end, status: 'confirmed', reason: x.title, createdBy: user.id, createdAt: clock.now().getTime() }));
            } else {
              confirmBooking(dd, x);
            }
            genDoc(dd, x, 'fiche_activite', user.id);
            notify(dd, { roles: ['vd', 'sg'] }, `Fiche émise par l'ADE pour « ${x.title} » (${club.name}) - en attente Administration.`, id);
            notify(dd, { clubId: x.clubId }, `Votre dossier « ${x.title} » a franchi l’étape « ${STATUS[STAGE_STATUS[stage]].short} ».`, id);
          }
          else if (stage === 've') {
            x.status = 'validated';
            notify(dd, { clubId: x.clubId }, `Votre dossier « ${x.title} » est confirmé par le RVE.`, id);
          }
        } else if (decision === 'revise') {
          x.status = 'revision'; x.returnTo = stage; x.note = note; pushLog(x, user, 'revision', stage, note);
          notify(dd, { clubId: x.clubId }, `Votre dossier « ${x.title} » doit être corrigé : ${note}`, id);
        } else {
          x.status = 'refused'; x.note = note; pushLog(x, user, 'refused', stage, note);
          dd.bookings = dd.bookings.filter((z) => z.requestId !== id);
          x.roomId = null;
          notify(dd, { clubId: x.clubId }, `Votre dossier « ${x.title} » a été refusé : ${note}`, id);
        }
        audit(dd, user, `request.${decision}`, id, stage);
        result = clone(x);
      });
      return ok({ request: result });
    },

    /** book (or move) the room for a request. Allowed for ve (stage 3), vd/sg (stage 4). Detects conflicts. */
    setRoom(id, user, roomId, note) {
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      if (!['ve', 'vd', 'sg'].includes(user.role)) return fail('Action non autorisée.');
      if (!['pending_ve', 'pending_direction', 'pending_logistics'].includes(r.status)) return fail('La salle ne peut plus être modifiée à ce stade.');
      const room = roomList().find((x) => x.id === roomId);
      if (!room) return fail('Salle inconnue.');
      if (room.available === false) return fail(`${room.name} est actuellement indisponible.`);
      if (r.attendance > room.capacity) return fail(`Capacité insuffisante : ${room.name} compte ${room.capacity} places pour ${r.attendance} participants.`);
      const days = dayRange(r.date, r.endDate || r.date);
      for (let i = 0; i < days.length; i++) {
        const c = bookings.conflicts(roomId, days[i], r.start, r.end, id);
        if (c.length) return fail(`${room.name} est déjà occupée le ${dates.long ? dates.long(days[i]) : days[i]} (${c[0].reason || 'réservation'} ${c[0].start}–${c[0].end}).`, { conflicts: c });
      }
      commit((dd) => {
        const x = dd.requests.find((y) => y.id === id);
        const prev = x.roomId;
        dd.bookings = dd.bookings.filter((b) => b.requestId !== id);
        dayRange(x.date, x.endDate || x.date).forEach((dy, k) => dd.bookings.push({ id: k ? `bk-${id}-d${k + 1}` : `bk-${id}`, roomId, requestId: id, date: dy, start: x.start, end: x.end, status: 'preBooked', reason: x.title, createdBy: user.id, createdAt: clock.now().getTime() }));
        x.roomId = roomId;
        pushLog(x, user, prev && prev !== roomId ? 'room.changed' : 'room.booked', (STATUS[x.status] || {}).stage, `${room.name}${note ? ` - ${note}` : ''}`);
        if (prev && prev !== roomId) notify(dd, { clubId: x.clubId }, `Salle modifiée pour « ${x.title} » : ${room.name}.${note ? ` Motif : ${note}` : ''}`, id);
      });
      return ok({ request: requests.get(id), room: clone(room) });
    },
    /** Administration visa (VD or SG) -> moves dossier to RVE (pending_ve). */
    sign(id, user) {
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      if (r.status !== 'pending_direction' || !['vd', 'sg'].includes(user.role)) return fail('Visa impossible à cette étape.');
      if (r.signatures[user.role]) return fail('Vous avez déjà visé ce dossier.');
      let result;
      commit((dd) => {
        const x = dd.requests.find((y) => y.id === id);
        if (!x.roomId && x.roomWishId) {
          x.roomId = x.roomWishId;
          dd.bookings = dd.bookings.filter((b) => b.requestId !== id);
          dayRange(x.date, x.endDate || x.date).forEach((dy, k) => dd.bookings.push({ id: k ? `bk-${id}-d${k + 1}` : `bk-${id}`, roomId: x.roomId, requestId: id, date: dy, start: x.start, end: x.end, status: 'confirmed', reason: x.title, createdBy: user.id, createdAt: clock.now().getTime() }));
        }
        x.signatures[user.role] = { by: user.id, at: clock.now().getTime() };
        pushLog(x, user, 'signed', 'direction', '');
        x.updatedAt = clock.now().getTime();
        x.status = 'pending_ve';
        notify(dd, { clubId: x.clubId }, `Votre dossier « ${x.title} » a été validé par l'Administration et transmis au RVE.`, id);
        notify(dd, { roles: ['ve'] }, `Dossier validé par l'Administration : « ${x.title} » - en attente de décision finale RVE.`, id);
        audit(dd, user, 'request.sign', id);
        result = clone(x);
      });
      return ok({ request: result, complete: true });
    },
    /** club deposits the post-event bilan. Allowed once the activity date has been reached. */
    /** Réouverture exceptionnelle d'un bilan clôturé (Responsable de la Vie Estudiantine, serveur uniquement). */
    reopenBilan(id, motif) { return store.serverMode ? N7SL.api.workflow.reopenBilan(id, motif) : fail('La réouverture nécessite le serveur.'); },
    submitBilan(id, user, bilan) {
      if (store.serverMode) return N7SL.api.workflow.submitBilan(id, user, bilan);
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      if (user.role !== 'club' || user.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      if (r.status !== 'validated') return fail('Seules les activités validées peuvent recevoir un bilan.');
      if (r.date > clock.todayISO()) return fail('Le bilan se dépose après l’activité.');
      const errors = {};
      if (String(bilan.summary || '').trim().length < 30) errors.summary = 'Résumé : 30 caractères minimum.';
      if (!(Number(bilan.participants) >= 0) || bilan.participants === '' || bilan.participants == null) errors.participants = 'Nombre de participants requis.';
      if (!(Number(bilan.budgetReal) >= 0) || bilan.budgetReal === '' || bilan.budgetReal == null) errors.budgetReal = 'Budget réel requis.';
      if (!bilan.photos || bilan.photos.length < 1) errors.photos = 'Ajoutez au moins une photo.';
      if (Object.keys(errors).length) return fail('Bilan incomplet.', { errors });
      commit((dd) => {
        const x = dd.requests.find((y) => y.id === id);
        x.bilan = { summary: String(bilan.summary).trim(), strengths: bilan.strengths || '', difficulties: (bilan.difficulties != null ? bilan.difficulties : bilan.recommendations) || '', participants: Number(bilan.participants), guests: Number(bilan.guests) || 0, budgetReal: Number(bilan.budgetReal), photos: bilan.photos || [], attendance: bilan.attendance || { count: Number(bilan.participants), source: 'manual', fileId: null, profiles: {} }, submittedAt: clock.now().getTime() };
        x.status = 'archived'; x.updatedAt = clock.now().getTime();
        pushLog(x, user, 'bilan', null, '');
        notify(dd, { roles: ['ve'] }, `Bilan déposé : « ${x.title} ».`, id);
        audit(dd, user, 'request.bilan', id);
      });
      return ok({ request: requests.get(id) });
    },
    /** Saves a partial bilan (attendance import, photos) without archiving. */
    saveAttendance(id, user, attendance) {
      if (store.serverMode) return Promise.resolve(ok());
      const r = load().requests.find((x) => x.id === id);
      if (!r) return fail('Dossier introuvable.');
      if (user.role !== 'club' || user.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      if (!['validated', 'archived'].includes(r.status)) return fail('Activité non éligible.');
      attendance = attendance || {};
      commit((dd) => { const x = dd.requests.find((y) => y.id === id); x.bilan = x.bilan || { summary: '', strengths: '', difficulties: '', participants: 0, guests: 0, budgetReal: 0, photos: [], attendance: null, submittedAt: null }; x.bilan.attendance = attendance; });
      return ok({ request: requests.get(id) });
    },
    /** Decision entity: every status change of the dossier, with previous and new status. */
    decisions(id) {
      const d = load();
      const r = d.requests.find((x) => x.id === id);
      if (!r) return [];
      let cur = null; let signed = 0;
      const next = { parrain: 'pending_ade', ade: 'pending_direction', direction: 'pending_ve', ve: 'validated', logistics: 'validated' };
      const out = [];
      r.log.forEach((l, i) => {
        let to = null;
        if (l.action === 'created') to = 'draft';
        else if (l.action === 'submitted') to = 'pending_parrain';
        else if (l.action === 'resubmitted') to = STAGE_STATUS[l.stage] || 'pending_parrain';
        else if (l.action === 'approved') to = next[l.stage] || cur;
        else if (l.action === 'signed') { to = 'pending_ve'; }
        else if (l.action === 'revision') to = 'revision';
        else if (l.action === 'refused') to = 'refused';
        else if (l.action === 'bilan') to = 'archived';
        if (!to) return;
        const u = d.users.find((x) => x.id === l.by);
        out.push({ id: `${r.id}-d${i}`, requestId: r.id, at: l.at, by: l.by, byName: u ? u.name : '', action: l.action, stage: l.stage || null, from: cur, to, note: l.note || '' });
        cur = to;
      });
      return out;
    },
    /** progress of the circuit for UI timelines */
    timeline(request) {
      const r = typeof request === 'string' ? requests.get(request) : request;
      const d = load();
      const steps = [
        { key: 'parrain', label: 'Marraine / Parrain' },
        { key: 'ade', label: 'Bureau ADE' },
        { key: 'direction', label: 'Vice-Direction (matériel et salles)' },
        { key: 've', label: 'Responsable Vie Estudiantine (décision)' },
        { key: 'logistics', label: 'Secrétariat général (logistique)' },
      ].filter((st) => !(r.organizer === 'ADE' && (st.key === 'parrain' || st.key === 'ade')) && !(st.key === 'logistics' && !(r.logistics && r.logistics.needed)))
        .map((st, k) => Object.assign({ n: k + 1 }, st));
      const cur = (STATUS[r.status] || {}).stage || null;
      const curIdx = steps.findIndex((s) => s.key === cur);
      const doneAll = ['validated', 'archived'].includes(r.status);
      return steps.map((s, i) => {
        const approvedLog = r.log.filter((l) => l.stage === s.key && (l.action === 'approved' || l.action === 'signed')).slice(-1)[0];
        let state = 'todo';
        if (doneAll) state = 'done';
        else if (r.status === 'revision' || r.status === 'refused') { const ri = steps.findIndex((x) => x.key === r.returnTo || x.key === ((r.log.filter((l) => l.action === 'refused').slice(-1)[0] || {}).stage)); state = i < ri ? 'done' : i === ri ? (r.status === 'refused' ? 'refused' : 'revision') : 'todo'; }
        else if (curIdx >= 0) state = i < curIdx ? 'done' : i === curIdx ? 'current' : 'todo';
        if (r.status === 'draft') state = 'todo';
        const by = approvedLog ? (d.users.find((u) => u.id === approvedLog.by) || {}).name : '';
        return Object.assign({}, s, { state, at: approvedLog ? approvedLog.at : null, by: by || '' });
      });
    },
  };

  /* ----------------------------------------------------------------- stats */
  const stats = {
    get ADE_ENVELOPE() { return budget.currentAmount(); },
    adeEnvelope() { const d = load(); const total = budget.currentAmount(d); const used = envelopeUsed(d, null); return { total, used, remaining: total - used, budget: budget.current(d) }; },
    /** identified attendance (Participer) broken down by level / filière. opts: {clubId, requestId} */
    attendance(opts) {
      opts = opts || {};
      const d = load();
      const reqIds = d.requests.filter((r) => (!opts.clubId || r.clubId === opts.clubId) && (!opts.requestId || r.id === opts.requestId)).map((r) => r.id);
      const rows = d.participations.filter((p) => reqIds.includes(p.requestId) && p.present);
      const byNiveau = {}; const byFiliere = {};
      rows.forEach((p) => { const st = d.students.find((x) => x.id === p.studentId) || {}; const n = st.niveau || 'Non renseigné'; const f = st.filiere || 'Non renseignée'; byNiveau[n] = (byNiveau[n] || 0) + 1; byFiliere[f] = (byFiliere[f] || 0) + 1; });
      return { present: rows.length, absent: d.participations.filter((p) => reqIds.includes(p.requestId) && !p.present).length, byNiveau, byFiliere };
    },
    byStatus() { const out = {}; load().requests.forEach((r) => { out[r.status] = (out[r.status] || 0) + 1; }); return out; },
    club(clubId) {
      const l = load().requests.filter((r) => r.clubId === clubId);
      const done = l.filter((r) => r.status === 'archived');
      const due = l.filter((r) => r.status === 'validated' && r.date <= clock.todayISO());
      const present = done.reduce((s, r) => s + (r.bilan && r.bilan.attendance ? r.bilan.attendance.count : 0), 0);
      const active = l.filter((r) => ['pending_parrain', 'pending_ade', 'pending_ve', 'pending_direction', 'pending_logistics'].includes(r.status));
      return { total: l.length, active: active.length, validated: l.filter((r) => r.status === 'validated').length, archived: done.length, bilanDue: due.length, present, realised: done.length + due.length };
    },
    global() {
      const d = load();
      const today = clock.todayISO();
      const month = today.slice(0, 7);
      return { clubs: d.clubs.length, users: d.users.length, requests: d.requests.length, inFlight: d.requests.filter((r) => ['pending_parrain', 'pending_ade', 'pending_ve', 'pending_direction', 'pending_logistics'].includes(r.status)).length, validated: d.requests.filter((r) => r.status === 'validated').length, archived: d.requests.filter((r) => r.status === 'archived').length, thisMonth: d.requests.filter((r) => r.date.slice(0, 7) === month && ACTIVE_STATUSES.concat('archived').includes(r.status)).length, budgetValidated: d.requests.filter((r) => ['validated', 'archived'].includes(r.status)).reduce((s, r) => s + (Number(r.budget) || 0), 0) };
    },
  };

  /* ------------------------------------------------------------------- csv */
  const csv = {
    parse(text) {
      text = String(text || '').replace(/^﻿/, '');
      const first = text.split(/\r?\n/)[0] || '';
      const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : (first.match(/\t/g) || []).length > (first.match(/,/g) || []).length ? '\t' : ',';
      const rows = []; let row = []; let cur = ''; let q = false;
      for (let i = 0; i < text.length; i++) {
        const c = text[i];
        if (q) { if (c === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
        else if (c === '"') q = true;
        else if (c === delim) { row.push(cur); cur = ''; }
        else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
        else cur += c;
      }
      row.push(cur); if (row.some((x) => x !== '')) rows.push(row);
      return rows.map((r) => r.map((x) => x.trim()));
    },
    /** guards against CSV/Excel formula injection by prefixing risky cells with a quote */
    cell(v) { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[";\n\r,]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; },
    stringify(rows, delim) { return rows.map((r) => r.map(csv.cell).join(delim || ';')).join('\r\n'); },
    download(filename, rows) {
      const blob = new Blob([`﻿${csv.stringify(rows)}`], { type: 'text/csv;charset=utf-8' });
      if (global.document) { const a = global.document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename; global.document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
      return blob;
    },
  };

  /* ----------------------------------------------------------------- files */
  const files = (function () {
    const DB = 'n7sl-files';
    const mem = {};
    let dbp = null;
    const idb = () => {
      if (dbp) return dbp;
      dbp = new Promise((res, rej) => {
        if (!global.indexedDB) { rej(new Error('no idb')); return; }
        const q = global.indexedDB.open(DB, 1);
        q.onupgradeneeded = () => q.result.createObjectStore('blobs', { keyPath: 'id' });
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
      return dbp;
    };
    const tx = (mode, fn) => idb().then((db) => new Promise((res, rej) => { const t = db.transaction('blobs', mode); const out = fn(t.objectStore('blobs')); t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined); t.onerror = () => rej(t.error); })).catch(() => null);
    function downscale(file, maxDim) {
      return new Promise((resolve) => {
        if (!global.document || !/^image\/(png|jpe?g|webp)$/.test(file.type)) { resolve(file); return; }
        const img = new Image(); const url = URL.createObjectURL(file);
        img.onload = () => {
          const k = Math.min(1, maxDim / Math.max(img.width, img.height));
          if (k >= 1 && file.size < 900000) { URL.revokeObjectURL(url); resolve(file); return; }
          const cv = global.document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
          cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
          cv.toBlob((b) => { URL.revokeObjectURL(url); resolve(b || file); }, 'image/jpeg', 0.82);
        };
        img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
        img.src = url;
      });
    }
    return {
      /** stores a File/Blob (images are downscaled to maxDim px) -> {id,name,type,size} */
      async put(file, opts) {
        opts = opts || {};
        const blob = await downscale(file, opts.maxDim || 1600);
        const meta = { id: uid('f'), name: file.name || 'fichier', type: blob.type || file.type || 'application/octet-stream', size: blob.size, kind: opts.kind || 'file', at: clock.now().getTime() };
        const saved = await tx('readwrite', (s) => s.put(Object.assign({ blob }, meta)));
        if (saved === null) mem[meta.id] = Object.assign({ blob }, meta);
        return meta;
      },
      async blob(id) { if (mem[id]) return mem[id].blob; const r = await tx('readonly', (s) => s.get(id)); return r ? r.blob : null; },
      async url(id) { if (/^srv-photo-/.test(String(id))) return `./api/public/photo.php?id_photo=${String(id).slice(10)}`; if (/^srv-clublogo-/.test(String(id))) return `./api/public/profil.php?logo_club=${String(id).slice(12)}&t=${Date.now()}`; if (/^srv-avatar-/.test(String(id))) return `./api/public/profil.php?photo=${String(id).slice(11)}&t=${Date.now()}`; if (id === 'srv-logo') return `./api/public/profil.php?logo=1&t=${Date.now()}`; const b = await files.blob(id); return b ? URL.createObjectURL(b) : null; },
      async remove(id) { delete mem[id]; await tx('readwrite', (s) => s.delete(id)); return ok(); },
    };
  }());

  /* -------------------------------------------------------------- students */
  const studentRow = (d, st) => {
    const cl = d.adhesions.filter((a) => a.studentId === st.id && a.status === 'active').map((a) => (d.clubs.find((c) => c.id === a.clubId) || {}).name).filter(Boolean);
    const am = d.adeMembers.find((m) => m.studentId === st.id);
    const o = clone(st);
    o.clubs = cl; o.adePoste = am ? am.poste : '';
    o.kind = am ? 'ade' : (d.clubs.some((c) => c.bureau.some((b) => b.studentId === st.id)) ? 'bureau' : (cl.length ? 'membre' : 'aucun'));
    return o;
  };
  const students = {
    NIVEAUX, FILIERES, FILIERE_LIST,
    list(f) {
      f = f || {};
      const d = load();
      let l = d.students;
      if (f.q) { const q = String(f.q).toLowerCase(); l = l.filter((s2) => `${s2.name} ${s2.email} ${s2.cne}`.toLowerCase().includes(q)); }
      if (f.filiere) l = l.filter((s2) => s2.filiere === f.filiere);
      if (f.niveau) l = l.filter((s2) => s2.niveau === f.niveau);
      if (f.clubId) l = l.filter((s2) => d.adhesions.some((a) => a.clubId === f.clubId && a.studentId === s2.id && a.status === 'active'));
      let out = l.map((s2) => studentRow(d, s2));
      if (f.kind) out = out.filter((s2) => s2.kind === f.kind);
      return out.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    },
    get(id) { const d = load(); const st = d.students.find((x) => x.id === id); return st ? studentRow(d, st) : undefined; },
    byCne(cne) { const d = load(); const st = d.students.find((x) => String(x.cne).toUpperCase() === String(cne || '').trim().toUpperCase()); return st ? studentRow(d, st) : undefined; },
    memberships(id) {
      const d = load();
      return {
        clubs: d.adhesions.filter((a) => a.studentId === id).map((a) => Object.assign(clone(a), { clubName: (d.clubs.find((c) => c.id === a.clubId) || {}).name || a.clubId })),
        bureau: d.clubs.filter((c) => c.bureau.some((b) => b.studentId === id)).map((c) => ({ clubId: c.id, clubName: c.name, poste: c.bureau.find((b) => b.studentId === id).poste })),
        ade: clone(d.adeMembers.find((m) => m.studentId === id) || null),
        present: d.participations.filter((p) => p.studentId === id && p.present).length,
        absent: d.participations.filter((p) => p.studentId === id && !p.present).length,
      };
    },
    create(data, by) {
      if (store.serverMode) return N7SL.api.students.create(data, by);
      if (by && by.role && by.role !== 've') return fail('Action réservée à la Vie Étudiante.');
      const d = load();
      const rs = resolveStudent(d, { cne: data.cne, name: data.name, email: data.email, filiere: data.filiere, niveau: data.niveau, phone: data.phone, sexe: data.sexe, cin: data.cin, birthDate: data.birthDate });
      if (rs.error) return fail(rs.error, { field: rs.field });
      if (!rs.isNew) return fail('Un étudiant existe déjà avec ce CNE.', { field: 'cne' });
      commit((dd) => { dd.students.push(rs.st); audit(dd, by, 'student.create', rs.st.id, rs.st.cne); });
      return ok({ student: students.get(rs.st.id) });
    },
    update(id, patch, by) {
      if (store.serverMode) return N7SL.api.students.update(id, patch, by);
      if (by && by.role && by.role !== 've') return fail('Action réservée à la Vie Étudiante.');
      const d = load();
      const cur = d.students.find((x) => x.id === id);
      if (!cur) return fail('Étudiant introuvable.');
      if (patch.cne != null) {
        const c2 = String(patch.cne).trim().toUpperCase();
        if (!/^[A-Z0-9]{8,12}$/.test(c2)) return fail('CNE invalide (8 à 12 caractères, lettres et chiffres).', { field: 'cne' });
        if (d.students.some((x) => x.id !== id && String(x.cne).toUpperCase() === c2)) return fail('Ce CNE est déjà utilisé.', { field: 'cne' });
      }
      if (patch.email != null) {
        const em = String(patch.email).trim().toLowerCase();
        if (!EMAIL_RE.test(em)) return fail('Adresse e-mail invalide.', { field: 'email' });
        if (d.students.some((x) => x.id !== id && x.email.toLowerCase() === em) || d.users.some((x) => x.id !== cur.userId && x.email.toLowerCase() === em)) return fail('Cette adresse e-mail est déjà utilisée.', { field: 'email' });
      }
      if (patch.name != null && String(patch.name).trim().length < 3) return fail('Nom trop court.', { field: 'name' });
      commit((dd) => {
        const x = dd.students.find((y) => y.id === id);
        ['name', 'filiere', 'niveau', 'annee', 'phone', 'sexe', 'cin', 'birthDate', 'photo'].forEach((k) => { if (patch[k] !== undefined) x[k] = patch[k]; });
        if (patch.cne != null) x.cne = String(patch.cne).trim().toUpperCase();
        if (patch.email != null) x.email = String(patch.email).trim().toLowerCase();
        if (patch.name != null) { const nm = splitName(x.name); x.firstName = nm.firstName; x.lastName = nm.lastName; }
        const u = x.userId && dd.users.find((y) => y.id === x.userId);
        if (u) { if (patch.email != null) u.email = x.email; if (patch.name != null) { u.name = x.name; u.firstName = x.firstName; u.lastName = x.lastName; u.initials = initialsOf(x.name); } if (patch.phone !== undefined) u.phone = x.phone; }
        audit(dd, by, 'student.update', id);
      });
      return ok({ student: students.get(id) });
    },
    remove(id, by) {
      if (store.serverMode) return N7SL.api.students.remove(id, by);
      if (by && by.role && by.role !== 've') return fail('Action réservée à la Vie Étudiante.');
      const d = load();
      const st = d.students.find((x) => x.id === id);
      if (!st) return fail('Étudiant introuvable.');
      if (st.userId) return fail('Cet étudiant possède un compte : supprimez d’abord le compte.');
      if (inAde(d, id) || d.clubs.some((c) => c.bureau.some((b) => b.studentId === id))) return fail('Cet étudiant occupe un poste (bureau de club ou ADE) : mettez fin au mandat d’abord.');
      commit((dd) => { dd.students = dd.students.filter((x) => x.id !== id); dd.adhesions = dd.adhesions.filter((a) => a.studentId !== id); dd.participations = dd.participations.filter((p) => p.studentId !== id); audit(dd, by, 'student.remove', id, st.cne); });
      return ok();
    },
    counts() {
      const d = load();
      const byNiveau = {}; const byFiliere = {};
      d.students.forEach((x) => { byNiveau[x.niveau || '-'] = (byNiveau[x.niveau || '-'] || 0) + 1; byFiliere[x.filiere || '-'] = (byFiliere[x.filiere || '-'] || 0) + 1; });
      return { total: d.students.length, byNiveau, byFiliere };
    },
  };

  /* ------------------------------------------------------------- adhesions */
  const adhRow = (d, a) => { const st = d.students.find((x) => x.id === a.studentId) || {}; const c = d.clubs.find((x) => x.id === a.clubId) || {}; return Object.assign(clone(a), { name: st.name || '', email: st.email || '', cne: st.cne || '', filiere: st.filiere || '', niveau: st.niveau || '', clubName: c.name || a.clubId }); };
  const adhesions = {
    list(f) {
      f = f || {};
      const d = load();
      let l = d.adhesions;
      if (f.clubId) l = l.filter((a) => a.clubId === f.clubId);
      if (f.studentId) l = l.filter((a) => a.studentId === f.studentId);
      if (f.status) l = l.filter((a) => a.status === f.status);
      let out = l.map((a) => adhRow(d, a));
      if (f.q) { const q = String(f.q).toLowerCase(); out = out.filter((a) => `${a.name} ${a.email} ${a.cne}`.toLowerCase().includes(q)); }
      return out.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
    },
    /** data: {studentId | cne(+name,email,filiere,niveau), fonction} */
    join(clubId, data, by) {
      if (store.serverMode) return N7SL.api.adhesions.join(clubId, data, by);
      const d = load();
      const c = d.clubs.find((x) => x.id === clubId);
      if (!c) return fail('Club introuvable.');
      if (!canManageClub(by, clubId)) return fail('Action non autorisée.');
      const rs = resolveStudent(d, data);
      if (rs.error) return fail(rs.error, { field: rs.field });
      const st = rs.st;
      if (inAde(d, st.id)) return fail('Cet étudiant est membre du bureau ADE : il ne peut pas adhérer à un club.', { field: 'cne' });
      if (d.adhesions.some((a) => a.clubId === clubId && a.studentId === st.id && a.status === 'active')) return fail('Cet étudiant est déjà membre du club.', { field: 'cne' });
      const a = { id: uid('adh'), clubId, studentId: st.id, fonction: String(data.fonction || '').trim(), date: data.date || clock.todayISO(), endDate: null, status: 'active' };
      commit((dd) => { if (rs.isNew) dd.students.push(rs.st); dd.adhesions.push(a); audit(dd, by, 'club.member.add', clubId, st.cne); });
      return ok({ adhesion: adhRow(load(), a), created: !!rs.isNew });
    },
    update(id, patch, by) {
      if (store.serverMode) return N7SL.api.adhesions.update(id, patch, by);
      const a = load().adhesions.find((x) => x.id === id);
      if (!a) return fail('Adhésion introuvable.');
      if (!canManageClub(by, a.clubId)) return fail('Action non autorisée.');
      commit((d) => { const x = d.adhesions.find((y) => y.id === id); if (patch.fonction !== undefined) x.fonction = String(patch.fonction).trim(); audit(d, by, 'club.member.update', id); });
      return ok();
    },
    leave(id, by) {
      if (store.serverMode) return N7SL.api.adhesions.leave(id, by);
      const a = load().adhesions.find((x) => x.id === id);
      if (!a) return fail('Adhésion introuvable.');
      if (!canManageClub(by, a.clubId)) return fail('Action non autorisée.');
      if (a.status !== 'active') return fail('Adhésion déjà terminée.');
      const c = load().clubs.find((x) => x.id === a.clubId);
      if (c && c.bureau.some((b) => b.studentId === a.studentId)) return fail('Ce membre occupe un poste au bureau : mettez fin à son mandat d’abord.');
      commit((d) => { const x = d.adhesions.find((y) => y.id === id); x.status = 'left'; x.endDate = clock.todayISO(); audit(d, by, 'club.member.remove', id); });
      return ok();
    },
    /** rows: [{cne, name?, email?, filiere?, niveau?, fonction?}] → {added, errors:[{line, cne, error}]} */
    async importRows(clubId, rows, by) {
      let added = 0; let created = 0; const errors = [];
      const list = rows || [];
      for (let i = 0; i < list.length; i += 1) {
        const r = list[i];
        const res = await adhesions.join(clubId, r, by);
        if (res.ok) { added += 1; if (res.created) created += 1; } else errors.push({ line: i + 1, cne: r.cne || '', error: res.error });
      }
      return ok({ added, created, errors });
    },
  };

  /* ---------------------------------------------------------- participation */
  const attRow = (d, p) => { const st = d.students.find((x) => x.id === p.studentId) || {}; return Object.assign(clone(p), { name: st.name || '', email: st.email || '', cne: st.cne || '', filiere: st.filiere || '', niveau: st.niveau || '' }); };
  const participation = {
    list(requestId) { const d = load(); return d.participations.filter((p) => p.requestId === requestId).map((p) => attRow(d, p)).sort((a, b) => a.name.localeCompare(b.name, 'fr')); },
    forStudent(studentId) { const d = load(); return d.participations.filter((p) => p.studentId === studentId).map((p) => Object.assign(clone(p), { title: (d.requests.find((r) => r.id === p.requestId) || {}).title || p.requestId })); },
    set(requestId, studentId, present, by) {
      if (store.serverMode) return N7SL.api.participation.set(requestId, studentId, present, by);
      const d = load();
      const r = d.requests.find((x) => x.id === requestId);
      if (!r) return fail('Dossier introuvable.');
      if (!by || by.role !== 'club' || by.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      if (!['validated', 'archived'].includes(r.status)) return fail('Activité non éligible.');
      if (r.date > clock.todayISO()) return fail('Le pointage se fait à partir du jour de l’activité.');
      if (!d.students.some((x) => x.id === studentId)) return fail('Étudiant introuvable.');
      commit((dd) => { const ex = dd.participations.find((p) => p.requestId === requestId && p.studentId === studentId); if (ex) { ex.present = !!present; ex.at = clock.now().getTime(); } else dd.participations.push({ requestId, studentId, present: !!present, at: clock.now().getTime() }); audit(dd, by, 'attendance.set', requestId, studentId); });
      return ok();
    },
    remove(requestId, studentId, by) {
      if (store.serverMode) return N7SL.api.participation.remove(requestId, studentId, by);
      const r = load().requests.find((x) => x.id === requestId);
      if (!r) return fail('Dossier introuvable.');
      if (!by || by.role !== 'club' || by.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      commit((dd) => { dd.participations = dd.participations.filter((p) => !(p.requestId === requestId && p.studentId === studentId)); });
      return ok();
    },
    /** rows: [{cne | email, present?}] matched against the student register. Unknown rows are returned, never created. */
    importRows(requestId, rows, by) {
      if (store.serverMode) return N7SL.api.participation.importRows(requestId, rows, by);
      const d = load();
      const r = d.requests.find((x) => x.id === requestId);
      if (!r) return fail('Dossier introuvable.');
      if (!by || by.role !== 'club' || by.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      if (!['validated', 'archived'].includes(r.status)) return fail('Activité non éligible.');
      if (r.date > clock.todayISO()) return fail('Le pointage se fait à partir du jour de l’activité.');
      const matched = []; const unmatched = [];
      (rows || []).forEach((row, i) => {
        const cne = String(row.cne || '').trim().toUpperCase();
        const em = String(row.email || '').trim().toLowerCase();
        const st = d.students.find((x) => (cne && String(x.cne).toUpperCase() === cne) || (!cne && em && x.email.toLowerCase() === em));
        if (!st) { unmatched.push({ line: i + 1, cne: row.cne || '', email: row.email || '' }); return; }
        const present = row.present === undefined ? true : !!row.present;
        matched.push({ studentId: st.id, present });
      });
      commit((dd) => {
        matched.forEach((m) => { const ex = dd.participations.find((p) => p.requestId === requestId && p.studentId === m.studentId); if (ex) { ex.present = m.present; ex.at = clock.now().getTime(); } else dd.participations.push({ requestId, studentId: m.studentId, present: m.present, at: clock.now().getTime() }); });
        audit(dd, by, 'attendance.import', requestId, `${matched.length} ligne(s)`);
      });
      return ok({ matched: matched.length, unmatched });
    },
    summary(requestId) { return stats.attendance({ requestId }); },
  };

  /* ------------------------------------------------------------------ prizes */
  const prizes = {
    list(f) {
      f = f || {};
      const d = load();
      let l = d.prizes;
      if (f.requestId) l = l.filter((p) => p.requestId === f.requestId);
      if (f.clubId) l = l.filter((p) => (d.requests.find((r) => r.id === p.requestId) || {}).clubId === f.clubId);
      return l.map((p) => { const st = d.students.find((x) => x.id === p.studentId); const r = d.requests.find((x) => x.id === p.requestId) || {}; return Object.assign(clone(p), { winner: st ? st.name : '', activity: r.title || p.requestId }); }).sort((a, b) => (a.rank || 99) - (b.rank || 99));
    },
    add(requestId, data, by) {
      if (store.serverMode) return N7SL.api.prizes.add(requestId, data, by);
      const d = load();
      const r = d.requests.find((x) => x.id === requestId);
      if (!r) return fail('Dossier introuvable.');
      if (!by || by.role !== 'club' || by.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      if (!['validated', 'archived'].includes(r.status)) return fail('Seules les activités validées ou archivées peuvent recevoir un prix.');
      const title = String(data.title || '').trim();
      if (title.length < 3) return fail('Intitulé du prix requis.', { field: 'title' });
      const rank = data.rank === '' || data.rank == null ? null : Number(data.rank);
      if (rank != null && !(rank >= 1)) return fail('Rang : 1 minimum.', { field: 'rank' });
      const amount = data.amount === '' || data.amount == null ? 0 : Number(data.amount);
      if (!(amount >= 0)) return fail('Montant invalide.', { field: 'amount' });
      let studentId = null;
      if (data.cne || data.studentId) { const rs = resolveStudent(d, { studentId: data.studentId, cne: data.cne }); if (rs.error || rs.isNew) return fail('Lauréat introuvable dans le registre étudiant (CNE inconnu).', { field: 'cne' }); studentId = rs.st.id; }
      const p = { id: uid('pz'), requestId, title, rank, amount, description: String(data.description || '').trim(), studentId };
      commit((dd) => { dd.prizes.push(p); audit(dd, by, 'prize.add', requestId, title); });
      return ok({ prize: p });
    },
    remove(id, by) {
      if (store.serverMode) return N7SL.api.prizes.remove(id, by);
      const d = load();
      const p = d.prizes.find((x) => x.id === id);
      if (!p) return fail('Prix introuvable.');
      const r = d.requests.find((x) => x.id === p.requestId) || {};
      if (!by || by.role !== 'club' || by.clubId !== r.clubId) return fail('Action réservée au bureau du club.');
      commit((dd) => { dd.prizes = dd.prizes.filter((x) => x.id !== id); audit(dd, by, 'prize.remove', id); });
      return ok();
    },
  };

  /* --------------------------------------------------------------- documents */
  const documents = {
    TYPES: DOC_TYPES,
    list(f) {
      f = f || {};
      const d = load();
      let l = d.documents;
      if (f.requestId) l = l.filter((x) => x.requestId === f.requestId);
      if (f.clubId) l = l.filter((x) => (d.requests.find((r) => r.id === x.requestId) || {}).clubId === f.clubId);
      if (f.type) l = l.filter((x) => x.type === f.type);
      return l.map((x) => { const r = d.requests.find((y) => y.id === x.requestId) || {}; const u = d.users.find((y) => y.id === x.by); return Object.assign(clone(x), { activity: r.title || x.requestId, byName: u ? u.name : '' }); }).sort((a, b) => b.at - a.at);
    },
    /** meta: {type, name, fileId, mime, size} (the blob is stored with N7SL.files first). New version per (activity, type). */
    add(requestId, meta, by) {
      if (store.serverMode) return N7SL.api.documents.add(requestId, meta, by);
      const d = load();
      const r = d.requests.find((x) => x.id === requestId);
      if (!r) return fail('Dossier introuvable.');
      if (!by || !(by.role === 've' || (by.role === 'club' && by.clubId === r.clubId))) return fail('Action non autorisée.');
      if (!DOC_TYPES[meta.type]) return fail('Type de document inconnu.', { field: 'type' });
      if (meta.type === 'autorisation') return fail('L’autorisation est générée par l’administration.', { field: 'type' });
      if (!meta.fileId || !String(meta.name || '').trim()) return fail('Joignez un fichier.', { field: 'file' });
      const v = d.documents.filter((x) => x.requestId === requestId && x.type === meta.type).reduce((m, x) => Math.max(m, x.version), 0) + 1;
      const doc = { id: uid('doc'), requestId, type: meta.type, name: String(meta.name).trim(), version: v, generated: false, fileId: meta.fileId, mime: meta.mime || 'application/octet-stream', size: Number(meta.size) || 0, by: by.id, at: clock.now().getTime() };
      commit((dd) => { dd.documents.push(doc); audit(dd, by, 'document.add', requestId, `${meta.type} v${v}`); });
      return ok({ document: doc });
    },
    /** generated by the administration (no uploaded blob; rendered on demand). */
    generate(requestId, type, by) {
      if (store.serverMode) return N7SL.api.documents.generate(requestId, type, by);
      const d = load();
      const r = d.requests.find((x) => x.id === requestId);
      if (!r) return fail('Dossier introuvable.');
      if (!by || !['ve', 'vd', 'sg'].includes(by.role)) return fail('Action non autorisée.');
      if (!['autorisation', 'dossier', 'bilan'].includes(type)) return fail('Type non générable.');
      if (type === 'autorisation' && !['validated', 'archived'].includes(r.status)) return fail('L’autorisation n’est émise que pour une activité validée.');
      if (type === 'bilan' && !r.bilan) return fail('Aucun bilan déposé.');
      let doc;
      commit((dd) => { doc = genDoc(dd, dd.requests.find((x) => x.id === requestId), type, by.id); audit(dd, by, 'document.generate', requestId, `${type} v${doc.version}`); });
      return ok({ document: clone(doc) });
    },
    remove(id, by) {
      if (store.serverMode) return N7SL.api.documents.remove(id, by);
      const d = load();
      const x = d.documents.find((y) => y.id === id);
      if (!x) return fail('Document introuvable.');
      const r = d.requests.find((y) => y.id === x.requestId) || {};
      if (!by || !(by.role === 've' || (by.role === 'club' && by.clubId === r.clubId && x.by === by.id && !x.generated))) return fail('Action non autorisée.');
      commit((dd) => { dd.documents = dd.documents.filter((y) => y.id !== id); audit(dd, by, 'document.remove', id); });
      if (x.fileId) files.remove(x.fileId);
      return ok();
    },
  };

  /* ------------------------------------------------------------ Budget ADE */
  const budget = {
    list() { return clone(load().budgets).sort((a, b) => b.from.localeCompare(a.from)); },
    /** budget covering today (else the most recent one). */
    current(dd) {
      const d = dd || load();
      const t = clock.todayISO();
      return clone(d.budgets.find((b) => b.from <= t && t <= b.to) || d.budgets.slice().sort((a, b) => b.to.localeCompare(a.to))[0] || null);
    },
    currentAmount(dd) { const c = budget.current(dd); return c ? Number(c.amount) : ADE_ENVELOPE; },
    usage(id) {
      const d = load();
      const b = d.budgets.find((x) => x.id === id);
      if (!b) return { used: 0 };
      const used = d.requests.filter((r) => r.date >= b.from && r.date <= b.to && ['pending_ve', 'pending_direction', 'pending_logistics', 'validated', 'archived'].includes(r.status)).reduce((m, r) => m + (Number(r.ade && r.ade.subvention) || 0), 0);
      return { used, remaining: Number(b.amount) - used };
    },
    _check(d, data, exceptId) {
      const year = String(data.year || '').trim();
      if (!/^\d{4}-\d{4}$/.test(year)) return 'Année universitaire invalide (format 2026-2027).';
      if (!(Number(data.amount) > 0)) return 'Le montant doit être positif.';
      if (!data.from || !data.to || data.to < data.from) return 'Période invalide.';
      if (d.budgets.some((b) => b.id !== exceptId && b.from <= data.to && data.from <= b.to)) return 'Cette période chevauche une autre enveloppe.';
      return '';
    },
    create(data, by) {
      if (store.serverMode) return N7SL.api.budget.create(data, by);
      if (by && by.role && by.role !== 've') return fail('Action réservée à la Vie Étudiante.');
      const bad = budget._check(load(), data);
      if (bad) return fail(bad);
      const b = { id: uid('bud'), year: String(data.year).trim(), semester: data.semester || '', amount: Number(data.amount), from: data.from, to: data.to };
      commit((d) => { d.budgets.push(b); audit(d, by, 'budget.create', b.id, `${b.year} ${b.semester} ${b.amount}`); });
      return ok({ budget: b });
    },
    update(id, patch, by) {
      if (store.serverMode) return N7SL.api.budget.update(id, patch, by);
      if (by && by.role && by.role !== 've') return fail('Action réservée à la Vie Étudiante.');
      const d = load();
      const cur = d.budgets.find((x) => x.id === id);
      if (!cur) return fail('Enveloppe introuvable.');
      const merged = Object.assign({}, cur, patch);
      const bad = budget._check(d, merged, id);
      if (bad) return fail(bad);
      const used = budget.usage(id).used;
      if (Number(merged.amount) < used) return fail(`Le montant ne peut pas être inférieur aux subventions déjà accordées (${money(used)}).`);
      commit((dd) => { const x = dd.budgets.find((y) => y.id === id); ['year', 'semester', 'from', 'to'].forEach((k) => { if (patch[k] !== undefined) x[k] = patch[k]; }); if (patch.amount !== undefined) x.amount = Number(patch.amount); audit(dd, by, 'budget.update', id); });
      return ok();
    },
    remove(id, by) {
      if (store.serverMode) return N7SL.api.budget.remove(id, by);
      if (by && by.role && by.role !== 've') return fail('Action réservée à la Vie Étudiante.');
      const d = load();
      if (!d.budgets.find((x) => x.id === id)) return fail('Enveloppe introuvable.');
      if (budget.usage(id).used > 0) return fail('Des subventions ont déjà été accordées sur cette période.');
      if (d.budgets.length <= 1) return fail('Il doit rester au moins une enveloppe.');
      commit((dd) => { dd.budgets = dd.budgets.filter((x) => x.id !== id); audit(dd, by, 'budget.remove', id); });
      return ok();
    },
  };

  /* --------------------------------------------------------------- journal */
  const journal = {
    list(f) {
      f = f || {};
      const d = load();
      let l = d.audit;
      if (f.action) l = l.filter((a) => a.action === f.action || a.action.startsWith(`${f.action}.`));
      if (f.by) l = l.filter((a) => a.by === f.by);
      if (f.from) l = l.filter((a) => a.at >= new Date(`${f.from}T00:00:00`).getTime());
      if (f.to) l = l.filter((a) => a.at <= new Date(`${f.to}T23:59:59`).getTime());
      let out = l.map((a) => { const u = d.users.find((x) => x.id === a.by); return Object.assign(clone(a), { byName: u ? u.name : (a.by || '-'), byRole: u ? u.role : '' }); });
      if (f.q) { const q = String(f.q).toLowerCase(); out = out.filter((a) => `${a.action} ${a.target} ${a.detail} ${a.byName}`.toLowerCase().includes(q)); }
      out.sort((a, b) => b.at - a.at);
      return f.limit ? out.slice(0, f.limit) : out;
    },
    actions() { return Array.from(new Set(load().audit.map((a) => a.action.split('.')[0]))).sort(); },
    failedLogins(sinceMs) { const t = clock.now().getTime() - (sinceMs || 86400000); return load().audit.filter((a) => a.action === 'login.fail' && a.at >= t).length; },
  };

  /* ------------------------------------------------------------- exports */
  /* Catalogue matériel & logistique (liste de choix issue de la base) */
  const catalog = {
    list(opts) { const d = load(); let l = (d.catalog || []).slice(); if (!(opts && opts.all)) l = l.filter((x) => x.active !== false); if (opts && opts.kind) l = l.filter((x) => x.kind === opts.kind); return clone(l); },
    get(id) { return clone((load().catalog || []).find((x) => String(x.id) === String(id))); },
    create: (d, by) => (store.serverMode ? N7SL.api.catalog.create(d, by) : fail('Réservé au serveur.')),
    update: (id, d, by) => (store.serverMode ? N7SL.api.catalog.update(id, d, by) : fail('Réservé au serveur.')),
    remove: (id, by) => (store.serverMode ? N7SL.api.catalog.remove(id, by) : fail('Réservé au serveur.')),
  };

  Object.assign(N7SL, { catalog, clock, dates, money, store, auth, users, clubs, ade, rooms, bookings, notifications, requests, workflow, stats, csv, files, students, adhesions, participation, prizes, documents, budget, journal, ROLES, ROOMS, STATUS, ACTIVE_STATUSES, NIVEAUX, FILIERES, FILIERE_LIST, DOC_TYPES, UNIQUE_POSTS, acadYear, semesterOf, sha256: sha });
  N7SL._internal = { seedData, hashPassword, load, DATA_KEY, SESSION_KEY };
}(typeof window !== 'undefined' ? window : globalThis));
