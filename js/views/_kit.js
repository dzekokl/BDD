/* N7SL view kit: shared HTML builders for the data-driven views. Loaded before each views/*.js */
(function () {
  'use strict';
  const N = window.N7SL;
  const e = (s) => N.esc(s);
  const B = 'inline-flex items-center justify-center gap-2 border-2 border-light-outline rounded font-label';
  const cls = {
    p: `${B} px-4 py-2.5 bg-light-primary text-light-on-primary shadow-brutal-sm text-label-lg`,
    s: `${B} px-4 py-2.5 bg-light-surface-container-lowest text-light-on-surface shadow-brutal-sm text-label-lg hover:bg-light-surface-container-low`,
    d: `${B} px-4 py-2.5 bg-light-error-container text-light-on-error-container shadow-brutal-sm text-label-lg`,
    sm: `${B} px-3 py-1.5 bg-light-surface-container-lowest text-light-on-surface text-label-md hover:bg-light-surface-container-low`,
    card: 'bg-light-surface-container-lowest border-2 border-light-outline rounded-md p-4 md:p-5 shadow-brutal',
    input: 'w-full bg-light-surface-container-lowest border-2 border-light-outline rounded px-3 py-2 font-body text-body-md text-light-on-surface',
  };
  const kit = {
    cls, e,
    btn(label, attrs, kind, icon) { return `<button type="button" class="${cls[kind || 's']}" ${attrs || ''}>${icon ? `<span class="material-symbols-outlined text-[18px]" aria-hidden="true">${icon}</span>` : ''}<span>${e(label)}</span></button>`; },
    page(title, sub, right, body) {
      return `<header class="flex flex-wrap items-center justify-between gap-4"><div><h1 class="font-display text-display-lg-mobile md:text-display-lg text-light-on-surface">${e(title)}</h1>${sub ? `<p class="font-body text-body-md md:text-body-lg text-light-on-surface-variant mt-1">${e(sub)}</p>` : ''}</div>${right ? `<div class="flex flex-wrap items-center gap-2 max-w-full">${right}</div>` : ''}</header>${body || ''}`;
    },
    pill(text) { return `<span class="px-3 py-1.5 bg-light-surface-container-lowest border-2 border-light-outline rounded font-label text-label-md text-light-on-surface tabular-nums">${e(text)}</span>`; },
    kpis(items) {
      return `<section class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-${Math.min(items.length, 4)} gap-3 sm:gap-5 items-stretch">${items.map((k) => `<article class="h-full ${cls.card} flex flex-col justify-between gap-2"><span class="font-label text-label-md text-light-on-surface-variant uppercase">${e(k[0])}</span><h2 class="font-headline text-headline-md text-light-on-surface tabular-nums">${e(k[1])}</h2>${k[2] ? `<p class="font-body text-body-md text-light-on-surface-variant">${e(k[2])}</p>` : ''}</article>`).join('')}</section>`;
    },
    box(label, value) { return `<div class="p-3.5 bg-light-surface-container-low border-2 border-light-outline rounded"><span class="font-label text-label-sm text-light-on-surface-variant uppercase block">${e(label)}</span><span class="font-label text-label-md text-light-on-surface mt-1 block">${e(value)}</span></div>`; },
    clubName(id) { if (id == null || id === 'ADE') return 'ADE ENSET'; const c = N.clubs.get(id); return c ? c.name : id; },
    roomName(id) { const r = N.rooms.get(id); return r ? r.name : ''; },
    where(r) { return r.roomId ? kit.roomName(r.roomId) : (r.roomWishId ? kit.roomName(r.roomWishId) : (r.place || '—')); },
    when(r) { return r.endDate && r.endDate > r.date ? `${N.dates.short(r.date)} → ${N.dates.short(r.endDate)} · ${r.start}–${r.end} / jour` : `${N.dates.short(r.date)} · ${r.start}–${r.end}`; },
    stLabel(code) { const m = N.STATUS[code]; return m ? (m.short || m.label) : (code || '—'); },
    timeline(r) {
      const ic = { done: 'check_circle', current: 'pending', todo: 'radio_button_unchecked', revision: 'edit_note', refused: 'cancel' };
      return `<ol class="flex flex-col gap-2">${N.workflow.timeline(r).map((s) => `<li class="flex items-center gap-2.5 font-body text-body-md ${s.state === 'todo' ? 'text-light-on-surface-variant' : 'text-light-on-surface'}"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">${ic[s.state] || ic.todo}</span><span class="font-label text-label-md">${e(s.label)}</span>${s.by ? `<span class="text-light-on-surface-variant">· ${e(s.by)}${s.at ? ' · ' + e(N.dates.ts(s.at)) : ''}</span>` : ''}${s.state === 'current' ? '<span class="font-label text-label-sm">(en cours)</span>' : ''}</li>`).join('')}</ol>`;
    },
    history(r) {
      const lab = { created: 'Créé', submitted: 'Soumis', approved: 'Visa', signed: 'Signature', revision: 'Correction demandée', refused: 'Refusé', resubmitted: 'Renvoyé', bilan: 'Bilan déposé', paper: 'Papier', room: 'Salle' };
      const users = N.users.list();
      const nm = (id) => (users.find((u) => u.id === id) || {}).name || id;
      const dec = {}; N.workflow.decisions(r.id).forEach((d) => { dec[d.id] = d; });
      return `<ul class="flex flex-col gap-1.5">${r.log.map((l, i) => [l, i]).reverse().map(([l, i]) => { const d = dec[`${r.id}-d${i}`]; return `<li class="font-body text-body-md text-light-on-surface-variant"><span class="font-label text-label-md text-light-on-surface">${e(lab[l.action] || l.action)}</span> · ${e(nm(l.by))} · ${e(N.dates.ts(l.at))}${d && d.from && d.from !== d.to ? ` · <span class="font-label text-label-sm">${e(kit.stLabel(d.from))} → ${e(kit.stLabel(d.to))}</span>` : ''}${l.note ? `<br><span class="italic">« ${e(l.note)} »</span>` : ''}</li>`; }).join('')}</ul>`;
    },
    /** Detail panel of a request (fields, description, notes, timeline). */
    detail(r, extra) {
      const cids = Array.isArray(r.clubIds) && r.clubIds.length ? r.clubIds : [r.clubId];
      const clubsLabel = cids.map((cid) => { const cl = N.clubs.get(cid); return cl ? (cl.short || cl.name) + (cid === r.clubId ? ' (Initiateur)' : '') : cid; }).join(' · ');
      const approvals = r.parrainApprovals || {};
      const coHtml = cids.length > 1 ? `<div class="p-2.5 border-2 border-light-outline rounded bg-light-surface-container-low text-sm"><strong>Co-organisation (${cids.length} clubs) :</strong> ${cids.map((cid) => { const cl = N.clubs.get(cid); const ok = !!approvals[cid]; return `<span class="inline-block ml-1.5 px-2 py-0.5 rounded border ${ok ? 'bg-emerald-100 border-emerald-700 text-emerald-900' : 'bg-amber-50 border-amber-600 text-amber-900'}">${e(cl ? (cl.short || cl.name) : cid)} : ${ok ? '✓ Parrain OK' : '⏳ En attente parrain'}</span>`; }).join('')}</div>` : '';
      return `<div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b-2 border-light-outline-variant"><div><span class="font-mono text-label-sm text-light-primary tabular-nums">#${e(r.id)}</span><h2 class="font-headline text-headline-md text-light-on-surface mt-1">${e(r.title)}</h2><p class="font-body text-body-md text-light-on-surface-variant">${e(clubsLabel)} · ${e(r.type)}</p></div>${N.ui.statusBadge(r.status)}</div>
      ${coHtml}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${kit.box('Date & horaire', kit.when(r))}${kit.box('Lieu', kit.where(r))}${kit.box('Budget estimé', N.money(r.budget))}${kit.box('Participants attendus', r.attendance + ' personnes')}${r.audience ? kit.box('Public cible', r.audience) : ''}${r.ade && r.ade.subvention ? kit.box('Subvention ADE', N.money(r.ade.subvention)) : ''}${r.logistics && r.logistics.needed ? kit.box('Logistique', r.logistics.items || 'Demandée') : ''}</div>
      <div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-1.5">Description</h3><p class="font-body text-body-md text-light-on-surface-variant max-w-prose">${e(r.description)}</p></div>
      ${r.objectives ? `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-1.5">Objectifs</h3><p class="font-body text-body-md text-light-on-surface-variant max-w-prose">${e(r.objectives)}</p></div>` : ''}
      ${r.speakers ? `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-1.5">Intervenants</h3><p class="font-body text-body-md text-light-on-surface-variant max-w-prose">${e(r.speakers)}</p></div>` : ''}
      ${r.note ? `<p class="p-3 border-2 border-light-outline bg-light-tertiary-container text-light-on-tertiary-container rounded font-body text-body-md"><strong>Dernier motif :</strong> ${e(r.note)}</p>` : ''}
      ${extra || ''}
      ${kit.docsBlock(r)}${kit.prizesBlock(r)}
      <div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-2">Circuit de validation</h3>${kit.timeline(r)}</div>
      <details><summary class="font-label text-label-md cursor-pointer">Historique détaillé</summary><div class="mt-2">${kit.history(r)}${r.dbId ? `<p class="mt-2"><a href="./historique.html?id=${e(r.dbId)}" target="_blank" rel="noopener" class="font-label text-label-md underline" data-histo>Ouvrir la page d’historique complète</a></p>` : ''}</div></details>`;
    },
    /** Documents (Document entity) of a request: versioned, downloadable. opts.remove shows a delete button. */
    docsRows(list, opts) {
      opts = opts || {};
      return list.map((d) => [`<strong>${e(N.DOC_TYPES[d.type] || d.type)}</strong>`, `v${d.version}`, e(d.name), e(N.dates.ts(d.at)), e(d.byName || '—'), d.size ? e(`${Math.max(1, Math.round(d.size / 1024))} Ko`) : (d.generated ? 'PDF généré' : '—'), `<div class="flex flex-wrap gap-2">${kit.btn('Ouvrir', `data-doc="${e(d.id)}"`, 'sm', 'download')}${opts.remove ? kit.btn('Supprimer', `data-doc-rm="${e(d.id)}"`, 'sm', 'delete') : ''}</div>`]);
    },
    docsBlock(r) {
      const l = N.documents.list({ requestId: r.id });
      if (!l.length) return '';
      return `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-2">Documents</h3>${kit.table(['Type', 'Version', 'Fichier', 'Date', 'Par', 'Taille', ''], kit.docsRows(l))}</div>`;
    },
    prizesBlock(r) {
      const l = N.prizes.list({ requestId: r.id });
      if (!l.length) return '';
      return `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-2">Prix décernés</h3>${kit.table(['Rang', 'Prix', 'Lauréat', 'Montant'], l.map((p) => [p.rank ? String(p.rank) : '—', `<strong>${e(p.title)}</strong>${p.description ? `<br><span class="text-light-on-surface-variant">${e(p.description)}</span>` : ''}`, e(p.winner || '—'), p.amount ? e(N.money(p.amount)) : '—']))}</div>`;
    },
    /** opens an uploaded document, or renders a generated one as a PDF on demand */
    async openDoc(id) {
      const d = N.documents.list().find((x) => x.id === id);
      if (!d) return;
      if (d.serverUrl) { const a = document.createElement('a'); a.href = d.serverUrl; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); return; }
      if (d.fileId) {
        const url = await N.files.url(d.fileId);
        if (!url) { N.toast('Fichier introuvable dans ce navigateur.', 'error'); return; }
        const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.download = d.name; document.body.appendChild(a); a.click(); a.remove(); return;
      }
      const r = N.requests.get(d.requestId);
      const club = N.clubs.get(r.clubId);
      const sigs = N.workflow.decisions(r.id).filter((x) => x.action === 'approved' || x.action === 'signed').map((x) => [kit.stLabel(x.from) + ' → ' + kit.stLabel(x.to), x.byName, N.dates.ts(x.at), x.note || '']);
      const fields = [['Référence', r.id], ['Activité', r.title], ['Club', club ? club.name : ''], ['Type', r.type], ['Date', kit.when(r)], ['Lieu', kit.where(r)], ['Participants attendus', String(r.attendance)], ['Public cible', r.audience || '—'], ['Budget estimé', N.money(r.budget)], ['Subvention ADE', N.money(r.ade && r.ade.subvention)]];
      const sections = [{ heading: 'Activité', columns: ['Champ', 'Valeur'], rows: fields }, { heading: 'Visas', columns: ['Étape', 'Par', 'Date', 'Note'], rows: sigs }];
      if (d.type === 'bilan' && r.bilan) sections.push({ heading: 'Bilan', columns: ['Champ', 'Valeur'], rows: [['Résumé', r.bilan.summary], ['Points forts', r.bilan.strengths || '—'], ['Difficultés', r.bilan.difficulties || '—'], ['Participants réels', String(r.bilan.participants)], ['Budget réel', N.money(r.bilan.budgetReal)]] });
      N.export.pdf({ title: d.name.replace(/\.pdf$/, ''), ref: r.id, club: club ? { short: club.short, name: club.name, logo: club.logo } : null, subtitle: `${N.DOC_TYPES[d.type] || d.type} · version ${d.version}`, filename: `${d.type}-${r.id}-v${d.version}`, sections });
    },
    /** Compact selectable list item */
    item(r, active, sub) {
      return `<button type="button" data-pick="${e(r.id)}" class="text-left w-full border-2 border-light-outline rounded-md p-4 flex flex-col gap-2 ${active ? 'bg-light-secondary-container shadow-brutal' : 'bg-light-surface-container-lowest shadow-brutal-sm hover:bg-light-surface-container-low'}"><div class="flex items-center justify-between gap-2"><span class="font-mono text-label-sm tabular-nums">#${e(r.id)}</span><span class="px-2 py-0.5 bg-light-surface-container-lowest border-2 border-light-outline rounded-sm font-label text-label-sm tabular-nums">${e(N.dates.short(r.date))}</span></div><h3 class="font-headline text-headline-sm">${e(r.title)}</h3><p class="font-body text-body-md">${e(kit.clubName(r.clubId))} · ${e(sub || kit.where(r))}</p></button>`;
    },
    table(cols, rows, empty) {
      if (!rows.length) return N.ui.emptyState(empty || 'Aucun élément.');
      return `<div class="overflow-x-auto w-0 min-w-full border-2 border-light-outline rounded-md bg-light-surface-container-lowest"><table class="w-full text-left"><thead class="bg-light-surface-container"><tr>${cols.map((c) => `<th class="px-3 py-2 font-label text-label-md uppercase border-b-2 border-light-outline whitespace-nowrap">${e(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="border-b border-light-outline-variant">${r.map((c) => `<td class="px-3 py-2 font-body text-body-md align-top">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    },
    tabs(items, cur, attr) {
      return `<div role="tablist" class="flex flex-wrap gap-2">${items.map((t) => `<button type="button" role="tab" aria-selected="${t[0] === cur}" ${attr || 'data-tab'}="${e(t[0])}" class="px-3 py-1.5 border-2 border-light-outline rounded font-label text-label-md ${t[0] === cur ? 'bg-light-secondary-container shadow-brutal-sm' : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'}">${e(t[1])}</button>`).join('')}</div>`;
    },
    /** mount html in main inside a fresh root (so listeners never stack). Returns root. */
    mount(main, html) {
      main.innerHTML = '';
      const root = document.createElement('div');
      root.className = 'flex flex-col gap-6 min-w-0';
      root.innerHTML = html;
      main.appendChild(root);
      root.addEventListener('click', (ev) => {
        const o = ev.target.closest('[data-doc]');
        if (o && root.contains(o)) { ev.preventDefault(); kit.openDoc(o.getAttribute('data-doc')); return; }
        const rm = ev.target.closest('[data-doc-rm]');
        if (rm && root.contains(rm)) {
          ev.preventDefault();
          N.ui.ask({ title: 'Supprimer ce document ?', text: 'Cette version sera définitivement supprimée.', submit: 'Supprimer', danger: true }, async () => { const r = await N.documents.remove(rm.getAttribute('data-doc-rm'), N.auth.current()); if (r.ok) { N.toast('Document supprimé.', 'success'); if (window.N7SL_router) window.N7SL_router.rerender(); } return r; });
        }
      });
      return root;
    },
    /** delegate clicks on [data-act]; handlers: {name:(el,ev)=>{}} */
    on(root, handlers) {
      root.addEventListener('click', (ev) => {
        const el = ev.target.closest('[data-act]');
        if (!el || !root.contains(el)) return;
        const h = handlers[el.getAttribute('data-act')];
        if (h) { ev.preventDefault(); h(el, ev); }
      });
    },
    profile(main, ctx) { return profileView(main, ctx); },
  };

  const LAB = 'flex flex-col gap-1 font-label text-label-md';
  function roleFields(u) {
    const I = (n, label, v, extra) => `<label class="${LAB}">${label}<input name="${n}" maxlength="100" value="${e(v || '')}" ${extra || ''} class="${cls.input}"></label>`;
    if (u.role === 'parrain') return `${I('grade', 'Grade', u.grade)}${I('dept', 'Département', u.dept)}${I('office', 'Bureau', u.office)}`;
    if (['ve', 'vd', 'sg'].includes(u.role)) return `${I('fonction', 'Fonction administrative', u.fonction)}${I('service', 'Service', u.service)}${I('office', 'Bureau', u.office)}${I('phoneInternal', 'Téléphone interne', u.phoneInternal)}`;
    return '';
  }
  function studentBlock(u) {
    const st = u.studentId ? N.students.get(u.studentId) : null;
    if (!st) return '';
    return `<section class="${cls.card} flex flex-col gap-3"><h2 class="font-headline text-headline-sm">Fiche étudiant</h2><div class="grid grid-cols-2 md:grid-cols-4 gap-3">${kit.box('CNE', st.cne)}${kit.box('Filière', st.filiere || '—')}${kit.box('Niveau', st.niveau || '—')}${kit.box('Année universitaire', st.annee || '—')}</div><p class="font-body text-label-sm text-light-on-surface-variant">Ces informations sont gérées par le service Vie Estudiantine.</p></section>`;
  }
  /* Shared "parametres" view: profile, password, prefs (all roles) */
  function profileView(main, ctx) {
    const u = N.auth.current();
    const prefs = u.prefs || {};
    const root = kit.mount(main, kit.page('Paramètres', 'Profil, mot de passe et notifications', '', `
      <section class="${cls.card} flex flex-col gap-4"><h2 class="font-headline text-headline-sm">Profil</h2>
        <div class="flex flex-wrap items-center gap-4"><div data-avatar class="w-20 h-20 border-2 border-light-outline rounded-md bg-light-surface-container flex items-center justify-center font-headline text-headline-md overflow-hidden">${e(u.initials || '')}</div>
          <div class="flex flex-wrap gap-2">${kit.btn('Changer la photo', 'data-act="photo"', 'sm', 'add_a_photo')}${u.photo ? kit.btn('Retirer', 'data-act="photo-rm"', 'sm', 'delete') : ''}</div></div>
        <form data-f="profile" class="grid grid-cols-1 md:grid-cols-2 gap-4" novalidate>
          <label class="flex flex-col gap-1 font-label text-label-md">Prénom *<input name="firstName" required minlength="2" maxlength="50" value="${e(u.firstName || '')}" class="${cls.input}"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Nom *<input name="lastName" required minlength="2" maxlength="80" value="${e(u.lastName || '')}" class="${cls.input}"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Email institutionnel<input value="${e(u.email)}" disabled class="${cls.input} opacity-70"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Téléphone<input name="phone" type="tel" maxlength="20" value="${e(u.phone || '')}" class="${cls.input}"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Sexe<select name="sexe" class="${cls.input}"><option value="">—</option><option value="F" ${u.sexe === 'F' ? 'selected' : ''}>Féminin</option><option value="M" ${u.sexe === 'M' ? 'selected' : ''}>Masculin</option></select></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Date de naissance<input name="birthDate" type="date" max="${N.dates.todayISO()}" value="${e(u.birthDate || '')}" class="${cls.input}"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">CIN<input name="cin" maxlength="10" value="${e(u.cin || '')}" class="${cls.input}"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Fonction<input value="${e(u.title)}" disabled class="${cls.input} opacity-70"></label>
          ${roleFields(u)}
          <div class="md:col-span-2 flex justify-end"><button type="submit" class="${cls.p}">Enregistrer le profil</button></div></form></section>
      ${studentBlock(u)}
      <section class="${cls.card} flex flex-col gap-4"><h2 class="font-headline text-headline-sm">Notifications</h2>
        <form data-f="prefs" class="flex flex-col gap-3">
          <label class="flex items-center gap-3 font-body text-body-md"><input type="checkbox" name="emailNotif" ${prefs.emailNotif !== false ? 'checked' : ''}> Être notifié(e) par email des nouveaux dossiers et décisions</label>
          <label class="flex items-center gap-3 font-body text-body-md"><input type="checkbox" name="digest" ${prefs.digest ? 'checked' : ''}> Recevoir un récapitulatif hebdomadaire</label>
          <div class="flex justify-end"><button type="submit" class="${cls.p}">Enregistrer les préférences</button></div></form></section>
      <section class="${cls.card} flex flex-col gap-4"><h2 class="font-headline text-headline-sm">Mot de passe</h2>
        <form data-f="pwd" class="grid grid-cols-1 md:grid-cols-3 gap-4" novalidate>
          <label class="flex flex-col gap-1 font-label text-label-md">Mot de passe actuel *<input type="password" name="cur" required autocomplete="current-password" class="${cls.input}"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Nouveau *<input id="np" type="password" name="next" required data-strong autocomplete="new-password" class="${cls.input}"></label>
          <label class="flex flex-col gap-1 font-label text-label-md">Confirmation *<input type="password" name="again" required data-match="#np" data-error="La confirmation ne correspond pas." autocomplete="new-password" class="${cls.input}"></label>
          <p class="md:col-span-3 font-body text-label-sm text-light-on-surface-variant">8 caractères minimum, avec majuscule, minuscule et chiffre.</p>
          <div class="md:col-span-3 flex justify-end"><button type="submit" class="${cls.p}">Changer le mot de passe</button></div></form></section>`));
    const fd = (f) => Object.fromEntries(new FormData(f).entries());
    const av = root.querySelector('[data-avatar]');
    if (u.photo) N.files.url(u.photo).then((url) => { if (url) av.innerHTML = `<img alt="Photo de profil" src="${e(url)}" class="w-full h-full object-cover">`; });
    kit.on(root, {
      photo: () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp';
        inp.addEventListener('change', async () => {
          const f = inp.files[0]; if (!f) return;
          if (!/^image\/(jpeg|png|webp)$/.test(f.type) || f.size > 5 * 1024 * 1024) { N.toast('Image JPEG/PNG/WebP de 5 Mo maximum.', 'error'); return; }
          const meta = await N.files.put(f, { kind: 'avatar', maxDim: 400 });
          if (u.photo && !String(u.photo).startsWith('srv-')) N.files.remove(u.photo);
          if (N.ui.report(await N.users.update(u.id, { photo: meta.id }, u), 'Photo mise à jour.')) ctx.refresh();
        });
        inp.click();
      },
      'photo-rm': async () => { if (u.photo && !String(u.photo).startsWith('srv-')) N.files.remove(u.photo); if (N.ui.report(await N.users.update(u.id, { photo: null }, u), 'Photo retirée.')) ctx.refresh(); },
    });
    root.querySelector('[data-f=profile]').addEventListener('submit', async (ev) => {
      ev.preventDefault(); if (!N.validateForm(ev.target)) return;
      const v = fd(ev.target);
      const patch = { firstName: v.firstName.trim(), lastName: v.lastName.trim(), phone: v.phone, sexe: v.sexe, birthDate: v.birthDate, cin: v.cin };
      ['grade', 'dept', 'office', 'fonction', 'service', 'phoneInternal'].forEach((k) => { if (v[k] !== undefined) patch[k] = v[k]; });
      if (N.ui.report(await N.users.update(u.id, patch, u), 'Profil mis à jour.')) { N.ui.hydrateShell(); ctx.refresh(); }
    });
    root.querySelector('[data-f=prefs]').addEventListener('submit', async (ev) => {
      ev.preventDefault(); const f = ev.target;
      N.ui.report(await N.users.update(u.id, { prefs: Object.assign({}, prefs, { emailNotif: f.emailNotif.checked, digest: f.digest.checked }) }, u), 'Préférences enregistrées.');
    });
    root.querySelector('[data-f=pwd]').addEventListener('submit', async (ev) => {
      ev.preventDefault(); if (!N.validateForm(ev.target)) return;
      const v = fd(ev.target);
      const r = await N.auth.changePassword(u.id, v.cur, v.next);
      if (N.ui.report(r, 'Mot de passe modifié.')) ev.target.reset();
    });
  }
  const colIdx = (header, re) => header.findIndex((c) => re.test(String(c)));
  /** rows from a CSV/XLSX sheet -> [{cne,name,email,filiere,niveau,fonction}] (header optional: first column = CNE) */
  kit.sheetToStudents = function sheetToStudents(rows) {
    rows = rows.filter((r) => r.some((c) => String(c).trim()));
    if (!rows.length) return [];
    const hasHeader = rows[0].some((c) => /cne|nom|name|email|fili|niveau/i.test(String(c)));
    if (!hasHeader) return rows.map((r) => ({ cne: String(r[0] || '').trim(), name: String(r[1] || '').trim(), email: String(r[2] || '').trim() }));
    const h = rows[0];
    const ix = { cne: colIdx(h, /cne/i), name: colIdx(h, /^(nom|name)|nom et|nom complet/i), email: colIdx(h, /mail/i), filiere: colIdx(h, /fili/i), niveau: colIdx(h, /niveau|ann[ée]e/i), fonction: colIdx(h, /fonction|poste/i), present: colIdx(h, /pr[ée]sen/i) };
    const get = (r, k) => (ix[k] >= 0 ? String(r[ix[k]] || '').trim() : '');
    return rows.slice(1).map((r) => ({ cne: get(r, 'cne'), name: get(r, 'name'), email: get(r, 'email'), filiere: get(r, 'filiere'), niveau: get(r, 'niveau'), fonction: get(r, 'fonction'), present: ix.present >= 0 ? !/^(0|non|absent|false|n)$/i.test(get(r, 'present')) : undefined }));
  }
  kit.pickSheet = (cb) => {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.csv,.xlsx,.xls';
    inp.addEventListener('change', async () => {
      const file = inp.files[0]; if (!file) return;
      if (file.size > 5 * 1024 * 1024) { N.toast('Fichier trop volumineux (5 Mo max).', 'error'); return; }
      try { const rows = kit.sheetToStudents(await N.export.readSheet(file)); if (!rows.length) { N.toast('Aucune ligne exploitable dans le fichier.', 'error'); return; } cb(rows, file); }
      catch (err) { N.toast('Lecture du fichier impossible : ' + err.message, 'error'); }
    });
    inp.click();
  };
  kit.reportImport = (title, summary, errors) => N.openDialog({ title, icon: errors.length ? 'warning' : 'task_alt', text: `${summary}${errors.length ? ` — ${errors.length} ligne(s) ignorée(s) : ${errors.slice(0, 8).map((x) => `ligne ${x.line}${x.cne ? ` (${x.cne})` : ''} : ${x.error || 'étudiant inconnu'}`).join(' · ')}${errors.length > 8 ? ' …' : ''}` : ''}`, submitLabel: 'Fermer', fields: [] });

  /* ---------- Trombinoscopes PDF (en-tête ENSET · club · ADE) ---------- */
  const level = (m) => [m.filiere, m.niveau].filter(Boolean).join(' · ');
  const person = (m, role) => ({ name: m.name, role, line2: [level(m), m.cne ? 'CNE ' + m.cne : ''].filter(Boolean).join(' · '), email: m.email, photo: m.photo });
  kit.trombiClub = (c) => {
    const parrains = N.clubs.parrains(c.id).map((p) => ({ name: p.name, role: /\bmarraine\b/i.test(p.title || '') ? 'Marraine' : 'Marraine / Parrain', line2: (p.title || '').replace(/^ · | · $/g, ''), email: p.email, photo: p.photo }));
    const bureau = c.bureau || [];
    return N.export.trombinoscope({ title: 'Trombinoscope du bureau', subtitle: `${c.name} · mandat ${(bureau[0] && bureau[0].year) || ''}`.trim(), club: { short: c.short, name: c.name, logo: c.logo },
      leadersLabel: parrains.length > 1 ? 'Marraines & parrains' : 'Marraine / Parrain', leaders: parrains, membersLabel: `Bureau du club (${bureau.length})`, members: bureau.map((m) => person(m, m.poste)), filename: 'trombinoscope-' + (c.short || c.id) });
  };
  kit.trombiAde = () => {
    const l = N.ade.list(), p = N.ade.profile();
    const isPres = (m) => /^pr[ée]sident/i.test(m.poste || '') && !/vice/i.test(m.poste || '');
    return N.export.trombinoscope({ title: 'Trombinoscope du bureau de l’ADE', subtitle: `${p.name || 'ADE'} · mandat ${p.year || ''}`.trim(), leadersLabel: 'Présidence', leaders: l.filter(isPres).map((m) => person(m, m.poste)),
      membersLabel: `Bureau (${l.filter((m) => !isPres(m)).length})`, members: l.filter((m) => !isPres(m)).map((m) => person(m, m.poste)), filename: 'trombinoscope-ade' });
  };
  N.kit = kit;
})();
