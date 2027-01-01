/* ==========================================================================
   N7SL core-ui — session guard, shell hydration, logout, badges, view registry.
   Needs js/store.js. Loaded on every portal page BEFORE spa-router.js.
   ========================================================================== */
(function () {
  'use strict';
  const N = window.N7SL = window.N7SL || {};
  const PORTAL_ROLES = { club: ['club'], parrain: ['parrain'], ade: ['ade'], direction: ['vd', 'sg'], 'vie-etudiante': ['ve'] };

  /* ---------- view registry ---------- */
  const registry = {};
  const views = {
    /** register(viewId, fn(mainEl, ctx)); ctx = {user, params, view, refresh(), go(view, params)} */
    register(viewId, fn) { registry[viewId] = fn; },
    has(viewId) { return !!registry[viewId]; },
    current: null,
    run(viewId, mainEl, params) {
      views.current = { viewId, mainEl, params: params || {} };
      const fn = registry[viewId];
      if (!fn) return;
      const ctx = {
        user: N.auth.current(), params: params || {}, view: viewId,
        refresh() { views.refresh(); },
        go(v, p) { views.go(v, p); },
      };
      try { fn(mainEl, ctx); } catch (e) { console.error('[view ' + viewId + ']', e); mainEl.insertAdjacentHTML('afterbegin', '<p role="alert" class="p-4 border-2 border-light-outline bg-light-error-container text-light-on-error-container rounded">Erreur d’affichage de cette vue.</p>'); }
      if (N.bindDynamic) N.bindDynamic(mainEl);
    },
    refresh() { if (window.N7SL_router) window.N7SL_router.rerender(true); },
    go(view, params) {
      const q = params && Object.keys(params).length ? '?' + new URLSearchParams(params).toString() : '';
      const h = '#' + view + q;
      if (location.hash === h) views.refresh(); else location.hash = h;
    },
  };
  N.views = views;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  N.esc = N.esc || esc;

  /* ---------- guard ---------- */
  const portal = document.body && document.body.dataset.portal;
  let user = null;
  if (portal && N.auth) {
    user = N.auth.guard(PORTAL_ROLES[portal]) ? N.auth.current() : null;
    if (!user) { // guard redirects/returns null
      document.documentElement.style.visibility = 'hidden';
      return;
    }
  }

  window.addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  /* ---------- shell ---------- */
  function hydrateShell() {
    if (!user) return;
    user = N.auth.current() || user;
    document.querySelectorAll('[data-me="initials"]').forEach((e) => { e.textContent = user.initials; });
    document.querySelectorAll('[data-me="name"]').forEach((e) => { e.textContent = user.name; });
    document.querySelectorAll('[data-me="title"]').forEach((e) => { e.textContent = user.title; });
    document.querySelectorAll('[data-logout]').forEach((a) => {
      if (a.__lo) return; a.__lo = true;
      a.addEventListener('click', async (ev) => {
        ev.preventDefault();
        try {
          await N.auth.logout();
          location.replace('./auth.html');
        } catch { alert('Déconnexion impossible. Réessayez.'); }
      });
    });
    roleNav();
    updateBadges();
  }

  /* Le Secrétariat général n'a pas de file « Validation » (c'est celle de la Vice-Direction) : son entrée est « Logistique & achats »,
     et « Bilans & Rapports » devient son rapport logistique. */
  function roleNav() {
    if (portal !== 'direction' || !user || !(user.wf === 'SG' || (!N.store.serverMode && user.role === 'sg'))) return;
    document.querySelectorAll('a[data-spa-nav="validation-finale"]').forEach((a) => { a.style.display = 'none'; });
    document.querySelectorAll('a[data-spa-nav="bilans-rapports"]').forEach((a) => {
      a.setAttribute('href', '#rapport-logistique'); a.setAttribute('data-spa-nav', 'rapport-logistique');
      a.querySelectorAll('span').forEach((sp) => { if (/Bilans/.test(sp.textContent)) sp.textContent = 'Rapport logistique'; if (sp.classList.contains('material-symbols-outlined')) sp.textContent = 'local_shipping'; });
    });
  }

  function badgeFor(navId) {
    const c = N.clubs, w = N.workflow;
    if (portal === 'parrain' && navId === 'demandes-a-viser') return w.inboxCount(user);
    if (portal === 'parrain' && navId === 'mes-clubs') return c.forParrain(user.id).length;
    if (portal === 'ade' && navId === 'demandes-a-viser') return w.inboxCount(user);
    if (portal === 'direction' && navId === 'validation-finale') return w.inbox(user).filter((r) => r.status === 'pending_direction').length;
    if (portal === 'direction' && navId === 'logistique-achats') return N.requests.list({ status: 'pending_logistics' }).length;
    if (portal === 'vie-etudiante' && navId === 'boite-activites') return w.inboxCount(user);
    if (portal === 'club' && navId === 'mon-club') return N.requests.list({ clubId: user.clubId }).filter((r) => (r.invitedIds || []).includes(user.clubId)).length;
    if (portal === 'club' && navId === 'bureau-club') { const k = c.get(user.clubId); return k ? (k.bureau || []).length : 0; }
    return null;
  }
  function updateBadges() {
    if (!user) return;
    document.querySelectorAll('a[data-spa-nav]').forEach((a) => {
      const n = badgeFor(a.getAttribute('data-spa-nav'));
      if (n == null) return;
      const chip = a.querySelector('[role="status"] span');
      if (chip) { chip.textContent = String(n); chip.parentElement.classList.toggle('hidden', n === 0 && !a.hasAttribute('data-spa-mobile')); }
      if (a.hasAttribute('data-spa-mobile')) {
        const lab = a.querySelector('span:last-child');
        if (lab && /\(\d+\)/.test(lab.textContent)) lab.textContent = lab.textContent.replace(/\(\d+\)/, '(' + n + ')');
      }
    });
  }
  const TONE = {
    warning: 'bg-light-tertiary-container text-light-on-tertiary-container',
    success: 'bg-light-secondary-container text-light-on-secondary-container',
    error: 'bg-light-error-container text-light-on-error-container',
    neutral: 'bg-light-surface-container text-light-on-surface',
  };
  const ui = {
    updateBadges, hydrateShell, esc,
    /** <span> badge for a request status */
    statusBadge(status, short) { const m = N.requests.statusMeta(status); return `<span class="inline-flex items-center px-2.5 py-1 border-2 border-light-outline rounded-sm font-label text-label-sm ${TONE[m.tone] || TONE.neutral}">${esc(short && m.short ? m.short : m.label)}</span>`; },
    emptyState(text, icon, action) { return `<div class="flex flex-col items-center gap-2 p-8 border-2 border-dashed border-light-outline rounded-md text-light-on-surface-variant"><span class="material-symbols-outlined text-[32px]" aria-hidden="true">${icon || 'inbox'}</span><p class="font-body text-body-md text-center">${esc(text)}</p>${action ? `<a href="${esc(action.href)}" class="inline-flex items-center gap-2 px-4 py-2 border-2 border-light-outline rounded font-label text-label-md whitespace-nowrap bg-light-primary text-light-on-primary hover:opacity-90"><span class="material-symbols-outlined text-[18px]" aria-hidden="true">${esc(action.icon || 'add')}</span>${esc(action.label)}</a>` : ''}</div>`; },
    /** confirm/decision dialog helper: N.ui.ask({title,text,field:{label,required,minlength},submit,danger},cb(value)->result{ok,error}) */
    ask(cfg, cb) {
      N.openDialog({
        title: cfg.title, text: cfg.text, icon: cfg.icon, danger: cfg.danger, submitLabel: cfg.submit || 'Confirmer',
        fields: cfg.fields || (cfg.field ? [Object.assign({ name: 'note', type: 'textarea', rows: 3 }, cfg.field)] : []),
        async onSubmit(v) { const r = await cb(v); if (r && r.ok === false) return { error: r.error || 'Action impossible.' }; if (cfg.success) N.toast(cfg.success, 'success'); },
      });
    },
    /** Shows result of a store call: toast on error; returns r.ok */
    report(r, okMsg) { if (!r || !r.ok) { N.toast((r && r.error) || 'Action impossible.', 'error'); return false; } if (okMsg) N.toast(okMsg, 'success'); return true; },
  };
  N.ui = ui;

  /* ---------- forced password change ---------- */
  function forcePasswordChange() {
    if (!user || !user.mustChange || !N.openDialog) return;
    N.openDialog({
      title: 'Changez votre mot de passe', forced: true,
      description: 'Votre mot de passe est temporaire. Choisissez-en un nouveau pour continuer.',
      fields: [
        { name: 'cur', label: 'Mot de passe actuel', type: 'password', required: true },
        { name: 'next', label: 'Nouveau mot de passe', type: 'password', required: true, strong: true, help: '8 caractères minimum, avec majuscule, minuscule et chiffre.' },
        { name: 'again', label: 'Confirmation', type: 'password', required: true },
      ],
      submitLabel: 'Enregistrer',
      async onSubmit(v) {
        if (v.next !== v.again) return { error: 'Les deux mots de passe diffèrent.' };
        const r = await N.auth.changePassword(user.id, v.cur, v.next);
        if (!r.ok) return { error: r.error };
        N.toast('Mot de passe mis à jour.', 'success');
        user = N.auth.current();
      },
    });
  }

  /* ---------- live refresh (other tabs / own mutations) ---------- */
  let t = null;
  if (N.store && N.store.subscribe) {
    N.store.subscribe((why) => {
      clearTimeout(t);
      t = setTimeout(() => {
        updateBadges();
        const dialogOpen = document.querySelector('[data-n7sl-dialog]');
        if (why === 'remote' && !dialogOpen && views.current) views.refresh();
      }, 50);
    });
  }

  document.addEventListener('DOMContentLoaded', () => { hydrateShell(); forcePasswordChange(); });
})();
