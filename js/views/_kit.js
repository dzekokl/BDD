/* N7SL view kit: shared HTML builders for the data-driven views. Loaded before each views/*.js */
(function () {
  'use strict';
  const N = window.N7SL;
  const e = (s) => N.esc(s);
  const B = 'inline-flex items-center justify-center gap-2 border-2 border-light-outline rounded font-label whitespace-nowrap';
  const cls = {
    p: `${B} px-4 py-2.5 bg-light-primary text-light-on-primary shadow-brutal-sm text-label-lg`,
    s: `${B} px-4 py-2.5 bg-light-surface-container-lowest text-light-on-surface shadow-brutal-sm text-label-lg hover:bg-light-surface-container-low`,
    d: `${B} px-4 py-2.5 bg-light-error-container text-light-on-error-container shadow-brutal-sm text-label-lg`,
    sm: `${B} px-3 py-1.5 bg-light-surface-container-lowest text-light-on-surface text-label-md hover:bg-light-surface-container-low`,
    smd: `${B} n7-danger px-3 py-1.5 bg-light-surface-container-lowest text-light-on-surface text-label-md`,
    ok: `${B} n7-ok px-3 py-1.5 bg-light-surface-container-lowest text-light-on-surface text-label-md`,
    warn: `${B} n7-warn px-3 py-1.5 bg-light-surface-container-lowest text-light-on-surface text-label-md`,
    info: `${B} n7-info px-3 py-1.5 bg-light-surface-container-lowest text-light-on-surface text-label-md`,
    ic: `${B} n7-ic bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low`,
    icd: `${B} n7-ic n7-danger bg-light-surface-container-lowest text-light-on-surface`,
    card: 'bg-light-surface-container-lowest border-2 border-light-outline rounded-md p-4 md:p-5 shadow-brutal',
    input: 'w-full bg-light-surface-container-lowest border-2 border-light-outline rounded px-3 py-2 font-body text-body-md text-light-on-surface',
  };
  const kit = {
    cls, e,
    btn(label, attrs, kind, icon) {
      if (kind === 'ic' || kind === 'icd') return `<button type="button" class="${cls[kind]}" data-tip="${e(label)}" aria-label="${e(label)}" ${attrs || ''}><span class="material-symbols-outlined text-[20px]" aria-hidden="true">${icon || 'more_horiz'}</span></button>`;
      return `<button type="button" class="${cls[kind || 's']}" ${icon ? `aria-label="${e(label)}" data-tip-c="${e(label)}"` : ''} ${attrs || ''}>${icon ? `<span class="material-symbols-outlined text-[18px]" aria-hidden="true">${icon}</span>` : ''}<span${icon ? ' class="n7-lbl"' : ''}>${e(label)}</span></button>`;
    },
    /** buttons side by side on ONE line, right-aligned */
    actions(html, align) { return `<div class="n7-act flex flex-nowrap items-center ${align === 'left' ? 'justify-start' : 'justify-end'} gap-2">${html}</div>`; },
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
      const coHtml = cids.length > 1 ? `<div class="p-2.5 border-2 border-light-outline rounded bg-light-surface-container-low text-sm"><strong>Co-organisation (${cids.length} clubs) :</strong> ${cids.map((cid) => { const cl = N.clubs.get(cid); const ok = !!approvals[cid]; const inv = ((r.collab || {})[cid] || {}).reponse === 'EN_ATTENTE'; return `<span class="inline-block ml-1.5 px-2 py-0.5 rounded border ${ok ? 'bg-emerald-100 border-emerald-700 text-emerald-900' : 'bg-amber-50 border-amber-600 text-amber-900'}">${e(cl ? (cl.short || cl.name) : cid)} : ${ok ? '✓ Parrain OK' : inv ? '⏳ Invitation en attente' : '⏳ En attente parrain'}</span>`; }).join('')}</div>` : '';
      return `<div class="flex flex-wrap items-start justify-between gap-3 pb-4 border-b-2 border-light-outline-variant"><div><span class="font-mono text-label-sm text-light-primary tabular-nums">#${e(r.id)}</span><h2 class="font-headline text-headline-md text-light-on-surface mt-1">${e(r.title)}</h2><p class="font-body text-body-md text-light-on-surface-variant">${e(clubsLabel)} · ${e(r.type)}</p></div>${N.ui.statusBadge(r.status)}</div>
      ${coHtml}
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">${kit.box('Date & horaire', kit.when(r))}${kit.box('Lieu', kit.where(r))}${kit.box('Budget estimé', N.money(r.budget))}${kit.box('Participants attendus', r.attendance + ' personnes')}${r.audience ? kit.box('Public cible', r.audience) : ''}${r.ade && r.ade.subvention ? kit.box('Subvention ADE', N.money(r.ade.subvention)) : ''}${r.logistics && r.logistics.needed ? kit.box('Logistique', r.logistics.items || 'Demandée') : ''}</div>
      <div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-1.5">Description</h3><p class="font-body text-body-md text-light-on-surface-variant max-w-prose">${e(r.description)}</p></div>
      ${r.objectives ? `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-1.5">Objectifs</h3><p class="font-body text-body-md text-light-on-surface-variant max-w-prose">${e(r.objectives)}</p></div>` : ''}
      ${r.speakers ? `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-1.5">Intervenants</h3><p class="font-body text-body-md text-light-on-surface-variant max-w-prose">${e(r.speakers)}</p></div>` : ''}
      ${r.note ? `<p class="p-3 border-2 border-light-outline bg-light-tertiary-container text-light-on-tertiary-container rounded font-body text-body-md"><strong>Dernier motif :</strong> ${e(r.note)}</p>` : ''}
      ${extra || ''}
      ${(r.resources || []).length ? `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-2">Ressources demandées</h3>${kit.table(['Ressource', 'Type', 'Demandé', 'ADE', 'Vice-Direction'], r.resources.map((x) => [`<strong>${e(x.name)}</strong>`, x.kind === 'LOGISTIQUE' ? 'Logistique' : 'Matériel', `× ${x.qty}`, x.approved == null ? '—' : (x.approved ? `✓ × ${x.qtyApproved || x.qty}` : 'Non retenu'), x.adminApproved == null ? 'En attente' : (x.adminApproved ? '✓ Accordé' : 'Non accordé')]), '', { page: 0 })}</div>` : ''}
      ${kit.docsBlock(r)}${kit.prizesBlock(r)}
      <div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-2">Circuit de validation</h3>${kit.timeline(r)}</div>
      <details><summary class="font-label text-label-md cursor-pointer">Historique détaillé</summary><div class="mt-2">${kit.history(r)}${r.dbId ? `<p class="mt-2"><a href="./historique.html?id=${e(r.dbId)}" target="_blank" rel="noopener" class="font-label text-label-md underline" data-histo>Ouvrir la page d’historique complète</a></p>` : ''}</div></details>`;
    },
    /** Documents (Document entity) of a request: versioned, downloadable. opts.remove shows a delete button. */
    docsRows(list, opts) {
      opts = opts || {};
      return list.map((d) => [`<strong>${e(N.DOC_TYPES[d.type] || d.type)}</strong>`, `<span class="font-mono text-label-md">v${d.version}</span>`, kit.fileChip(d.name, d.mime), `<span class="whitespace-nowrap">${e(N.dates.ts(d.at))}</span>`, e(d.byName || '—'), d.size ? e(`${Math.max(1, Math.round(d.size / 1024))} Ko`) : (d.generated ? 'PDF généré' : '—'), kit.actions(`${kit.btn('Ouvrir', `data-doc="${e(d.id)}"`, 'sm', 'download')}${opts.remove ? kit.btn('Supprimer', `data-doc-rm="${e(d.id)}"`, 'smd', 'delete') : ''}`)]);
    },
    /** compact document list: icon, "Type · vN", one meta line, actions on the right (no wide table) */
    docsList(list, opts, empty) {
      opts = opts || {};
      if (!list.length) return N.ui.emptyState(empty || 'Aucun document.');
      return `<ul class="n7-docs border-2 border-light-outline rounded-md bg-light-surface-container-lowest divide-y divide-light-outline-variant">${list.map((d) => {
        const size = d.size ? `${Math.max(1, Math.round(d.size / 1024))} Ko` : (d.generated ? 'PDF généré' : '');
        const meta = [N.dates.ts(d.at), d.byName && d.byName !== '—' ? `par ${d.byName}` : '', size].filter(Boolean).join(' · ');
        return `<li class="flex items-center gap-3 px-3 py-2.5 min-w-0">${kit.fileChip(d.name, d.mime)}<div class="min-w-0 flex-1"><p class="font-headline text-body-md text-light-on-surface truncate"><strong>${e(N.DOC_TYPES[d.type] || d.type)}</strong> <span class="ml-1 px-1.5 py-0.5 border border-light-outline rounded-sm font-mono text-label-sm align-middle">v${e(d.version)}</span></p><p class="font-body text-label-md text-light-on-surface-variant truncate">${e(meta)}</p></div>${kit.actions(`${kit.btn('Ouvrir', `data-doc="${e(d.id)}"`, 'ic', 'download')}${opts.remove ? kit.btn('Supprimer', `data-doc-rm="${e(d.id)}"`, 'icd', 'delete') : ''}`)}</li>`;
      }).join('')}</ul>`;
    },
    docsBlock(r) {
      const l = N.documents.list({ requestId: r.id });
      if (!l.length) return '';
      return `<div><h3 class="font-label text-label-md text-light-on-surface uppercase mb-2">Documents</h3>${kit.docsList(l)}</div>`;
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
      if (d.serverUrl) {
        // on récupère le fichier nous-mêmes : en cas d'erreur, message dans la page (jamais de réponse JSON brute dans un onglet)
        let resp;
        try { resp = await fetch(d.serverUrl, { credentials: 'same-origin' }); } catch { N.toast('Serveur injoignable. Vérifiez votre connexion et réessayez.', 'error'); return; }
        if (!resp.ok) {
          let msg = resp.status === 404 ? 'Ce fichier est introuvable sur le serveur. Demandez au club de le déposer à nouveau.' : resp.status === 403 ? 'Vous n’avez pas accès à ce document.' : resp.status === 401 ? 'Votre session a expiré. Reconnectez-vous.' : 'Impossible d’ouvrir ce document pour le moment.';
          try { const j = await resp.json(); if (j && j.error) msg = j.error; } catch { /* réponse non JSON : message par défaut */ }
          N.toast(msg, 'error'); return;
        }
        const blob = await resp.blob(); const url = URL.createObjectURL(blob); const cd = resp.headers.get('Content-Disposition') || '';
        if (/^attachment/i.test(cd)) { const m = /filename="?([^";]+)"?/i.exec(cd); const a = document.createElement('a'); a.href = url; a.download = (m && m[1]) || d.name || 'document'; document.body.appendChild(a); a.click(); a.remove(); }
        else window.open(url, '_blank', 'noopener');
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return;
      }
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
      return `<button type="button" data-pick="${e(r.id)}" class="n7-wrap text-left w-full border-2 border-light-outline rounded-md p-4 flex flex-col gap-2 ${active ? 'bg-light-secondary-container shadow-brutal' : 'bg-light-surface-container-lowest shadow-brutal-sm hover:bg-light-surface-container-low'}"><div class="flex items-center justify-between gap-2"><span class="font-mono text-label-sm tabular-nums">#${e(r.id)}</span><span class="px-2 py-0.5 bg-light-surface-container-lowest border-2 border-light-outline rounded-sm font-label text-label-sm tabular-nums">${e(N.dates.short(r.date))}</span></div><h3 class="font-headline text-headline-sm">${e(r.title)}</h3><p class="font-body text-body-md">${e(kit.clubName(r.clubId))} · ${e(sub || kit.where(r))}</p></button>`;
    },
    /** table(cols, rows, empty, {page}) : header cells that are '' = action column (kept on one line, right-aligned). Paginated (10 rows) beyond opts.page. */
    table(cols, rows, empty, opts) {
      if (!rows.length) return N.ui.emptyState(empty || 'Aucun élément.');
      const size = opts && opts.page != null ? opts.page : 10;
      const act = cols.map((c) => c === '');
      return `<div class="border-2 border-light-outline rounded-md bg-light-surface-container-lowest" ${size ? `data-paged="${size}"` : ''}><div class="n7-tablewrap"><table class="w-full text-left"><thead class="bg-light-surface-container"><tr>${cols.map((c, i) => `<th class="px-3 py-2.5 font-label text-label-md uppercase border-b-2 border-light-outline whitespace-nowrap ${act[i] ? 'text-right w-px' : ''}">${e(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr class="border-b border-light-outline-variant last:border-b-0 hover:bg-light-surface-container-low/60">${r.map((c, i) => `<td data-label="${e(cols[i])}" class="px-3 py-2.5 font-body text-body-md align-middle ${act[i] ? 'n7-td-act whitespace-nowrap text-right w-px' : 'break-words'}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${size ? '<div data-pager></div>' : ''}</div>`;
    },
    /** vertical list of cards/blocks, paginated */
    list(items, empty, opts) {
      if (!items.length) return N.ui.emptyState(empty || 'Aucun élément.');
      const size = opts && opts.page != null ? opts.page : 8;
      return `<div ${size ? `data-paged="${size}" data-sel="[data-item]"` : ''}><div class="${(opts && opts.cls) || 'flex flex-col gap-4'}">${items.map((h) => `<div data-item class="contents">${h}</div>`).join('')}</div>${size ? '<div data-pager></div>' : ''}</div>`;
    },
    /** file type icon chip; the file name appears on hover / focus only */
    fileChip(name, mime) {
      const ext = String(name || '').split('.').pop().toLowerCase();
      const m = { pdf: ['picture_as_pdf', 'n7-f-red'], png: ['image', 'n7-f-green'], jpg: ['image', 'n7-f-green'], jpeg: ['image', 'n7-f-green'], webp: ['image', 'n7-f-green'], doc: ['description', 'n7-f-blue'], docx: ['description', 'n7-f-blue'], xls: ['table_chart', 'n7-f-green'], xlsx: ['table_chart', 'n7-f-green'], csv: ['table_chart', 'n7-f-green'], ppt: ['slideshow', 'n7-f-amber'], pptx: ['slideshow', 'n7-f-amber'], html: ['article', 'n7-f-blue'], zip: ['folder_zip', 'n7-f-amber'] }[ext] || (/^image\//.test(mime || '') ? ['image', 'n7-f-green'] : ['draft', 'n7-f-blue']);
      return `<span class="n7-file ${m[1]}" tabindex="0" role="img" data-tip="${e(name)}" aria-label="Fichier ${e(name)}"><span class="material-symbols-outlined text-[22px]" aria-hidden="true">${m[0]}</span></span>`;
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
        <form data-f="pwd" class="flex flex-col gap-4 max-w-3xl" novalidate>
          <label class="flex flex-col gap-1 font-label text-label-md md:max-w-sm">Mot de passe actuel *<input type="password" name="cur" required autocomplete="current-password" class="${cls.input}"></label>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label class="flex flex-col gap-1 font-label text-label-md">Nouveau mot de passe *<input id="np" type="password" name="next" required data-strong autocomplete="new-password" class="${cls.input}"></label>
            <label class="flex flex-col gap-1 font-label text-label-md">Confirmation *<input type="password" name="again" required data-match="#np" data-error="La confirmation ne correspond pas." autocomplete="new-password" class="${cls.input}"></label>
          </div>
          <p class="font-body text-label-sm text-light-on-surface-variant">8 caractères minimum, avec majuscule, minuscule et chiffre.</p>
          <div class="flex justify-end"><button type="submit" class="${cls.p}">Changer le mot de passe</button></div></form></section>`));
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

  /* ---------- pagination (tables and lists) : markup carries data-paged="N" [data-sel], wired by a MutationObserver ---------- */
  function initPager(box) {
    if (box.getAttribute('data-pg')) return;
    box.setAttribute('data-pg', '1');
    const size = Number(box.getAttribute('data-paged')) || 10;
    const sel = box.getAttribute('data-sel') || 'tbody > tr';
    const items = Array.from(box.querySelectorAll(sel));
    const pager = box.querySelector(':scope > [data-pager]');
    if (!pager || items.length <= size) { if (pager) pager.remove(); return; }
    const pages = Math.ceil(items.length / size);
    let page = 1;
    const win = () => { const a = [1]; for (let i = Math.max(2, page - 1); i <= Math.min(pages - 1, page + 1); i++) a.push(i); if (pages > 1) a.push(pages); return Array.from(new Set(a)); };
    const draw = () => {
      items.forEach((it, i) => it.classList.toggle('hidden', i < (page - 1) * size || i >= page * size));
      const nums = win(); let prev = 0; let h = '';
      nums.forEach((n) => { if (n - prev > 1) h += '<span class="px-1 text-light-on-surface-variant" aria-hidden="true">…</span>'; h += `<button type="button" data-pg-n="${n}" aria-label="Page ${n}" ${n === page ? 'aria-current="page"' : ''} class="min-w-[36px] h-9 px-2 border-2 border-light-outline rounded font-label text-label-md tabular-nums ${n === page ? 'bg-light-primary text-light-on-primary' : 'bg-light-surface-container-lowest hover:bg-light-surface-container-low'}">${n}</button>`; prev = n; });
      pager.className = 'flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 border-t-2 border-light-outline bg-light-surface-container-low';
      pager.innerHTML = `<span class="font-label text-label-md text-light-on-surface-variant tabular-nums">${(page - 1) * size + 1}–${Math.min(items.length, page * size)} sur ${items.length}</span><nav class="flex items-center gap-1.5" aria-label="Pagination"><button type="button" data-pg-d="-1" aria-label="Page précédente" ${page === 1 ? 'disabled' : ''} class="n7-ic border-2 border-light-outline rounded bg-light-surface-container-lowest disabled:opacity-40"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_left</span></button>${h}<button type="button" data-pg-d="1" aria-label="Page suivante" ${page === pages ? 'disabled' : ''} class="n7-ic border-2 border-light-outline rounded bg-light-surface-container-lowest disabled:opacity-40"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">chevron_right</span></button></nav>`;
    };
    pager.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b || b.disabled) return;
      if (b.hasAttribute('data-pg-n')) page = Number(b.getAttribute('data-pg-n')); else page = Math.min(pages, Math.max(1, page + Number(b.getAttribute('data-pg-d'))));
      draw();
    });
    draw();
  }
  const scanPagers = () => document.querySelectorAll('[data-paged]:not([data-pg])').forEach(initPager);
  if (!window.__n7pg) { window.__n7pg = true; new MutationObserver(scanPagers).observe(document.documentElement, { childList: true, subtree: true }); document.addEventListener('DOMContentLoaded', scanPagers); scanPagers(); }

  /* ---------- searchable select (single / multiple) ----------
     kit.combo({name, options:[{value,label,sub,disabled}], value | values, multi, placeholder, other}) ; hidden inputs carry the value(s),
     a bubbling "change" event is fired on the .n7-combo element. other:true adds a free-text choice (field name+'Other'). */
  kit.combo = function combo(o) {
    const vals = o.multi ? (o.values || []).map(String) : (o.value != null && o.value !== '' ? [String(o.value)] : []);
    const opts = (o.options || []).slice();
    if (o.other) opts.push({ value: '__other__', label: o.otherLabel || 'Autre (préciser)…', other: true });
    const li = (x) => `<li role="option" tabindex="-1" data-v="${e(x.value)}" data-label="${e(x.label)}" data-s="${e(`${x.label} ${x.sub || ''}`.toLowerCase())}" ${x.disabled ? 'aria-disabled="true" data-disabled="1"' : ''} class="n7-combo-opt flex items-center justify-between gap-3 px-3 py-2 cursor-pointer font-body text-body-md ${x.disabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-light-surface-container-low'}"><span class="min-w-0"><span class="block ${x.other ? 'italic' : ''}">${e(x.label)}</span>${x.sub ? `<span class="block text-label-sm ${x.disabled ? 'text-light-on-error-container' : 'text-light-on-surface-variant'}">${e(x.sub)}</span>` : ''}</span><span class="material-symbols-outlined text-[18px] n7-combo-check hidden" aria-hidden="true">check</span></li>`;
    return `<div class="n7-combo relative" data-combo data-multi="${o.multi ? 1 : 0}" data-name="${e(o.name)}" data-ph="${e(o.placeholder || 'Choisir…')}" data-other="${o.other ? 1 : 0}">
      <button type="button" data-combo-trigger aria-haspopup="listbox" aria-expanded="false" class="n7-wrap w-full flex items-center justify-between gap-2 text-left bg-light-surface-container-lowest border-2 border-light-outline rounded px-3 py-2 font-body text-body-md"><span data-combo-label class="truncate"></span><span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">expand_more</span></button>
      <div data-combo-panel class="n7-combo-panel hidden absolute left-0 right-0 z-30 mt-1 bg-light-surface-container-lowest border-2 border-light-outline rounded shadow-brutal"><div class="p-2 border-b-2 border-light-outline"><input type="search" data-combo-q autocomplete="off" aria-label="Rechercher" placeholder="${e(o.searchPlaceholder || 'Rechercher…')}" class="${cls.input}"></div><ul role="listbox" ${o.multi ? 'aria-multiselectable="true"' : ''} class="max-h-60 overflow-y-auto py-1">${opts.map(li).join('')}<li data-combo-none class="hidden px-3 py-3 font-body text-body-md text-light-on-surface-variant">Aucun résultat.</li></ul></div>
      ${o.multi ? '<div data-combo-chips class="flex flex-wrap gap-2 mt-2"></div>' : ''}
      ${o.other ? `<input type="text" data-combo-other name="${e(o.name)}Other" maxlength="${o.otherMax || 50}" placeholder="${e(o.otherPlaceholder || 'Saisissez votre choix')}" class="${cls.input} mt-2 hidden">` : ''}
      <span data-combo-hidden>${vals.map((v) => `<input type="hidden" name="${e(o.name)}" value="${e(v)}">`).join('')}</span></div>`;
  };
  function comboSync(box) {
    const multi = box.getAttribute('data-multi') === '1';
    const vals = Array.from(box.querySelectorAll('[data-combo-hidden] input')).map((i) => i.value);
    const lab = (v) => { const li = Array.from(box.querySelectorAll('.n7-combo-opt')).find((x) => x.getAttribute('data-v') === v); return li ? li.getAttribute('data-label') : v; };
    box.querySelectorAll('.n7-combo-opt').forEach((li) => { const on = vals.includes(li.getAttribute('data-v')); li.setAttribute('aria-selected', on); li.querySelector('.n7-combo-check').classList.toggle('hidden', !on); li.classList.toggle('bg-light-secondary-container', on); });
    const ph = box.getAttribute('data-ph');
    const l = box.querySelector('[data-combo-label]');
    if (multi) {
      l.textContent = vals.length ? `${vals.length} sélectionné(s)` : ph; l.classList.toggle('text-light-on-surface-variant', !vals.length);
      box.querySelector('[data-combo-chips]').innerHTML = vals.map((v) => `<span class="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 bg-light-secondary-container text-light-on-secondary-container border-2 border-light-outline rounded font-label text-label-md">${e(lab(v))}<button type="button" data-combo-rm="${e(v)}" aria-label="Retirer ${e(lab(v))}" class="n7-ic !w-6 !h-6 rounded hover:bg-light-error-container"><span class="material-symbols-outlined text-[16px]" aria-hidden="true">close</span></button></span>`).join('');
    } else { l.textContent = vals.length ? lab(vals[0]) : ph; l.classList.toggle('text-light-on-surface-variant', !vals.length); }
    const oth = box.querySelector('[data-combo-other]');
    if (oth) { const on = vals.includes('__other__'); oth.classList.toggle('hidden', !on); if (on) oth.setAttribute('required', ''); else oth.removeAttribute('required'); }
  }
  function comboSet(box, vals, silent) {
    box.querySelector('[data-combo-hidden]').innerHTML = vals.map((v) => `<input type="hidden" name="${e(box.getAttribute('data-name'))}" value="${e(v)}">`).join('');
    comboSync(box);
    if (!silent) box.dispatchEvent(new Event('change', { bubbles: true }));
  }
  kit.comboSet = comboSet;
  kit.comboVal = (box) => Array.from(box.querySelectorAll('[data-combo-hidden] input')).map((i) => i.value);
  const comboClose = (except) => document.querySelectorAll('.n7-combo').forEach((b) => { if (b === except) return; const p = b.querySelector('[data-combo-panel]'); if (p) { p.classList.add('hidden'); b.querySelector('[data-combo-trigger]').setAttribute('aria-expanded', 'false'); } });
  function comboFilter(box) {
    const q = box.querySelector('[data-combo-q]').value.trim().toLowerCase(); let n = 0;
    box.querySelectorAll('.n7-combo-opt').forEach((li) => { const ok = !q || li.getAttribute('data-s').includes(q) || li.getAttribute('data-v') === '__other__'; li.classList.toggle('hidden', !ok); if (ok) n += 1; });
    box.querySelector('[data-combo-none]').classList.toggle('hidden', n > 0);
  }
  if (!window.__n7combo) {
    window.__n7combo = true;
    const sweep = () => document.querySelectorAll('.n7-combo:not([data-cb])').forEach((b) => { b.setAttribute('data-cb', '1'); comboSync(b); });
    new MutationObserver(sweep).observe(document.documentElement, { childList: true, subtree: true }); sweep();
    document.addEventListener('click', (ev) => {
      const box = ev.target.closest('.n7-combo');
      if (!box) { comboClose(null); return; }
      const rm = ev.target.closest('[data-combo-rm]');
      if (rm) { comboSet(box, Array.from(box.querySelectorAll('[data-combo-hidden] input')).map((i) => i.value).filter((v) => v !== rm.getAttribute('data-combo-rm'))); return; }
      if (ev.target.closest('[data-combo-trigger]')) {
        const p = box.querySelector('[data-combo-panel]'); const open = p.classList.contains('hidden');
        comboClose(box); p.classList.toggle('hidden', !open); box.querySelector('[data-combo-trigger]').setAttribute('aria-expanded', String(open));
        if (open) { const q = box.querySelector('[data-combo-q]'); q.value = ''; comboFilter(box); q.focus(); }
        return;
      }
      const li = ev.target.closest('.n7-combo-opt');
      if (li && !li.hasAttribute('data-disabled')) {
        const v = li.getAttribute('data-v'); const cur = Array.from(box.querySelectorAll('[data-combo-hidden] input')).map((i) => i.value);
        if (box.getAttribute('data-multi') === '1') comboSet(box, cur.includes(v) ? cur.filter((x) => x !== v) : cur.concat(v));
        else { comboSet(box, [v]); comboClose(null); box.querySelector('[data-combo-trigger]').focus(); if (v === '__other__') { const o = box.querySelector('[data-combo-other]'); if (o) o.focus(); } }
      }
    });
    document.addEventListener('input', (ev) => { if (ev.target.matches && ev.target.matches('[data-combo-q]')) comboFilter(ev.target.closest('.n7-combo')); });
    document.addEventListener('keydown', (ev) => {
      const box = ev.target.closest && ev.target.closest('.n7-combo'); if (!box) return;
      if (ev.key === 'Escape') { ev.stopPropagation(); comboClose(null); box.querySelector('[data-combo-trigger]').focus(); }
      if (ev.key === 'Enter' && ev.target.matches('[data-combo-q]')) { ev.preventDefault(); const f = Array.from(box.querySelectorAll('.n7-combo-opt')).find((x) => !x.classList.contains('hidden') && !x.hasAttribute('data-disabled')); if (f) f.click(); }
    }, true);
  }

  /* ---------- sélecteur de ressources (catalogue matériel / logistique + quantité) ---------- */
  kit.resPicker = function resPicker(host, initial) {
    let list = (initial || []).map((x) => ({ id: String(x.id), name: x.name, kind: x.kind, qty: x.qty }));
    const KINDS = [['MATERIEL', 'Matériel', 'devices'], ['LOGISTIQUE', 'Logistique', 'local_shipping']];
    const RK = 'n7.recentRes';
    const recent = () => { try { return JSON.parse(localStorage.getItem(RK) || '[]'); } catch (_) { return []; } };
    const remember = (id) => { try { localStorage.setItem(RK, JSON.stringify([id].concat(recent().filter((x) => x !== id)).slice(0, 6))); } catch (_) { /* stockage indisponible */ } };
    const draw = () => {
      host.innerHTML = KINDS.map(([kind, label, ic]) => {
        const taken = new Set(list.map((x) => x.id));
        const cat = N.catalog.list({ kind }).filter((x) => !taken.has(x.id));
        const mine = list.filter((x) => x.kind === kind);
        return `<div class="flex flex-col gap-2 p-3 border-2 border-light-outline rounded bg-light-surface-container-lowest"><h4 class="font-label text-label-md uppercase flex items-center gap-2"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">${ic}</span>${label}</h4>
          ${(() => { const r = recent().map((id) => cat.find((x) => x.id === id && x.kind === kind)).filter(Boolean); return r.length ? `<div class="flex flex-wrap items-center gap-1.5"><span class="font-label text-label-sm text-light-on-surface-variant">Récents :</span>${r.map((x) => `<button type="button" data-rquick="${e(x.id)}" class="px-2.5 py-1 border-2 border-light-outline rounded-full font-label text-label-sm whitespace-nowrap hover:bg-light-secondary-container">+ ${e(x.name)}</button>`).join('')}</div>` : ''; })()}<div class="flex items-start gap-2"><div class="flex-1 min-w-0" data-rc="${kind}">${kit.combo({ name: 'pick' + kind, placeholder: cat.length ? 'Choisir dans la liste…' : 'Catalogue épuisé', searchPlaceholder: 'Rechercher…', options: cat.map((x) => ({ value: x.id, label: x.name })) })}</div><input type="number" data-rq="${kind}" min="1" max="9999" value="1" aria-label="Quantité" class="${cls.input} !w-20 shrink-0 text-center"><button type="button" data-radd="${kind}" class="${cls.p} !px-3 shrink-0" aria-label="Ajouter à la demande" data-tip="Ajouter"><span class="material-symbols-outlined text-[20px]" aria-hidden="true">add</span></button></div>
          ${mine.length ? `<ul class="flex flex-col gap-1.5">${mine.map((x) => `<li class="flex items-center justify-between gap-2 px-3 py-1.5 border-2 border-light-outline rounded bg-light-surface-container-low"><span class="font-body text-body-md min-w-0 truncate">${e(x.name)}</span><span class="flex items-center gap-2 shrink-0"><span class="font-mono text-label-md">× ${x.qty}</span>${kit.btn('Retirer ' + x.name, `data-rrm="${e(x.id)}"`, 'icd', 'close')}</span></li>`).join('')}</ul>` : '<p class="font-body text-label-sm text-light-on-surface-variant">Aucun élément ajouté.</p>'}</div>`;
      }).join('');
    };
    host.addEventListener('click', (ev) => {
      const quick = ev.target.closest('[data-rquick]');
      if (quick) { const it = N.catalog.get(quick.getAttribute('data-rquick')); if (it && !list.some((x) => x.id === it.id)) { list.push({ id: it.id, name: it.name, kind: it.kind, qty: 1 }); remember(it.id); draw(); } return; }
      const add = ev.target.closest('[data-radd]'), rm = ev.target.closest('[data-rrm]');
      if (rm) { list = list.filter((x) => x.id !== rm.getAttribute('data-rrm')); draw(); return; }
      if (!add) return;
      const kind = add.getAttribute('data-radd'), box = host.querySelector(`[data-rc="${kind}"] .n7-combo`), id = box && kit.comboVal(box)[0];
      if (!id) { N.toast('Choisissez d\'abord un élément dans la liste.', 'error'); return; }
      const it = N.catalog.get(id); if (!it) return;
      list.push({ id: it.id, name: it.name, kind: it.kind, qty: Math.max(1, Math.min(9999, Number(host.querySelector(`[data-rq="${kind}"]`).value) || 1)) }); remember(it.id); draw();
    });
    draw();
    return { get: () => list.map((x) => Object.assign({}, x)), logistics: () => list.filter((x) => x.kind === 'LOGISTIQUE') };
  };

  /* ---------- avatars (photo chargée à la demande, initiales sinon) ---------- */
  const initialsOf = (n) => String(n || '?').replace(/^(Pr\.|Dr\.|Mme|M\.)\s+/, '').split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  kit.avatar = (photo, name, size) => `<span data-photo="${e(photo || '')}" class="n7-avatar" style="width:${size || 40}px;height:${size || 40}px" aria-hidden="true"><span class="font-label text-label-md">${e(initialsOf(name))}</span></span>`;
  const sweepAvatars = () => document.querySelectorAll('[data-photo]:not([data-ph])').forEach((el) => {
    el.setAttribute('data-ph', '1'); const id = el.getAttribute('data-photo'); if (!id) return;
    Promise.resolve(N.files.url(id)).then((url) => { if (url) el.innerHTML = `<img alt="" src="${e(url)}" class="w-full h-full object-cover">`; }).catch(() => {});
  });
  if (!window.__n7av) { window.__n7av = true; new MutationObserver(sweepAvatars).observe(document.documentElement, { childList: true, subtree: true }); sweepAvatars(); }
  N.kit = kit;
})();
