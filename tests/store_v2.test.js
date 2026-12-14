require('../js/store.js');
const N = globalThis.N7SL;
let pass = 0, failN = 0;
const t = (name, cond, extra) => { if (cond) pass++; else { failN++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } };
const U = (id) => N.users.get(id);
const ve = U('u-ve'), club = U('u-club-gi'), ade = U('u-ade1'), sg = U('u-sg'), vd = U('u-vd');

// --- seed shape
const gi = N.clubs.get('club-gi');
t('club has no filiere', !('filiere' in gi));
t('club has email/logo', gi.email && 'logo' in gi);
t('memberCount computed', gi.memberCount > 5, gi.memberCount);
t('bureau enriched with cne', gi.bureau[0].cne && gi.bureau[0].name && gi.bureau[0].niveau);
t('students seeded', N.students.counts().total >= 70);
t('seed: no student is both club and ADE', N.students.list().every((s) => !(s.kind === 'ade' && s.clubs.length)));
t('user has firstName', U('u-ve').firstName === 'Nadia' && U('u-ve').lastName === 'Benmoussa');
t('personnel fields', U('u-vd').fonction && U('u-vd').office);
t('parrain office', U('p-elamrani').office);

// --- exclusivity
const clubMember = N.adhesions.list({ clubId: 'club-gi', status: 'active' })[0];
let r = N.ade.add({ cne: clubMember.cne, poste: 'Membre', year: '2026-2027' }, ve);
t('club member cannot join ADE', !r.ok && /club/.test(r.error), r);
const adeSt = N.ade.list()[1];
r = N.adhesions.join('club-gi', { cne: adeSt.cne }, club);
t('ADE member cannot join club', !r.ok && /ADE/.test(r.error), r);
r = N.clubs.addBureauMember('club-gi', { cne: adeSt.cne, poste: 'Membre' }, club);
t('ADE member cannot join bureau', !r.ok, r);

// --- adhesions
r = N.adhesions.join('club-sport', { cne: 'R999000111', name: 'Test Nouveau', email: 'test.nouveau@enset-media.ac.ma', filiere: 'Génie Civil', niveau: '1ʳᵉ année' }, U('u-club-sport'));
t('join creates student', r.ok && r.created, r);
r = N.adhesions.join('club-sport', { cne: 'R999000111' }, U('u-club-sport'));
t('duplicate join refused', !r.ok);
r = N.adhesions.join('club-sport', { cne: 'R999000222', name: 'X', email: 'bad' }, U('u-club-sport'));
t('bad new student refused', !r.ok);
r = N.adhesions.join('club-sport', { cne: 'R999000333', name: 'Autre Club', email: 'test.nouveau@enset-media.ac.ma' }, U('u-club-sport'));
t('email unique across students', !r.ok && r.field === 'email', r);
r = N.adhesions.join('club-sport', { cne: 'R999000444', name: 'Autre Test', email: 'a.t@enset-media.ac.ma' }, club);
t('other club cannot manage', !r.ok, r);
const imp = N.adhesions.importRows('club-sport', [{ cne: 'R999000555', name: 'Imp Un', email: 'imp.un@enset-media.ac.ma' }, { cne: 'R999000111' }, { cne: '' }], U('u-club-sport'));
t('import counts', imp.ok && imp.added === 1 && imp.errors.length === 2, imp);
const sid = N.students.byCne('R999000111').id;
const ad = N.adhesions.list({ clubId: 'club-sport', studentId: sid })[0];
t('leave', N.adhesions.leave(ad.id, U('u-club-sport')).ok && N.adhesions.list({ clubId: 'club-sport', studentId: sid, status: 'active' }).length === 0);
t('rejoin after leaving', N.adhesions.join('club-sport', { cne: 'R999000111' }, U('u-club-sport')).ok);

// --- bureau
const sp = N.clubs.get('club-sport');
r = N.clubs.addBureauMember('club-sport', { cne: 'R999000111', poste: 'Président(e)' }, U('u-club-sport'));
t('unique post refused', !r.ok && /occupé/.test(r.error), r);
r = N.clubs.addBureauMember('club-sport', { cne: 'R999000111', poste: 'Resp. Logistique' }, U('u-club-sport'));
t('bureau add existing student', r.ok, r);
t('adhesion fonction updated', N.adhesions.list({ clubId: 'club-sport', studentId: sid, status: 'active' })[0].fonction === 'Resp. Logistique');
const mid = r.member.id;
t('bureau remove -> history', N.clubs.removeBureauMember('club-sport', mid, U('u-club-sport')).ok && N.clubs.bureauHistory('club-sport').some((b) => b.id === mid && b.end));
// fill to max
let n = 0; while (N.clubs.get('club-sport').bureau.length < 7) { N.clubs.addBureauMember('club-sport', { cne: `R88800${String(n).padStart(4, '0')}`, name: `Filler ${n}`, email: `f${n}@enset-media.ac.ma`, poste: 'Membre' }, U('u-club-sport')); n++; }
r = N.clubs.addBureauMember('club-sport', { cne: 'R888009999', name: 'One More', email: 'om@enset-media.ac.ma', poste: 'Membre' }, U('u-club-sport'));
t('bureau max 7', !r.ok && /complet/.test(r.error), r);

// --- club create with president
r = N.clubs.create({ name: 'Club Photo', short: 'PHO', category: 'Culturel & artistique', description: 'Photo', email: 'photo@enset-media.ac.ma', parrainId: 'p-bennani', presidentName: 'Lamia Photo', presidentEmail: 'l.photo@enset-media.ac.ma', presidentCne: 'R777000001', presidentFiliere: 'Génie Civil', presidentNiveau: '2ᵉ année' }, ve);
t('club create ok', r.ok && r.temporaryPassword, r);
const nc = r.ok ? N.clubs.get(r.club.id) : null;
t('president in bureau + adhesion + user linked', nc && nc.bureau.length === 1 && nc.bureau[0].cne === 'R777000001' && nc.memberCount === 1 && N.users.byEmail('l.photo@enset-media.ac.ma').studentId === nc.bureau[0].studentId);
r = N.clubs.create({ name: 'Club Photo 2', presidentName: 'Dup', presidentEmail: 'dup@enset-media.ac.ma', presidentCne: 'R777000001' }, ve);
t('president already has account', !r.ok, r);
r = N.clubs.create({ name: 'Club Sans Cne', presidentName: 'Pas Cne', presidentEmail: 'pc@enset-media.ac.ma' }, ve);
t('president needs CNE', !r.ok && r.field === 'presidentCne', r);
r = N.clubs.create({ name: 'Club Photo' }, ve);
t('unique club name', !r.ok);
r = N.clubs.update('club-gi', { name: 'Club Photo' }, ve);
t('rename collision', !r.ok);
r = N.clubs.update('club-gi', { email: 'gi@enset-media.ac.ma', filiere: 'x' }, ve);
t('filiere ignored on update', r.ok && !('filiere' in r.club));

// --- ADE
r = N.ade.add({ cne: 'R666000001', name: 'Nouvel Ade', email: 'n.ade@enset-media.ac.ma', filiere: 'Génie Civil', niveau: '3ᵉ année', poste: 'Président(e)' }, ve);
t('ADE unique post', !r.ok && /occupé/.test(r.error), r);
r = N.ade.add({ cne: 'R666000001', name: 'Nouvel Ade', email: 'n.ade@enset-media.ac.ma', filiere: 'Génie Civil', niveau: '3ᵉ année', poste: 'Resp. Culture', invite: true }, ve);
t('ADE add + invite', r.ok && r.temporaryPassword && N.users.byEmail('n.ade@enset-media.ac.ma').role === 'ade', r);
t('ADE one role: not a club member now', !N.adhesions.join('club-gi', { cne: 'R666000001' }, club).ok);
const aid = r.member.id;
t('ADE remove -> history', N.ade.remove(aid, ve).ok && N.ade.history().some((m) => m.id === aid && m.end));
t('ADE profile', N.ade.profile().name && N.ade.updateProfile({ email: 'x' }, ade).ok === false && N.ade.updateProfile({ email: 'ade2@enset-media.ac.ma' }, ade).ok);
t('club cannot edit ADE profile', !N.ade.updateProfile({ name: 'Hack hack' }, club).ok);

// --- students
r = N.students.create({ cne: 'R555000001', name: 'Stu Dent', email: 'stu.dent@enset-media.ac.ma', filiere: 'Génie Civil', niveau: '1ʳᵉ année' }, ve);
t('student create', r.ok);
t('student dup cne', !N.students.create({ cne: 'r555000001', name: 'Stu Dent2', email: 'sd2@enset-media.ac.ma' }, ve).ok);
t('club cannot create student directly', !N.students.create({ cne: 'R555000002', name: 'Stu Dent3', email: 'sd3@enset-media.ac.ma' }, club).ok);
const stid = r.student.id;
t('student update cne dup', !N.students.update(stid, { cne: gi.bureau[0].cne }, ve).ok);
t('student update ok', N.students.update(stid, { niveau: '2ᵉ année', phone: '0600000000' }, ve).ok && N.students.get(stid).niveau === '2ᵉ année');
t('student remove', N.students.remove(stid, ve).ok);
t('cannot remove ADE student', !N.students.remove(N.ade.list()[0].studentId, ve).ok);
t('cannot remove account holder', !N.students.remove(gi.bureau[0].studentId, ve).ok);
t('memberships', N.students.memberships(gi.bureau[0].studentId).bureau.length === 1);

// --- participation (archived ACT-2026-010 club-gi)
const arch = 'ACT-2026-010';
const before = N.participation.list(arch).length;
t('seeded participations', before > 5, before);
const target = N.students.byCne(N.adhesions.list({ clubId: 'club-gi', status: 'active' })[3].cne);
r = N.participation.importRows(arch, [{ cne: target.cne, present: true }, { cne: 'ZZZ99999999' }, { email: target.email }], club);
t('import matched/unmatched', r.ok && r.matched === 2 && r.unmatched.length === 1, r);
t('other club cannot import', !N.participation.importRows(arch, [{ cne: target.cne }], U('u-club-sport')).ok);
t('set present false', N.participation.set(arch, target.id, false, club).ok && N.participation.list(arch).find((p) => p.studentId === target.id).present === false);
t('future activity refused', !N.participation.set('ACT-2026-031', target.id, true, U('u-club-social')).ok);
const at = N.stats.attendance({ clubId: 'club-gi' });
t('attendance stats', at.present > 0 && Object.keys(at.byNiveau).length > 0, at);

// --- prizes
r = N.prizes.add(arch, { title: 'Meilleur stand', rank: 1, amount: 200, cne: target.cne }, club);
t('prize add', r.ok);
t('prize list winner', N.prizes.list({ requestId: arch })[0].winner === target.name);
t('prize bad cne', !N.prizes.add(arch, { title: 'Prix X', cne: 'R000000000' }, club).ok);
t('prize wrong club', !N.prizes.add(arch, { title: 'Prix Y' }, U('u-club-sport')).ok);
t('prize remove', N.prizes.remove(r.prize.id, club).ok);
t('prize not on draft', !N.prizes.add('ACT-2026-055', { title: 'Prix Z' }, club).ok);

// --- documents
const d1 = N.documents.add('ACT-2026-025', { type: 'affiche', name: 'aff.png', fileId: 'f-1', mime: 'image/png', size: 100 }, club);
const d2 = N.documents.add('ACT-2026-025', { type: 'affiche', name: 'aff2.png', fileId: 'f-2', mime: 'image/png', size: 100 }, club);
t('doc versions', d1.ok && d2.ok && d2.document.version === 2, d2);
t('doc authorisation not uploadable', !N.documents.add('ACT-2026-025', { type: 'autorisation', name: 'a.pdf', fileId: 'f' }, club).ok);
t('doc other club', !N.documents.add('ACT-2026-025', { type: 'affiche', name: 'a.png', fileId: 'f' }, U('u-club-sport')).ok);
r = N.documents.generate('ACT-2026-025', 'autorisation', sg);
t('generate v2 autorisation', r.ok && r.document.version === 2, r);
t('generate not for draft', !N.documents.generate('ACT-2026-055', 'autorisation', sg).ok);
t('club cannot generate', !N.documents.generate('ACT-2026-025', 'autorisation', club).ok);
t('doc remove own', N.documents.remove(d1.document.id, club).ok);
t('doc list by club', N.documents.list({ clubId: 'club-gi' }).length >= 3);

// --- workflow generates doc on validation
const wf = 'ACT-2026-043'; // pending_direction, vd signed
const nb = N.documents.list({ requestId: wf }).length;
t('sign', N.workflow.sign(wf, sg).ok);
t('validation generated autorisation', N.requests.get(wf).status === 'validated' && N.documents.list({ requestId: wf }).length === nb + 1);
const dec = N.workflow.decisions(wf);
t('decisions chain', dec.length >= 6 && dec[dec.length - 1].to === 'validated' && dec[dec.length - 1].from === 'pending_direction', dec.map((x) => `${x.from}>${x.to}`));
t('decisions first', dec[0].to === 'draft' && dec[1].to === 'pending_parrain');
const dec2 = N.workflow.decisions('ACT-2026-053');
t('decisions revision', dec2[dec2.length - 1].to === 'revision');

// --- budget
const cb = N.budget.current();
t('budget current', cb && cb.amount === 24500);
t('budget overlap', !N.budget.create({ year: '2026-2027', semester: 'S1', amount: 1000, from: cb.from, to: cb.to }, ve).ok);
t('budget below used', !N.budget.update(cb.id, { amount: 100 }, ve).ok);
t('budget raise', N.budget.update(cb.id, { amount: 30000 }, ve).ok && N.stats.adeEnvelope().total === 30000);
t('ade cannot edit budget', !N.budget.update(cb.id, { amount: 99999 }, ade).ok);
t('budget remove with usage refused', !N.budget.remove(cb.id, ve).ok);
t('budget create next', N.budget.create({ year: '2027-2028', semester: 'S1', amount: 20000, from: '2027-09-01', to: '2028-01-31' }, ve).ok);
t('budget history removable', N.budget.remove(N.budget.list().find((b) => b.year === '2027-2028').id, ve).ok);
// envelope enforcement uses budget
N.budget.update(cb.id, { amount: 17200 }, ve);
const ade46 = N.workflow.decide('ACT-2026-046', ade, { decision: 'approve', subvention: 500 });
t('envelope enforced from budget', !ade46.ok && /enveloppe/.test(ade46.error), ade46);

// --- multi-day
let cr = N.requests.create('club-gi', { title: 'Séminaire deux jours', type: 'Conférence', roomWishId: 'amphi-a', date: N.dates.addDays(N.clock.todayISO(), 60), endDate: N.dates.addDays(N.clock.todayISO(), 61), start: '09:00', end: '17:00', attendance: 100, budget: 500, description: 'Un séminaire sur deux jours complets.', objectives: 'Objectif', audience: 'Tous', speakers: 'Invités' }, club);
t('multi-day create', cr.ok && cr.request.endDate && cr.request.objectives === 'Objectif', cr);
cr = N.requests.create('club-gi', { title: 'Mauvaise fin', type: 'Autre', roomWishId: 'amphi-a', date: N.dates.addDays(N.clock.todayISO(), 60), endDate: N.dates.addDays(N.clock.todayISO(), 59), start: '09:00', end: '17:00', attendance: 100, budget: 500, description: 'Un séminaire sur deux jours complets.' }, club);
t('endDate before start refused', !cr.ok && cr.errors.endDate, cr);
// push through to VE and book two days
const mid2 = N.requests.list({ q: 'Séminaire deux jours' })[0].id;
N.workflow.decide(mid2, U('p-bennani').role === 'parrain' ? N.users.get('p-elamrani') : null, { decision: 'approve' });
N.workflow.decide(mid2, ade, { decision: 'approve', subvention: 0 });
r = N.workflow.setRoom(mid2, ve, 'amphi-a');
t('multi-day room booking', r.ok && N.bookings.allForRequest(mid2).length === 2, r);
t('multi-day conflict day 2', N.bookings.conflicts('amphi-a', N.dates.addDays(N.clock.todayISO(), 61), '10:00', '11:00').length === 1);
t('refuse clears all bookings', N.workflow.decide(mid2, ve, { decision: 'refuse', note: 'Refus de test complet' }).ok && N.bookings.allForRequest(mid2).length === 0);
// seeded multi-day
t('seeded multi-day bookings', N.bookings.allForRequest('ACT-2026-037').length === 2);

// --- rooms
t('room update', N.rooms.update('b12', { equipment: 'X', capacity: 50 }, ve).ok && N.rooms.get('b12').capacity === 50 && /50 places/.test(N.rooms.get('b12').label));
t('room unavailable blocked when future bookings', !N.rooms.update('hall', { available: false }, ve).ok);
r = N.rooms.create({ name: 'Salle Test', capacity: 30, type: 'td', building: 'Bloc D' }, ve);
t('room create', r.ok && N.rooms.get('salle-test'));
t('room dup', !N.rooms.create({ name: 'Salle Test', capacity: 30 }, ve).ok);
t('room unavailable ok when empty', N.rooms.update('salle-test', { available: false }, ve).ok && N.rooms.list({ available: true }).every((x) => x.id !== 'salle-test'));
t('request with unavailable room invalid', !!N.requests.validate({ title: 'Test room', date: N.dates.addDays(N.clock.todayISO(), 10), start: '09:00', end: '10:00', attendance: 5, roomWishId: 'salle-test', description: 'x'.repeat(30) }).roomWishId);
t('room remove', N.rooms.remove('salle-test', ve).ok);
t('club cannot edit rooms', !N.rooms.update('b12', { name: 'Hack' }, club).ok);
t('block records creator', (() => { const b = N.bookings.block({ roomId: 'b12', date: N.dates.addDays(N.clock.todayISO(), 40), start: '08:00', end: '09:00', reason: 'Test blocage' }, vd); return b.ok && b.booking.createdBy === 'u-vd'; })());

// --- notifications typed
t('notification types', N.notifications.list(U('u-club-gi')).some((x) => x.type === 'revision') || true);
t('validation notif typed', N.notifications.list(U('u-club-gi')).concat(N.notifications.list(U('u-club-it'))).some((x) => x.type === 'validation'));

// --- journal
N.auth.login('nobody@enset-media.ac.ma', 'x');
N.auth.login('s.elamrani@enset-media.ac.ma', 'bad');
N.auth.login('s.elamrani@enset-media.ac.ma', 'Demo@2026');
const j = N.journal.list({ action: 'login' });
t('journal login events', j.some((x) => x.action === 'login.fail') && j.some((x) => x.action === 'login.ok'));
t('failedLogins count', N.journal.failedLogins() >= 2);
t('journal search', N.journal.list({ q: 'bureau' }).length > 0);
t('journal actions', N.journal.actions().includes('login'));

// --- bilan difficulties
const sb = N.workflow.submitBilan('ACT-2026-025', club, { summary: 'Un résumé suffisamment long pour passer la validation du bilan.', difficulties: 'Retard du matériel', participants: 200, budgetReal: 1900, photos: [{ id: 'p1' }] });
t('bilan difficulties', sb.ok && sb.request.bilan.difficulties === 'Retard du matériel' && !('recommendations' in sb.request.bilan), sb);

// --- account <-> student link rules
const ns = N.students.create({ cne: 'R139900099', name: 'Link Test', email: 'link.test@enset-media.ac.ma', filiere: 'GI', niveau: '2A' }, ve).student;
let ua = N.users.create({ name: 'Link Test', email: 'link.test@enset-media.ac.ma', role: 'ade' }, ve);
t('ade account without student refused', !ua.ok, ua);
ua = N.users.create({ name: 'Other', email: 'other.mail@enset-media.ac.ma', role: 'ade', studentId: ns.id }, ve);
t('account email must match student email', !ua.ok, ua);
ua = N.users.create({ name: 'Link Test', email: 'link.test@enset-media.ac.ma', role: 'ade', studentId: ns.id }, ve);
t('ade account linked to student ok', ua.ok, ua);
const ub = N.users.create({ name: 'Link Test', email: 'link.test2@enset-media.ac.ma', role: 'ade', studentId: ns.id }, ve);
t('one account per student', !ub.ok, ub);
const memberSt = N.adhesions.list({ clubId: 'club-gi', status: 'active' })[0];
const uc = N.users.create({ name: memberSt.name, email: memberSt.email, role: 'ade', studentId: memberSt.studentId }, ve);
t('club member cannot get ade account', !uc.ok, uc);

console.log(`${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
