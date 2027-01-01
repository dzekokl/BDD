/* ADE portal views (data-driven). */
(function () {
  'use strict';
  const N = window.N7SL, K = N.kit, e = N.esc, cls = K.cls;
  const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];

  function envelopeBar(env) {
    const pct = Math.min(100, Math.round((env.used / env.total) * 100));
    return `<div class="${cls.card} flex flex-col gap-2"><div class="flex items-center justify-between gap-3"><h2 class="font-headline text-headline-sm">Enveloppe de subventions${env.budget ? ` · ${e(env.budget.semester || '')} ${e(env.budget.year)}` : ''}</h2><span class="font-label text-label-md tabular-nums">${e(N.money(env.used))} / ${e(N.money(env.total))}</span></div><div class="h-4 border-2 border-light-outline rounded bg-light-surface-container" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}" aria-label="Enveloppe consommée"><div class="h-full bg-light-primary" style="width:${pct}%"></div></div><p class="font-body text-body-md text-light-on-surface-variant" data-env-remaining>${e(N.money(env.remaining))} disponibles (${100 - pct} %)</p></div>`;
  }

  function printFicheADE(r) {
    const w = window.open('', '_blank', 'width=820,height=700');
    if (!w) { N.toast('Autorisez les fenêtres contextuelles pour imprimer la fiche.', 'warning'); return; }
    w.document.write(`<!DOCTYPE html><html lang="fr"><head><meta charset="UTF-8"><title>Fiche Activité #${e(r.id)}</title>
      <style>body{font-family:Arial,sans-serif;margin:32px;color:#111}h1{color:#0f3d75;border-bottom:2px solid #0f3d75;padding-bottom:8px}.meta{background:#f3f4f6;padding:14px;border-radius:6px;margin:16px 0}.sign{margin-top:40px;display:flex;justify-content:space-between}.box{border:1px dashed #666;padding:18px;width:45%;min-height:80px}@media print{.no-print{display:none}}</style></head>
      <body><div class="no-print" style="text-align:right;margin-bottom:16px"><button onclick="window.print()" style="padding:8px 16px;background:#0f3d75;color:#fff;border:none;border-radius:4px;cursor:pointer;font-weight:bold">Imprimer &amp; Cacheter (ADE)</button></div>
      <h1>ENSET — Fiche d'Activité #${e(r.id)}</h1>
      <div class="meta"><p><strong>Titre :</strong> ${e(r.title)}</p><p><strong>Club :</strong> ${e(K.clubName(r.clubId))}</p><p><strong>Date &amp; Horaire :</strong> ${e(K.when(r))}</p><p><strong>Lieu / Salle :</strong> ${e(K.where(r))}</p><p><strong>Subvention ADE :</strong> ${e(N.money((r.ade && r.ade.subvention) || 0))}</p></div>
      <p><strong>Description :</strong> ${e(r.description || '')}</p>
      <div class="sign"><div class="box"><strong>Cachet &amp; Signature ADE</strong><br><small>À cacheter manuellement</small></div><div class="box"><strong>Visa final RVE</strong></div></div></body></html>`);
    w.document.close();
  }

  N.views.register('demandes-a-viser', (main, ctx) => {
    const user = ctx.user;
    const sortDir = ctx.params.sort === 'asc' ? 'asc' : 'desc';
    const inbox = N.workflow.inbox(user).sort((a, b) => sortDir === 'desc' ? (b.createdAt || 0) - (a.createdAt || 0) : (a.createdAt || 0) - (b.createdAt || 0));
    const confirmedByAde = N.requests.list({ sort: 'date-desc' }).filter((r) => ['pending_direction', 'pending_ve', 'pending_logistics', 'validated', 'archived'].includes(r.status));
    const env = N.stats.adeEnvelope();
    const pickId = ctx.params.id && inbox.find((r) => r.id === ctx.params.id) ? ctx.params.id : (inbox[0] && inbox[0].id);
    const cur = inbox.find((r) => r.id === pickId);
    const asked = (r) => r.log.filter((l) => l.stage === 'parrain' && l.action === 'approved').slice(-1)[0];
    const needsBlock = (r) => {
      const l = r.resources || [];
      if (!l.length) return '<p class="font-body text-body-md text-light-on-surface-variant p-3 border-2 border-dashed border-light-outline rounded">Le club n\'a demandé aucune ressource du catalogue.</p>';
      return `<ul class="flex flex-col gap-2">${l.map((x) => `<li class="flex flex-wrap items-center justify-between gap-3 px-3 py-2 border-2 border-light-outline rounded bg-light-surface-container-low"><label class="flex items-center gap-3 min-w-0 cursor-pointer"><input type="checkbox" data-need="${e(x.id)}" checked class="w-5 h-5 shrink-0"><span class="min-w-0"><span class="font-body text-body-md block truncate">${e(x.name)}</span><span class="font-label text-label-sm text-light-on-surface-variant">${x.kind === 'LOGISTIQUE' ? 'Logistique' : 'Matériel'} · demandé × ${x.qty}</span></span></label><label class="flex items-center gap-2 font-label text-label-sm shrink-0">Quantité accordée<input type="number" data-need-q="${e(x.id)}" min="1" max="${x.qty}" value="${x.qty}" class="${cls.input} !w-20 text-center"></label></li>`).join('')}</ul>`;
    };
    const queue = inbox.length ? inbox.map((r) => `<div data-it>${K.item(r, r.id === pickId, N.money(r.budget))}</div>`).join('') : N.ui.emptyState('Aucun dossier en attente de visa ADE.', 'task_alt');
    const panel = cur ? `<article class="lg:col-span-7 ${cls.card} flex flex-col gap-5" data-panel="${e(cur.id)}">
      ${K.detail(cur, asked(cur) && asked(cur).note ? `<p class="p-3 border-2 border-light-outline bg-light-surface-container-low rounded font-body text-body-md"><strong>Avis de la marraine / du parrain :</strong> ${e(asked(cur).note)}</p>` : '')}
      <div class="pt-4 border-t-2 border-light-outline-variant grid grid-cols-1 md:grid-cols-2 gap-4">
        <label class="flex flex-col gap-1 font-label text-label-md">Subvention ADE accordée (MAD)<input id="sub" type="number" min="0" step="50" value="${Math.min(cur.budget, env.remaining)}" class="${cls.input}"><span class="font-body text-label-sm text-light-on-surface-variant" data-sub-hint>Budget demandé : ${e(N.money(cur.budget))} · enveloppe restante : ${e(N.money(env.remaining))}</span></label>
        <div class="md:col-span-2 flex flex-col gap-2" data-needs><span class="font-label text-label-md">Ressources demandées par le club — cochez celles que l'ADE retient</span>${needsBlock(cur)}</div>
        <label class="md:col-span-2 flex flex-col gap-1 font-label text-label-md">Observation (obligatoire pour un refus)<textarea id="note" rows="2" maxlength="600" class="${cls.input}"></textarea></label>
        <div class="md:col-span-2 flex flex-wrap items-center justify-end gap-3">${K.btn('Refuser', 'data-act="refuse"', 'd', 'block')}${K.btn('Confirmer et transmettre à la Vice-Direction', 'data-act="approve"', 'p', 'check_circle')}</div></div></article>`
      : `<div class="lg:col-span-7">${N.ui.emptyState('Sélectionnez un dossier pour voir son détail.')}</div>`;
    const root = K.mount(main, K.page('Demandes à viser', 'Étape 2 du circuit · Visa du Bureau ADE et subvention', K.pill(`${inbox.length} en attente`),
      K.kpis([['En attente', String(inbox.length), 'dossiers à viser'], ['Subventions engagées', N.money(env.used), `sur ${N.money(env.total)}`], ['Enveloppe restante', N.money(env.remaining), 'ce semestre']])
      + envelopeBar(env)
      + `<section class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start"><div class="lg:col-span-5 flex flex-col gap-3"><h2 class="font-headline text-headline-sm">Dossiers reçus</h2><div class="flex gap-2"><button type="button" data-sort class="px-3 py-2 border-2 border-light-outline rounded bg-light-surface-container-lowest font-label text-label-sm shrink-0">${sortDir === 'desc' ? 'Tri : Plus récents' : 'Tri : Plus anciens'}</button><input type="search" data-q aria-label="Rechercher une activité" placeholder="Rechercher une activité…" class="${cls.input}"></div><div data-queue class="flex flex-col gap-3">${queue}</div></div>${panel}</section>`
      + (confirmedByAde.length ? `<section class="${cls.card} flex flex-col gap-3"><h2 class="font-headline text-headline-sm">Fiches confirmées par l'ADE (à imprimer &amp; cacheter)</h2>${K.table(['Activité', 'Club', 'Date', 'Statut', ''], confirmedByAde.map((r) => [`<strong>${e(r.title)}</strong>`, e(K.clubName(r.clubId)), e(N.dates.short(r.date)), N.ui.statusBadge(r.status, true), K.btn('Imprimer le document', `data-print="${e(r.id)}"`, 'sm', 'print')]), '', { page: 6 })}</section>` : '')));
    const qIn = root.querySelector('[data-q]');
    if (qIn) qIn.addEventListener('input', () => { const q = qIn.value.trim().toLowerCase(); root.querySelectorAll('[data-it]').forEach((el) => { el.style.display = !q || el.textContent.toLowerCase().includes(q) ? '' : 'none'; }); });
    const sortBtn = root.querySelector('[data-sort]');
    if (sortBtn) sortBtn.addEventListener('click', () => ctx.go('demandes-a-viser', { id: ctx.params.id, sort: sortDir === 'desc' ? 'asc' : 'desc' }));
    root.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => { const r = N.requests.get(b.dataset.print); if (r) printFicheADE(r); }));
    root.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', () => ctx.go('demandes-a-viser', { id: b.getAttribute('data-pick') })));
    if (!cur) return;
    const sub = root.querySelector('#sub');
    sub.addEventListener('input', () => {
      const v = Number(sub.value), over = v > env.remaining;
      sub.setAttribute('aria-invalid', over ? 'true' : 'false');
      root.querySelector('[data-sub-hint]').textContent = over ? `Dépasse l'enveloppe disponible (${N.money(env.remaining)}).` : `Reste après attribution : ${N.money(env.remaining - (v || 0))}`;
    });
    const send = async (decision, msg) => {
      const r = await N.workflow.decide(cur.id, user, { decision, note: root.querySelector('#note').value, subvention: Number(sub.value || 0), needs: (cur.resources || []).map((x) => ({ id: x.id, approved: !!(root.querySelector(`[data-need="${x.id}"]`) || {}).checked, qty: Number((root.querySelector(`[data-need-q="${x.id}"]`) || {}).value) || x.qty })) });
      if (!N.ui.report(r, msg)) return;
      N.ui.updateBadges();
      if (decision === 'approve' && r.request) {
        N.openDialog({ title: 'Document généré', icon: 'print', text: `La fiche pour « ${r.request.title} » est prête. Imprimez-la et cachetez-la manuellement pour que le club la remette à l'Administration.`, fields: [], submitLabel: 'Imprimer le document', cancelLabel: 'Fermer', onSubmit() { printFicheADE(r.request); } });
      }
      ctx.go('demandes-a-viser', {});
    };
    K.on(root, {
      approve: () => { if (!(Number(sub.value) >= 0) || sub.value === '') { sub.setAttribute('aria-invalid', 'true'); N.toast('Indiquez le montant de la subvention (0 si aucune).', 'error'); return; } N.ui.ask({ title: 'Confirmer la transmission à l\'Administration ?', text: `Subvention de ${N.money(Number(sub.value))} pour « ${cur.title} ».`, submit: 'Confirmer et transmettre', icon: 'check_circle' }, async () => { await send('approve', 'Dossier confirmé et transmis à l\'Administration.'); }); },
      refuse: () => N.ui.ask({ title: 'Refuser ce dossier ?', text: 'Le refus est définitif. Le motif saisi dans l\'observation sera transmis au club.', submit: 'Refuser', danger: true }, async () => { await send('refuse', 'Dossier refusé.'); }),
    });
  });

  /* evenements-ade : événements organisés par l'ADE elle-même (ni parrain ni vérification ADE : directement à la Vice-Direction) */
  N.views.register('evenements-ade', (main, ctx) => {
    const user = ctx.user;
    const mine = N.requests.list({}).filter((r) => r.organizer === 'ADE').sort((a, b) => (b.date + b.start).localeCompare(a.date + a.start));
    const rooms = N.rooms.list({ available: true });
    const TYPES = ['Conférence', 'Atelier', 'Compétition', 'Soirée', 'Journée d\'intégration', 'Sortie', 'Autre'];
    const root = K.mount(main, K.page('Événements ADE', 'Activités organisées par le Bureau ADE · elles partent directement à la Vice-Direction (matériel et salles), puis à la Responsable de la Vie Estudiantine (puis au SG si la logistique est requise)',
      K.btn('Nouvel événement ADE', 'data-act="new"', 'p', 'add_circle'),
      K.table(['Date', 'Événement', 'Salle', 'Ressources', 'Statut', ''], mine.map((r) => [`<span class="whitespace-nowrap">${e(N.dates.short(r.date))}</span><br><span class="text-label-sm text-light-on-surface-variant">${e(r.start + '–' + r.end)}</span>`, `<strong>${e(r.title)}</strong><br><span class="font-mono text-label-sm">#${e(r.id)}</span>`, e(K.where(r)), (r.resources || []).length ? `${r.resources.length} élément(s)${r.logistics && r.logistics.needed ? ' · logistique' : ''}` : (r.logistics && r.logistics.needed ? 'Logistique' : '—'), N.ui.statusBadge(r.status, true), K.actions(K.btn('Détails', `data-act="detail" data-id="${e(r.id)}"`, 'sm', 'visibility'))]), 'Aucun événement ADE pour le moment.')));
    K.on(root, {
      detail: (b) => ctx.go('activite-detail', { ref: b.dataset.id }),
      new: () => {
        let picker = null;
        N.openDialog({
          title: 'Nouvel événement ADE', icon: 'event', wide: true, submitLabel: 'Transmettre à la Vice-Direction',
          text: 'L\'événement est envoyé directement à la Vice-Direction, qui accorde le matériel et les salles, puis à la Responsable de la Vie Estudiantine. Si la logistique est requise, le SG donne ensuite son visa.',
          fields: [
            { name: 'title', label: 'Titre', required: true, maxlength: 120 },
            { name: 'type', label: 'Type', type: 'select', required: true, half: true, options: TYPES },
            { name: 'attendance', label: 'Participants attendus', type: 'number', required: true, half: true, min: 1, max: 2000 },
            { name: 'date', label: 'Date', type: 'date', required: true, half: true, minToday: true },
            { name: 'budget', label: 'Budget (MAD)', type: 'number', half: true, min: 0 },
            { name: 'start', label: 'Début', type: 'time', required: true, half: true },
            { name: 'end', label: 'Fin', type: 'time', required: true, half: true },
            { name: 'roomWishId', label: 'Salle souhaitée', type: 'html', html: () => K.combo({ name: 'roomWishId', placeholder: 'Aucune / autre lieu', searchPlaceholder: 'Rechercher une salle…', options: [{ value: '', label: 'Aucune / autre lieu' }].concat(rooms.map((r) => ({ value: r.id, label: r.label, sub: r.building || '' }))) }) },
            { name: 'description', label: 'Description (20 caractères minimum)', type: 'textarea', rows: 3, required: true, minlength: 20 },
            { name: 'res', label: 'Ressources nécessaires (catalogue)', type: 'html', html: '<div data-res class="grid grid-cols-1 gap-3"></div>' },
            { name: 'logiDetail', label: 'Autres besoins logistiques (hors catalogue)', maxlength: 300, placeholder: 'Ex. accès parking pour un invité' },
          ],
          async onSubmit(v) {
            const logi = picker.logistics(), free = (v.logiDetail || '').trim();
            const data = { title: v.title, type: v.type, attendance: v.attendance, date: v.date, endDate: v.date, start: v.start, end: v.end, budget: Number(v.budget) || 0, roomWishId: v.roomWishId || null, place: '', description: v.description, objectives: '', audience: '', speakers: '', clubIds: [], resources: picker.get().map((x) => ({ id: x.id, qty: x.qty })), logistics: { needed: logi.length > 0 || !!free, detail: [free, logi.map((x) => `${x.qty} × ${x.name}`).join(', ')].filter(Boolean).join(' — ') } };
            const r = await N.requests.create(null, data, user);
            if (!r.ok) return { error: r.error || (r.errors && Object.values(r.errors).filter(Boolean).join(' ')) || 'Création impossible.' };
            N.toast('Événement transmis à la Vice-Direction.', 'success');
            ctx.refresh();
          },
        });
        picker = K.resPicker(document.querySelector('[data-n7sl-dialog] [data-res]'), []);
      },
    });
  });

  /* planning-inter-clubs: month grid + overlap flags */
  N.views.register('planning-inter-clubs', (main, ctx) => {
    const today = N.dates.todayISO();
    const ym = /^\d{4}-\d{2}$/.test(ctx.params.m || '') ? ctx.params.m : today.slice(0, 7);
    const [Y, M] = ym.split('-').map(Number);
    const first = `${ym}-01`;
    const nDays = new Date(Y, M, 0).getDate();
    const lead = (N.dates.parse(first).getDay() + 6) % 7; // Monday first
    const acts = N.requests.list({}).filter((r) => N.ACTIVE_STATUSES.includes(r.status) && r.date <= `${ym}-${String(nDays).padStart(2, '0')}` && (r.endDate || r.date) >= first);
    const clash = new Set(); acts.forEach((r) => { if (N.requests.overlaps(r.id).length) clash.add(r.id); });
    const shift = (n) => { const d = new Date(Y, M - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
    const cells = []; for (let i = 0; i < lead; i++) cells.push('<div class="hidden md:block"></div>');
    for (let d = 1; d <= nDays; d++) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`;
      const day = acts.filter((r) => r.date <= iso && (r.endDate || r.date) >= iso);
      cells.push(`<div class="min-h-[88px] border-2 ${iso === today ? 'border-light-primary' : 'border-light-outline'} rounded bg-light-surface-container-lowest p-1.5 flex flex-col gap-1 ${day.length ? '' : 'hidden md:flex'}"><span class="font-label text-label-sm text-light-on-surface-variant"><span class="md:hidden">${e(N.dates.weekday(iso))} </span>${d}</span>${day.map((r) => `<button type="button" data-open="${e(r.id)}" class="text-left px-1.5 py-1 rounded border-2 border-light-outline font-label text-label-sm truncate ${clash.has(r.id) ? 'bg-light-error-container text-light-on-error-container' : 'bg-light-secondary-container text-light-on-secondary-container'}" title="${e(r.title)}">${clash.has(r.id) ? '⚠ ' : ''}${e(r.start)} ${e(r.title)}</button>`).join('')}</div>`);
    }
    const list = acts.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    const root = K.mount(main, K.page('Planning inter-clubs', 'Vue d\'ensemble des activités en cours de circuit ou validées', `<div class="flex items-center gap-2">${K.btn('', 'data-act="prev" aria-label="Mois précédent"', 'sm', 'chevron_left')}<span class="font-headline text-headline-sm min-w-[10ch] text-center">${MONTHS[M - 1]} ${Y}</span>${K.btn('', 'data-act="next" aria-label="Mois suivant"', 'sm', 'chevron_right')}${K.btn('Aujourd\'hui', 'data-act="today"', 'sm')}</div>`,
      K.kpis([['Activités ce mois', String(acts.length)], ['Conflits de salle', String(clash.size), clash.size ? 'à arbitrer avec la Vie Étudiante' : 'aucun'], ['Validées', String(acts.filter((r) => ['validated', 'archived'].includes(r.status)).length)]])
      + `<section class="grid grid-cols-1 md:grid-cols-7 gap-2" aria-label="Calendrier">${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => `<div class="hidden md:block font-label text-label-md text-center uppercase">${d}</div>`).join('')}${cells.join('')}</section>`
      + `<section><h2 class="font-headline text-headline-sm mb-2">Liste du mois</h2>${K.table(['Date', 'Activité', 'Club', 'Salle', 'Statut'], list.map((r) => [e(N.dates.short(r.date) + ' ' + r.start), `<button type="button" data-open="${e(r.id)}" class="underline font-label text-label-md text-left">${e(r.title)}</button>${clash.has(r.id) ? ' <span class="font-label text-label-sm text-light-on-error-container bg-light-error-container px-1.5 border-2 border-light-outline rounded-sm">Conflit</span>' : ''}`, e(K.clubName(r.clubId)), e(K.where(r)), N.ui.statusBadge(r.status, true)]), 'Aucune activité ce mois-ci.')}</section>`));
    K.on(root, { prev: () => ctx.go('planning-inter-clubs', { m: shift(-1) }), next: () => ctx.go('planning-inter-clubs', { m: shift(1) }), today: () => ctx.go('planning-inter-clubs', {}) });
    root.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => ctx.go('activite-detail', { ref: b.getAttribute('data-open') })));
  });

  /* clubs-subventions */
  N.views.register('clubs-subventions', (main) => {
    const env = N.stats.adeEnvelope();
    const counted = ['pending_direction', 'pending_logistics', 'validated', 'archived'];
    const rows = N.clubs.list().map((c) => {
      const rs = N.requests.list({ clubId: c.id });
      const granted = rs.filter((r) => counted.includes(r.status));
      const total = granted.reduce((s, r) => s + (Number(r.ade && r.ade.subvention) || 0), 0);
      return { c, n: rs.length, total, granted: granted.filter((r) => r.ade && r.ade.subvention).length };
    }).sort((a, b) => b.total - a.total);
    const root = K.mount(main, K.page('Clubs & subventions', 'Suivi des subventions accordées par club', K.btn('Exporter CSV', 'data-act="csv"', 's', 'download'),
      envelopeBar(env) + `<section><h2 class="font-headline text-headline-sm mb-2">Enveloppes par semestre</h2>${K.table(['Année', 'Semestre', 'Période', 'Enveloppe', 'Engagé', 'Restant'], N.budget.list().map((b) => { const u2 = N.budget.usage(b.id); return [e(b.year), e(b.semester || '—'), `${e(N.dates.short(b.from))} → ${e(N.dates.short(b.to))}`, e(N.money(b.amount)), e(N.money(u2.used)), e(N.money(u2.remaining))]; }), '')}</section>` + K.table(['Club', 'Catégorie', 'Dossiers', 'Dossiers subventionnés', 'Subvention totale', 'Part de l\'enveloppe'], rows.map((x) => [`<strong>${e(x.c.name)}</strong>`, e(x.c.category), String(x.n), String(x.granted), e(N.money(x.total)), `${Math.round((x.total / env.total) * 100)} %`]), 'Aucun club.')));
    K.on(root, { csv: () => N.export.csv('subventions-clubs', [['Club', 'Catégorie', 'Dossiers', 'Dossiers subventionnés', 'Subvention totale (MAD)']].concat(rows.map((x) => [x.c.name, x.c.category, x.n, x.granted, x.total]))) });
  });

  N.views.register('parametres', (main, ctx) => {
    K.profile(main, ctx);
    const u = ctx.user, root = main.firstElementChild;
    const p = N.ade.profile();
    const mine = N.ade.list().find((m) => m.userId === u.id);
    const sec = document.createElement('section');
    sec.className = `${cls.card} flex flex-col gap-4`;
    sec.innerHTML = `<h2 class="font-headline text-headline-sm">Profil de l’ADE</h2>
      ${mine ? `<div class="grid grid-cols-2 md:grid-cols-4 gap-3">${K.box('Votre poste', mine.poste)}${K.box('Mandat', mine.year || '—')}${K.box('Depuis le', N.dates.short(mine.start))}${K.box('CNE', mine.cne || '—')}</div>` : ''}
      <div class="flex flex-wrap items-center gap-4"><div data-logo class="w-20 h-20 border-2 border-light-outline rounded-md bg-light-surface-container flex items-center justify-center font-headline text-headline-md overflow-hidden">${e(p.short || 'ADE')}</div><div class="flex flex-wrap gap-2">${K.btn('Changer le logo', 'data-act="logo"', 'sm', 'add_photo_alternate')}${p.logo ? K.btn('Retirer', 'data-act="logo-rm"', 'sm', 'delete') : ''}</div></div>
      <form data-f="ade" class="grid grid-cols-1 md:grid-cols-2 gap-4" novalidate>
        <label class="flex flex-col gap-1 font-label text-label-md">Nom de l’association<input name="name" required minlength="3" maxlength="100" value="${e(p.name)}" class="${cls.input}"></label>
        <label class="flex flex-col gap-1 font-label text-label-md">Sigle<input name="short" maxlength="12" value="${e(p.short || '')}" class="${cls.input}"></label>
        <label class="flex flex-col gap-1 font-label text-label-md">Année de mandat<input name="year" maxlength="9" pattern="\\d{4}-\\d{4}" value="${e(p.year || '')}" class="${cls.input}" placeholder="2026-2027"></label>
        <label class="flex flex-col gap-1 font-label text-label-md">E-mail de l’ADE<input name="email" type="email" maxlength="100" value="${e(p.email || '')}" class="${cls.input}"></label>
        <label class="md:col-span-2 flex flex-col gap-1 font-label text-label-md">Description<textarea name="description" rows="3" maxlength="600" class="${cls.input}">${e(p.description || '')}</textarea></label>
        <div class="md:col-span-2 flex justify-end"><button type="submit" class="${cls.p}">Enregistrer l’ADE</button></div></form>
      <h3 class="font-label text-label-md uppercase">Bureau de l’ADE (mandat en cours)</h3>
      ${K.table(['Nom', 'CNE', 'Poste', 'Filière · niveau', 'Mandat'], N.ade.list().map((m) => [`<strong>${e(m.name)}</strong>`, e(m.cne), e(m.poste), e([m.filiere, m.niveau].filter(Boolean).join(' · ') || '—'), e(`${m.year || ''} · depuis ${N.dates.short(m.start)}`)]), '')}`;
    root.insertBefore(sec, root.children[2] || null);
    if (p.logo) N.files.url(p.logo).then((url) => { if (url) sec.querySelector('[data-logo]').innerHTML = `<img alt="Logo de l’ADE" src="${e(url)}" class="w-full h-full object-cover">`; });
    K.on(sec, {
      logo: () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp';
        inp.addEventListener('change', async () => {
          const f = inp.files[0]; if (!f) return;
          if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) { N.toast('Image JPEG/PNG/WebP de 5 Mo maximum.', 'error'); return; }
          const meta = await N.files.put(f, { kind: 'logo', maxDim: 400 });
          if (p.logo && !String(p.logo).startsWith('srv-')) N.files.remove(p.logo);
          if (N.ui.report(await N.ade.updateProfile({ logo: meta.id }, u), 'Logo mis à jour.')) ctx.refresh();
        });
        inp.click();
      },
      'logo-rm': async () => { if (p.logo && !String(p.logo).startsWith('srv-')) N.files.remove(p.logo); if (N.ui.report(await N.ade.updateProfile({ logo: null }, u), 'Logo retiré.')) ctx.refresh(); },
    });
    sec.querySelector('[data-f=ade]').addEventListener('submit', async (ev) => {
      ev.preventDefault(); if (!N.validateForm(ev.target)) return;
      const f = ev.target;
      const g = (k) => f.elements[k].value.trim();
      if (N.ui.report(await N.ade.updateProfile({ name: g('name'), short: g('short'), year: g('year'), email: g('email'), description: g('description') }, u), 'Profil de l’ADE mis à jour.')) ctx.refresh();
    });
  });
})();
