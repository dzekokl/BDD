/* ==========================================================================
   N7SL-SPA - Single-File Portal Hash Router (Static Shell + Dynamic <main>)
   ========================================================================== */
(function () {
  'use strict';

  const ACTIVE_DESKTOP = 'flex items-center justify-between gap-3 px-3.5 py-2.5 bg-light-secondary-container text-light-on-secondary-container border-2 border-light-outline rounded shadow-brutal-sm';
  const INACTIVE_DESKTOP = 'flex items-center justify-between gap-3 px-3.5 py-2.5 text-light-on-surface border-2 border-transparent rounded hover:bg-light-surface-container-low hover:border-light-outline transition-colors duration-state-change';

  const ACTIVE_MOBILE = 'flex flex-col items-center justify-center py-1 rounded bg-light-secondary-container text-light-on-secondary-container border-2 border-light-outline';
  const INACTIVE_MOBILE = 'flex flex-col items-center justify-center py-1 rounded text-light-on-surface';

  let lastNav = null;
  function updateNavHighlight(navId) {
    lastNav = navId;
    document.querySelectorAll('[data-spa-nav]').forEach((link) => {
      const isMatch = link.getAttribute('data-spa-nav') === navId;
      if (link.hasAttribute('data-n7m')) { if (isMatch) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); return; }
      const isMobile = link.hasAttribute('data-spa-mobile');
      link.className = isMobile
        ? (isMatch ? ACTIVE_MOBILE : INACTIVE_MOBILE)
        : (isMatch ? ACTIVE_DESKTOP : INACTIVE_DESKTOP);
      if (isMatch) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function parseHash() {
    const raw = window.location.hash.replace(/^#/, '').trim();
    const i = raw.indexOf('?');
    const view = (i < 0 ? raw : raw.slice(0, i)) || document.body.dataset.defaultView || '';
    const params = {};
    if (i >= 0) new URLSearchParams(raw.slice(i + 1)).forEach((v, k) => { params[k] = v; });
    return { view, params };
  }

  function renderView(viewId, params, keepScroll) {
    const mainEl = document.getElementById('spa-main');
    if (!mainEl) return;

    const tpl =
      document.querySelector(`template[data-view="${viewId}"]`) ||
      document.querySelector('template[data-view]');
    if (!tpl) return;
    // Adresse inconnue (lien périmé, faute de frappe, page d'un autre rôle) : message clair au lieu d'ouvrir une autre page en silence.
    if (viewId && !document.querySelector(`template[data-view="${CSS.escape(viewId)}"]`)) {
      const home = document.body.dataset.defaultView || '';
      document.title = 'Page introuvable - N7SL ENSET';
      mainEl.innerHTML = `<div class="max-w-xl mx-auto mt-10 p-8 border-2 border-light-outline rounded-md bg-light-surface-container-lowest shadow-brutal flex flex-col gap-3" role="alert"><span class="font-label text-label-sm uppercase">Erreur 404</span><h1 class="font-display text-headline-lg">Page introuvable</h1><p class="font-body text-body-md text-light-on-surface-variant">Cette page n’existe pas ou n’est pas accessible avec votre rôle. Le lien est peut-être périmé.</p><div><a href="#${home}" class="inline-flex items-center gap-2 px-4 py-2 border-2 border-light-outline rounded font-label text-label-md bg-light-primary text-light-on-primary">Retour à mon espace</a></div></div>`;
      updateNavHighlight(home);
      return;
    }

    const resolvedId = tpl.getAttribute('data-view');
    const navId = tpl.getAttribute('data-nav') || resolvedId;
    const title = tpl.getAttribute('data-title');

    if (title) document.title = title;

    mainEl.innerHTML = '';
    mainEl.appendChild(tpl.content.cloneNode(true));
    updateNavHighlight(navId);

    if (window.N7SL && window.N7SL.bindDynamic) {
      window.N7SL.bindDynamic(mainEl);
    }
    if (window.N7SL && window.N7SL.views) window.N7SL.views.run(resolvedId, mainEl, params || {});
    if (!keepScroll) window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function rerender(keepScroll) { const h = parseHash(); renderView(h.view, h.params, keepScroll); }
  window.N7SL_router = { rerender, parseHash, highlight() { if (lastNav != null) updateNavHighlight(lastNav); } };

  document.addEventListener('DOMContentLoaded', () => {
    rerender(false);
    window.addEventListener('hashchange', () => rerender(false));
  });
})();
