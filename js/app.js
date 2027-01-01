/* ==========================================================================
   N7SL-SPA - Dynamic UI Runtime (Re-binds cleanly on every SPA view swap)
   ========================================================================== */
(function () {
  'use strict';

  const N7SL = (window.N7SL = window.N7SL || {});

  function ensureToastContainer() {
    let container = document.getElementById('n7sl-toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'n7sl-toast-container';
      container.className = 'n7sl-toast-container';
      container.setAttribute('aria-live', 'polite');
      document.body.appendChild(container);
    }
    return container;
  }

  N7SL.toast = function toast(message, variant = 'info', duration = 3200) {
    const container = ensureToastContainer();
    const el = document.createElement('div');
    const variantClass =
      variant === 'success' ? 'n7sl-toast--success'
        : variant === 'warning' ? 'n7sl-toast--warning'
        : variant === 'error' ? 'n7sl-toast--error' : '';
    const icon =
      variant === 'success' ? 'check_circle'
        : variant === 'warning' ? 'warning'
        : variant === 'error' ? 'error' : 'info';

    el.className = `n7sl-toast ${variantClass}`.trim();
    el.innerHTML = `
      <div class="flex items-start gap-2.5 min-w-0">
        <span class="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">${icon}</span>
        <span class="font-label text-label-md">${String(message).replace(/</g, '&lt;')}</span>
      </div>
      <button type="button" class="shrink-0 opacity-75 hover:opacity-100" aria-label="Fermer">
        <span class="material-symbols-outlined text-[18px]" aria-hidden="true">close</span>
      </button>
    `;
    const remove = () => { if (el.parentNode) el.parentNode.removeChild(el); };
    el.querySelector('button').addEventListener('click', remove);
    container.appendChild(el);
    if (duration > 0) setTimeout(remove, duration);
  };

  N7SL.exportTableCsv = function exportTableCsv(tableSelector, filename = 'export-n7sl.csv') {
    const table = document.querySelector(tableSelector);
    if (!table) return;
    const rows = Array.from(table.querySelectorAll('tr')).filter((tr) => tr.style.display !== 'none');
    const csv = rows
      .map((tr) =>
        Array.from(tr.querySelectorAll('th, td'))
          .map((cell) => `"${cell.textContent.replace(/\s+/g, ' ').trim().replace(/"/g, '""')}"`)
          .join(';')
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    N7SL.toast(`Export CSV généré : ${filename}`, 'success');
  };


  /* ------------------------------------------------------------------
     Form validation (inline errors, French messages)
     Rules read from attributes: required, type=email|number|date|tel,
     minlength, maxlength, pattern, min, max, data-institutional,
     data-min-today, data-after="#id", data-match="#id", data-differs="#id",
     data-equals="TEXT", data-strong, data-error="custom message".
     ------------------------------------------------------------------ */
  let fieldSeq = 0;
  const todayISO = () => {
    const d = new Date();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${m}-${day}`;
  };

  function errorHost(el) {
    const label = el.type === 'checkbox' || el.type === 'radio' ? el.closest('label') : null;
    if (label) return label;
    const par = el.parentElement;
    return par && par.classList.contains('relative') ? par : el;
  }

  function setError(el, msg) {
    if (!el.id) el.id = `n7f-${++fieldSeq}`;
    const errId = `${el.id}-error`;
    let box = document.getElementById(errId);
    if (!msg) {
      if (box) box.remove();
      el.removeAttribute('aria-invalid');
      el.removeAttribute('aria-describedby');
      el.style.borderColor = '';
      return;
    }
    if (!box) {
      box = document.createElement('p');
      box.id = errId;
      box.setAttribute('role', 'alert');
      box.className = 'n7sl-field-error mt-1 flex items-center gap-1 font-label text-label-sm';
      box.style.color = 'var(--n7sl-error)';
      const icon = document.createElement('span');
      icon.className = 'material-symbols-outlined text-[16px]';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = 'error';
      const txt = document.createElement('span');
      txt.className = 'n7sl-field-error-text';
      box.appendChild(icon);
      box.appendChild(txt);
      errorHost(el).insertAdjacentElement('afterend', box);
    }
    box.querySelector('.n7sl-field-error-text').textContent = msg;
    el.setAttribute('aria-invalid', 'true');
    el.setAttribute('aria-describedby', errId);
    if (el.type !== 'checkbox' && el.type !== 'radio') el.style.borderColor = 'var(--n7sl-error)';
  }

  N7SL.fieldMessage = function fieldMessage(el) {
    if (el.disabled || ['hidden', 'submit', 'button', 'file', 'reset'].includes(el.type)) return '';
    if (el.closest('.hidden, [hidden]')) return '';
    const custom = el.getAttribute('data-error');
    const fail = (m) => custom || m;
    const isCheck = el.type === 'checkbox';
    const val = isCheck ? '' : String(el.value || '').trim();
    const required = el.hasAttribute('required');
    if (isCheck) return required && !el.checked ? fail('Vous devez cocher cette case.') : '';
    if (!val) return required ? fail('Ce champ est obligatoire.') : '';

    if (el.type === 'email' && !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(val)) return fail('Adresse e-mail invalide.');
    if (el.hasAttribute('data-institutional') && !/@enset(-media)?\.ac\.ma$/i.test(val)) {
      return fail('Utilisez une adresse institutionnelle (@enset-media.ac.ma).');
    }
    if (el.type === 'tel' && !/^\+?[0-9 ().-]{9,18}$/.test(val)) return fail('Numéro de téléphone invalide.');
    const minL = Number(el.getAttribute('minlength'));
    if (minL && val.length < minL) return fail(`Minimum ${minL} caractères (actuellement ${val.length}).`);
    const maxL = Number(el.getAttribute('maxlength'));
    if (maxL && val.length > maxL) return fail(`Maximum ${maxL} caractères.`);
    const pat = el.getAttribute('pattern');
    if (pat) {
      let re = null;
      try { re = new RegExp(`^(?:${pat})$`); } catch (e) { re = null; }
      if (re && !re.test(val)) return fail(el.getAttribute('title') || 'Format invalide.');
    }
    if (el.type === 'number') {
      const n = Number(val);
      if (Number.isNaN(n)) return fail('Saisissez une valeur numérique.');
      if (el.min !== '' && n < Number(el.min)) return fail(`La valeur minimale est ${el.min}.`);
      if (el.max !== '' && n > Number(el.max)) return fail(`La valeur maximale est ${el.max}.`);
    }
    if (el.type === 'date') {
      if (el.hasAttribute('data-min-today') && val < todayISO()) return fail('La date ne peut pas être dans le passé.');
      if (el.getAttribute('max') && val > el.getAttribute('max')) return fail('Date trop éloignée.');
      if (el.getAttribute('min') && val < el.getAttribute('min')) return fail('Date trop ancienne.');
    }
    const afterSel = el.getAttribute('data-after');
    if (afterSel) {
      const other = (el.form || document).querySelector(afterSel);
      if (other && other.value && val <= other.value) return fail('Doit être postérieur au champ précédent.');
    }
    const matchSel = el.getAttribute('data-match');
    if (matchSel) {
      const other = (el.form || document).querySelector(matchSel);
      if (other && val !== other.value) return fail('Les deux valeurs ne correspondent pas.');
    }
    const diffSel = el.getAttribute('data-differs');
    if (diffSel) {
      const other = (el.form || document).querySelector(diffSel);
      if (other && val === other.value) return fail('Le nouveau mot de passe doit être différent de l’actuel.');
    }
    const eq = el.getAttribute('data-equals');
    if (eq && val !== eq) return fail(`Saisissez exactement « ${eq} » pour confirmer.`);
    if (el.hasAttribute('data-strong')) {
      if (val.length < 8 || !/[a-z]/.test(val) || !/[A-Z]/.test(val) || !/[0-9]/.test(val)) {
        return fail('8 caractères minimum, avec une majuscule, une minuscule et un chiffre.');
      }
    }
    return '';
  };

  N7SL.validateField = function validateField(el) {
    const msg = N7SL.fieldMessage(el);
    setError(el, msg);
    return !msg;
  };

  // Validates a whole form: returns true when valid. Focuses the first invalid control.
  N7SL.validateForm = function validateForm(form) {
    let first = null;
    let count = 0;
    const seenRadio = {};
    form.querySelectorAll('input, select, textarea').forEach((el) => {
      if (el.type === 'radio') {
        if (seenRadio[el.name] || !el.required) return;
        seenRadio[el.name] = true;
        const ok = form.querySelector(`input[type="radio"][name="${el.name}"]:checked`);
        setError(el, ok ? '' : 'Veuillez faire un choix.');
        if (!ok) { count += 1; first = first || el; }
        return;
      }
      if (!N7SL.validateField(el)) { count += 1; first = first || el; }
    });
    // Check-groups (at least N boxes) and photo minimums
    form.querySelectorAll('[data-checkgroup]').forEach((g) => {
      const min = Number(g.getAttribute('data-min')) || 1;
      const n = g.querySelectorAll('input[type="checkbox"]:checked').length;
      let box = g.nextElementSibling && g.nextElementSibling.classList.contains('n7sl-group-error') ? g.nextElementSibling : null;
      if (n < min) {
        if (!box) {
          box = document.createElement('p');
          box.className = 'n7sl-group-error mt-1 font-label text-label-sm';
          box.style.color = 'var(--n7sl-error)';
          box.setAttribute('role', 'alert');
          g.insertAdjacentElement('afterend', box);
        }
        box.textContent = `Sélectionnez au moins ${min} élément${min > 1 ? 's' : ''}.`;
        count += 1;
        first = first || g.querySelector('input');
      } else if (box) box.remove();
    });
    form.querySelectorAll('[data-photo-grid][data-photo-min]').forEach((g) => {
      const min = Number(g.getAttribute('data-photo-min')) || 1;
      let box = g.nextElementSibling && g.nextElementSibling.classList.contains('n7sl-group-error') ? g.nextElementSibling : null;
      if (g.querySelectorAll('article').length < min) {
        if (!box) {
          box = document.createElement('p');
          box.className = 'n7sl-group-error mt-1 font-label text-label-sm';
          box.style.color = 'var(--n7sl-error)';
          box.setAttribute('role', 'alert');
          g.insertAdjacentElement('afterend', box);
        }
        box.textContent = `Ajoutez au moins ${min} photo${min > 1 ? 's' : ''}.`;
        count += 1;
        first = first || g;
      } else if (box) box.remove();
    });
    if (first) {
      if (first.scrollIntoView) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (first.focus) first.focus({ preventScroll: true });
      N7SL.toast(`${count} champ${count > 1 ? 's' : ''} à corriger.`, 'error');
    }
    return count === 0;
  };

  /* ------------------------------------------------------------------
     Shared dialog (forms, confirmations, danger confirmations)
     ------------------------------------------------------------------ */
  const ROOMS = [
    'Amphi A (250 places)', 'Amphi B (180 places)', 'Salle Conférences C1 (120 places)',
    'Salle B12 (45 places)', 'Hall Principal', 'Terrain Sportif',
  ];
  const CLUBS = ['Club Génie Industriel', 'Club Robotique & IA', 'Club SecOps', 'Club Entrepreneuriat', 'Club Échecs', 'Club Arts', 'Club Sportif', 'Club Social', 'Club Génie Logiciel'];
  const CTRL = 'w-full px-3 py-2 bg-light-surface-container-lowest border-2 border-light-outline rounded font-body text-body-md text-light-on-surface focus:outline-none focus:ring-2 focus:ring-light-primary';
  const BTN_P = 'inline-flex items-center gap-2 px-4 py-2 bg-light-primary text-light-on-primary border-2 border-light-outline rounded shadow-brutal-sm font-label text-label-md';
  const BTN_D = 'inline-flex items-center gap-2 px-4 py-2 bg-light-error text-light-on-error border-2 border-light-outline rounded shadow-brutal-sm font-label text-label-md';
  const BTN_S = 'px-4 py-2 bg-light-surface-container-lowest border-2 border-light-outline rounded font-label text-label-md';

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function buildField(f, idPrefix) {
    const wrap = el('div', f.half ? '' : 'md:col-span-2');
    if (f.type === 'html') {
      const esc2 = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      wrap.innerHTML = (f.label ? `<span class="block font-label text-label-md text-light-on-surface mb-1">${esc2(f.label)}${f.required ? ' *' : ''}</span>` : '') + (typeof f.html === 'function' ? f.html() : f.html) + (f.help ? `<p class="mt-1 font-body text-label-sm text-light-on-surface-variant">${esc2(f.help)}</p>` : '');
      return wrap;
    }
    const id = `${idPrefix}-${f.name}`;
    let ctrl;
    if (f.type === 'checkbox') {
      const lab = el('label', 'flex items-start gap-3 p-3 bg-light-surface-container-low border-2 border-light-outline rounded cursor-pointer');
      ctrl = el('input', 'mt-0.5 w-4 h-4');
      ctrl.type = 'checkbox';
      ctrl.id = id;
      ctrl.name = f.name;
      if (f.checked) ctrl.checked = true;
      lab.appendChild(ctrl);
      lab.appendChild(el('span', 'font-body text-body-md text-light-on-surface', f.label));
      wrap.appendChild(lab);
    } else {
      const lab = el('label', 'block font-label text-label-md text-light-on-surface mb-1', f.label + (f.required ? ' *' : ''));
      lab.setAttribute('for', id);
      wrap.appendChild(lab);
      if (f.type === 'textarea') { ctrl = el('textarea', CTRL); ctrl.rows = f.rows || 3; }
      else if (f.type === 'select') {
        ctrl = el('select', CTRL);
        const ph = el('option', null, f.placeholder || 'Choisir…');
        ph.value = ''; ph.disabled = true; ph.selected = true;
        ctrl.appendChild(ph);
        (f.options || []).forEach((o) => {
          const opt = el('option', null, typeof o === 'string' ? o : o.label);
          opt.value = typeof o === 'string' ? o : o.value;
          ctrl.appendChild(opt);
        });
      } else { ctrl = el('input', f.type === 'file' ? CTRL + ' n7-file-input' : CTRL); ctrl.type = f.type || 'text'; if (f.accept) ctrl.setAttribute('accept', f.accept); }
      ctrl.id = id;
      ctrl.name = f.name;
      if (f.placeholder && f.type !== 'select') ctrl.placeholder = f.placeholder;
      if (f.value != null && f.type !== 'select') ctrl.value = f.value;
      wrap.appendChild(ctrl);
    }
    if (f.required) ctrl.setAttribute('required', '');
    ['minlength', 'maxlength', 'pattern', 'min', 'max', 'autocomplete'].forEach((k) => { if (f[k] != null) ctrl.setAttribute(k, f[k]); });
    if (f.institutional) ctrl.setAttribute('data-institutional', '');
    if (f.minToday) ctrl.setAttribute('data-min-today', '');
    if (f.strong) ctrl.setAttribute('data-strong', '');
    if (f.equals) ctrl.setAttribute('data-equals', f.equals);
    if (f.after) ctrl.setAttribute('data-after', `#${idPrefix}-${f.after}`);
    if (f.match) ctrl.setAttribute('data-match', `#${idPrefix}-${f.match}`);
    if (f.differs) ctrl.setAttribute('data-differs', `#${idPrefix}-${f.differs}`);
    if (f.error) ctrl.setAttribute('data-error', f.error);
    if (f.help) wrap.appendChild(el('p', 'mt-1 font-body text-label-sm text-light-on-surface-variant', f.help));
    return wrap;
  }

  N7SL.openDialog = function openDialog(cfg) {
    const opener = document.activeElement;
    const uid = `dlg${++fieldSeq}`;
    const overlay = el('div', 'fixed inset-0 z-50 bg-light-on-surface/50 flex items-center justify-center p-4');
    overlay.setAttribute('data-n7sl-dialog', '');
    const panel = el('div', 'n7sl-modal-panel w-full ' + (cfg.wide ? 'max-w-2xl' : 'max-w-lg') + ' max-h-[90vh] overflow-y-auto bg-light-surface-container-lowest border-2 border-light-outline rounded-md shadow-brutal p-5 md:p-6 flex flex-col gap-4');
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', `${uid}-title`);

    const head = el('div', 'flex items-start justify-between gap-4');
    const titleWrap = el('div', 'flex items-start gap-2.5 min-w-0');
    const icon = el('span', 'material-symbols-outlined text-[22px] shrink-0', cfg.icon || 'edit_note');
    icon.setAttribute('aria-hidden', 'true');
    if (cfg.danger) icon.style.color = 'var(--n7sl-error)';
    titleWrap.appendChild(icon);
    const h = el('h2', 'font-display text-headline-sm text-light-on-surface', cfg.title || 'Confirmation');
    h.id = `${uid}-title`;
    titleWrap.appendChild(h);
    const x = el('button', 'p-1 border-2 border-light-outline rounded hover:bg-light-surface-container-low shrink-0');
    x.type = 'button';
    x.setAttribute('aria-label', 'Fermer');
    const xi = el('span', 'material-symbols-outlined text-[20px]', 'close');
    xi.setAttribute('aria-hidden', 'true');
    x.appendChild(xi);
    head.appendChild(titleWrap);
    head.appendChild(x);
    panel.appendChild(head);
    if (cfg.text || cfg.description) panel.appendChild(el('p', 'font-body text-body-md text-light-on-surface-variant', cfg.text || cfg.description));
    const errBox = el('p', 'hidden p-2.5 border-2 border-light-outline bg-light-error-container text-light-on-error-container rounded font-label text-label-md');
    errBox.setAttribute('role', 'alert');
    panel.appendChild(errBox);

    const form = el('form', 'flex flex-col gap-4');
    form.noValidate = true;
    const grid = el('div', 'grid grid-cols-1 md:grid-cols-2 gap-4');
    (cfg.fields || []).forEach((f) => grid.appendChild(buildField(f, uid)));
    if ((cfg.fields || []).length) form.appendChild(grid);
    const actions = el('div', 'flex flex-wrap items-center justify-end gap-3 pt-1');
    const hideCancel = cfg.cancelLabel === false || (cfg.submitLabel === 'Fermer' && !(cfg.fields || []).length);
    const cancel = hideCancel ? null : el('button', BTN_S, cfg.cancelLabel || 'Annuler');
    if (cancel) {
      cancel.type = 'button';
      actions.appendChild(cancel);
    }
    const ok = el('button', cfg.danger ? BTN_D : BTN_P, cfg.submitLabel || 'Confirmer');
    ok.type = 'submit';
    actions.appendChild(ok);
    form.appendChild(actions);
    panel.appendChild(form);
    overlay.appendChild(panel);

    const close = () => {
      document.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (!document.querySelector('[data-n7sl-dialog]')) document.body.style.overflow = '';
      if (opener && opener.focus && document.contains(opener)) opener.focus();
    };
    function onKey(e) {
      if (e.key === 'Escape') { e.stopPropagation(); if (!cfg.forced) close(); return; }
      if (e.key !== 'Tab') return;
      const f = panel.querySelectorAll('button, input, select, textarea, [href]');
      const list = Array.from(f).filter((n) => !n.disabled);
      if (!list.length) return;
      const firstEl = list[0];
      const lastEl = list[list.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
      else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
    }
    document.addEventListener('keydown', onKey, true);
    if (cfg.forced) { x.remove(); if (cancel) cancel.remove(); }
    x.addEventListener('click', close);
    if (cancel) cancel.addEventListener('click', close);
    overlay.addEventListener('mousedown', (e) => { if (e.target === overlay && !cfg.forced) close(); });
    form.addEventListener('input', (e) => { if (e.target.getAttribute && e.target.getAttribute('aria-invalid') === 'true') N7SL.validateField(e.target); });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!N7SL.validateForm(form)) return;
      const values = {};
      new FormData(form).forEach((v, k) => { values[k] = v; });
      let res = null;
      if (cfg.onSubmit) { ok.disabled = true; try { res = await cfg.onSubmit(values); } finally { ok.disabled = false; } }
      if (res && res.error) { errBox.textContent = res.error; errBox.classList.remove('hidden'); return; }
      close();
      if (cfg.success) N7SL.toast(cfg.success, 'success');
      if (cfg.href) window.location.hash = cfg.href;
    });

    document.body.appendChild(overlay);
    document.body.style.overflow = 'hidden';
    const firstCtrl = form.querySelector('input, select, textarea');
    (firstCtrl || ok).focus();
    return { close };
  };

  const presets = {
    reason: (d) => ({
      title: d.title || 'Motif requis', text: d.text, icon: 'edit_note',
      fields: [{ name: 'motif', label: d.label || 'Motif', type: 'textarea', rows: 4, required: d.required !== 'false', minlength: d.required === 'false' ? null : 10, maxlength: 600, placeholder: d.placeholder || 'Expliquez précisément ce qui doit être corrigé ou précisé (10 caractères minimum)…' }],
      submitLabel: d.submit || 'Envoyer', success: d.success || 'Motif envoyé.',
    }),
    confirm: (d) => ({
      title: d.title || 'Confirmer cette action ?', text: d.text, icon: d.icon || 'help', danger: d.danger === 'true',
      fields: d.message === 'true' ? [{ name: 'message', label: 'Message au club (optionnel)', type: 'textarea', rows: 3, maxlength: 400 }] : [],
      submitLabel: d.submit || 'Confirmer', success: d.success || 'Action effectuée.',
    }),
    'reassign-room': (d) => ({
      title: d.title || 'Réaffecter la salle', text: d.text || (d.current ? `Salle actuelle : ${d.current}.` : ''), icon: 'meeting_room',
      fields: [
        { name: 'salle', label: 'Nouvelle salle', type: 'select', required: true, half: true, options: ROOMS.filter((r) => !d.current || r.indexOf(d.current) !== 0) },
        { name: 'motif', label: 'Motif (transmis au club)', type: 'textarea', rows: 3, required: true, minlength: 10, maxlength: 400, placeholder: 'Ex : conflit avec un rattrapage de Master…' },
      ],
      submitLabel: d.submit || 'Réaffecter', success: d.success || 'Salle réaffectée. Le club est notifié.',
    }),
    'block-slot': (d) => ({
      title: d.title || 'Bloquer un créneau', text: 'Le créneau sera indisponible pour toute réservation.', icon: 'event_busy',
      fields: [
        { name: 'salle', label: 'Salle', type: 'select', required: true, options: ROOMS },
        { name: 'date', label: 'Date', type: 'date', required: true, minToday: true, half: true },
        { name: 'debut', label: 'Début', type: 'time', required: true, half: true },
        { name: 'fin', label: 'Fin', type: 'time', required: true, half: true, after: 'debut', error: 'La fin doit être après le début.' },
        { name: 'motif', label: 'Motif', type: 'text', required: true, minlength: 5, maxlength: 120, placeholder: 'Ex : examens, maintenance…' },
      ],
      submitLabel: 'Bloquer le créneau', success: d.success || 'Créneau bloqué.',
    }),
    'add-member': (d) => ({
      title: d.title || 'Ajouter un membre', text: d.text, icon: 'person_add',
      fields: [
        { name: 'prenom', label: 'Prénom', type: 'text', required: true, half: true, maxlength: 60, placeholder: 'Ex : Lina' },
        { name: 'nom', label: 'Nom', type: 'text', required: true, half: true, maxlength: 60, placeholder: 'Ex : Bennis' },
        { name: 'email', label: 'Email institutionnel', type: 'email', required: true, institutional: true, placeholder: 'prenom.nom@enset-media.ac.ma' },
        { name: 'poste', label: d.posteLabel || 'Poste', type: 'select', required: true, options: (d.postes || 'Membre').split('|') },
      ],
      submitLabel: d.submit || 'Ajouter', success: d.success || 'Membre ajouté.',
    }),
    'new-activity': (d) => ({
      title: d.title || 'Nouvelle activité', icon: 'add_circle',
      fields: [
        { name: 'titre', label: 'Titre de l’activité', type: 'text', required: true, minlength: 5, maxlength: 120, placeholder: 'Ex : Conférence Supply Chain 4.0' },
        { name: 'club', label: 'Club organisateur', type: 'select', required: true, options: CLUBS },
        { name: 'salle', label: 'Salle souhaitée', type: 'select', required: true, options: ROOMS },
        { name: 'date', label: 'Date', type: 'date', required: true, minToday: true, half: true },
        { name: 'effectif', label: 'Participants prévus', type: 'number', required: true, min: 1, max: 2000, half: true, placeholder: 'Ex : 150' },
        { name: 'debut', label: 'Début', type: 'time', required: true, half: true },
        { name: 'fin', label: 'Fin', type: 'time', required: true, half: true, after: 'debut', error: 'La fin doit être après le début.' },
      ],
      submitLabel: 'Créer l’activité', success: d.success || 'Activité créée et ajoutée à la boîte.',
    }),
    'delete-account': (d) => ({
      title: d.title || 'Supprimer ce compte ?', icon: 'delete_forever', danger: true,
      text: d.text || 'Cette action est définitive : le compte et ses accès seront supprimés.',
      fields: [{ name: 'confirmation', label: 'Saisissez SUPPRIMER pour confirmer', type: 'text', required: true, equals: 'SUPPRIMER', placeholder: 'SUPPRIMER' }],
      submitLabel: 'Supprimer définitivement', success: d.success || 'Compte supprimé.', href: d.href,
    }),
    'change-password': () => ({
      title: 'Changer le mot de passe', icon: 'lock_reset',
      fields: [
        { name: 'actuel', label: 'Mot de passe actuel', type: 'password', required: true, autocomplete: 'current-password' },
        { name: 'nouveau', label: 'Nouveau mot de passe', type: 'password', required: true, strong: true, differs: 'actuel', autocomplete: 'new-password', help: '8 caractères minimum, avec majuscule, minuscule et chiffre.' },
        { name: 'confirmation', label: 'Confirmer le nouveau mot de passe', type: 'password', required: true, match: 'nouveau', error: 'La confirmation ne correspond pas.', autocomplete: 'new-password' },
      ],
      submitLabel: 'Mettre à jour', success: 'Mot de passe mis à jour.',
    }),
  };

  // data-dialog-* attributes -> plain object (dialogTitle -> title)
  function dialogParams(btn) {
    const d = {};
    Object.keys(btn.dataset).forEach((k) => {
      if (k.indexOf('dialog') === 0 && k.length > 6) d[k.charAt(6).toLowerCase() + k.slice(7)] = btn.dataset[k];
    });
    return d;
  }

  // Opens a native file chooser, validates type/size, then calls onPick(files).
  N7SL.pickFiles = function pickFiles(opts, onPick) {
    const accept = (opts && opts.accept) || '';
    const multiple = !!(opts && opts.multiple);
    const maxMb = (opts && opts.maxMb) || 10;
    const input = document.createElement('input');
    input.type = 'file';
    if (accept) input.accept = accept;
    input.multiple = multiple;
    input.addEventListener('change', () => {
      const rules = accept.split(',').map((r) => r.trim().toLowerCase()).filter(Boolean);
      const typeOk = (f) => !rules.length || rules.some((r) =>
        r.startsWith('.') ? f.name.toLowerCase().endsWith(r)
          : r.endsWith('/*') ? f.type.startsWith(r.slice(0, -1)) : f.type === r);
      const good = [];
      Array.from(input.files || []).forEach((f) => {
        if (!typeOk(f)) N7SL.toast(`Format non accepté : ${f.name}`, 'error');
        else if (f.size > maxMb * 1048576) N7SL.toast(`${f.name} dépasse ${maxMb} Mo`, 'error');
        else good.push(f);
      });
      if (good.length) onPick(good);
    });
    input.click();
  };

  N7SL.bindDynamic = function bindDynamic(root = document) {
    const refreshPagers = () => root.querySelectorAll('[data-paginate]')
      .forEach((bar) => bar.dispatchEvent(new Event('n7sl:refresh')));

    // Custom validation for every form (registered first so it can block later submit handlers)
    root.querySelectorAll('form').forEach((form) => {
      form.noValidate = true;
      form.addEventListener('submit', (e) => {
        if (!N7SL.validateForm(form)) { e.preventDefault(); e.stopImmediatePropagation(); }
      });
      const recheck = (e) => {
        const t = e.target;
        if (t && t.getAttribute && t.getAttribute('aria-invalid') === 'true') N7SL.validateField(t);
      };
      form.addEventListener('input', recheck);
      form.addEventListener('change', recheck);
      form.addEventListener('focusout', (e) => {
        const t = e.target;
        if (t && t.matches && t.matches('input, textarea') && String(t.value || '').trim()) N7SL.validateField(t);
      });
    });

    // Password toggles
    root.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.getAttribute('data-toggle-password'));
        if (!input) return;
        const isPwd = input.type === 'password';
        input.type = isPwd ? 'text' : 'password';
        const iconEl = btn.querySelector('.material-symbols-outlined');
        if (iconEl) iconEl.textContent = isPwd ? 'visibility_off' : 'visibility';
      });
    });

    // Tab filters
    root.querySelectorAll('[data-filter-tabs]').forEach((tablist) => {
      const targetSelector = tablist.getAttribute('data-filter-tabs');
      const items = root.querySelectorAll(targetSelector);
      const buttons = tablist.querySelectorAll('[role="tab"], [data-filter-value]');
      buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
          const val = btn.getAttribute('data-filter-value') || 'all';
          buttons.forEach((b) => {
            const active = b === btn;
            b.setAttribute('aria-selected', active ? 'true' : 'false');
            b.classList.toggle('bg-light-primary', active);
            b.classList.toggle('text-light-on-primary', active);
            b.classList.toggle('shadow-brutal-sm', active);
            b.classList.toggle('bg-light-surface-container-lowest', !active);
            b.classList.toggle('text-light-on-surface', !active);
          });
          items.forEach((item) => {
            const itemCat = item.getAttribute('data-category') || 'all';
            item.style.display = val === 'all' || itemCat.split(/\s+/).includes(val) ? '' : 'none';
          });
          refreshPagers();
        });
      });
    });

    // Print & Toasts & Demo Forms
    root.querySelectorAll('[data-action="print"]').forEach((btn) => {
      btn.addEventListener('click', () => window.print());
    });
    root.querySelectorAll('[data-toast]').forEach((el) => {
      // Submit buttons inside demo forms toast via the form's submit handler (avoids a double toast).
      if (el.type === 'submit' && el.closest('form[data-demo-submit]')) return;
      el.addEventListener('click', () => {
        if (el.hasAttribute('data-validate-form')) {
          const f = el.closest('form');
          if (f && !N7SL.validateForm(f)) return;
        }
        const msg = el.getAttribute('data-toast');
        if (msg) N7SL.toast(msg, el.getAttribute('data-toast-variant') || 'success');
      });
    });
    root.querySelectorAll('form[data-demo-submit]').forEach((form) => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const sub = e.submitter;
        const msg = (sub && sub.getAttribute('data-toast')) || form.getAttribute('data-demo-submit') || 'Enregistré avec succès.';
        N7SL.toast(msg, 'success');
        const href = form.getAttribute('data-success-href');
        if (href) setTimeout(() => { window.location.hash = href; }, 500);
      });
    });

    // File pickers
    root.querySelectorAll('[data-file-trigger]').forEach((btn) => {
      const input = document.getElementById(btn.getAttribute('data-file-trigger'));
      if (!input) return;
      btn.addEventListener('click', () => input.click());
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        if (file) N7SL.toast(`Fichier sélectionné : ${file.name}`, 'info');
      });
    });

    // Conditional logistics toggle
    const toggleLog = root.querySelector('#toggle-logistique');
    const detailsLog = root.querySelector('#logistique-details');
    if (toggleLog && detailsLog) {
      const sync = () => detailsLog.classList.toggle('hidden', !toggleLog.checked);
      toggleLog.addEventListener('change', sync);
      sync();
    }

    // Dossier queue row selection
    const dossierRows = root.querySelectorAll('[data-dossier-row]');
    if (dossierRows.length) {
      const titleEl = root.querySelector('#detail-title');
      const metaEl = root.querySelector('#detail-meta');
      const subEl = root.querySelector('#detail-subtitle');
      dossierRows.forEach((row) => {
        row.classList.add('n7sl-row-selectable');
        row.addEventListener('click', () => {
          dossierRows.forEach((r) => r.classList.remove('bg-light-surface-container-low', 'n7sl-row-selected'));
          row.classList.add('bg-light-surface-container-low', 'n7sl-row-selected');
          if (titleEl && row.dataset.title) titleEl.textContent = row.dataset.title;
          if (metaEl && row.dataset.meta) metaEl.textContent = row.dataset.meta;
          if (subEl && row.dataset.subtitle) subEl.textContent = row.dataset.subtitle;
        });
      });
    }

    // Mobile week strip selector
    const dayBtns = root.querySelectorAll('[data-week-day]');
    const eventBox = root.querySelector('#mobile-selected-event');
    if (dayBtns.length && eventBox) {
      const eventTitle = root.querySelector('#mobile-event-title');
      const eventMeta = root.querySelector('#mobile-event-meta');
      const eventIcon = root.querySelector('#mobile-event-icon');
      dayBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          dayBtns.forEach((b) => {
            const active = b === btn;
            b.className = active
              ? 'py-2 rounded border-2 border-light-outline bg-light-secondary-container text-light-on-secondary-container shadow-brutal-sm transition-colors'
              : 'py-2 rounded border-2 border-light-outline-variant bg-light-surface-container-low text-light-on-surface transition-colors';
          });
          const title = btn.dataset.eventTitle;
          if (title) {
            eventTitle.textContent = title;
            eventMeta.textContent = btn.dataset.eventMeta || '';
            eventBox.className = btn.dataset.eventStatus === 'verified'
              ? 'p-3 bg-light-tertiary-container text-light-on-tertiary-container border-2 border-light-outline rounded flex items-center justify-between gap-3'
              : 'p-3 bg-light-secondary-container text-light-on-secondary-container border-2 border-light-outline rounded flex items-center justify-between gap-3';
            if (eventIcon) eventIcon.textContent = btn.dataset.eventStatus === 'verified' ? 'verified' : 'schedule';
          } else {
            eventTitle.textContent = 'Aucune activité planifiée';
            eventMeta.textContent = `${btn.dataset.weekDay} Nov 2026 · Créneaux disponibles`;
            eventBox.className = 'p-3 bg-light-surface-container-low text-light-on-surface border-2 border-light-outline rounded flex items-center justify-between gap-3';
            if (eventIcon) eventIcon.textContent = 'event_available';
          }
        });
      });
    }

    // Attendance search + filiere + CSV export
    const attSearch = root.querySelector('#attendance-search');
    const attFiliere = root.querySelector('#attendance-filiere');
    const attExport = root.querySelector('#btn-export-csv');
    if (attSearch || attFiliere || attExport) {
      const items = root.querySelectorAll('#attendance-tbody tr, .attendance-card');
      const applyAtt = () => {
        const q = ((attSearch && attSearch.value) || '').trim().toLowerCase();
        const fil = (attFiliere && attFiliere.value) || 'all';
        items.forEach((it) => {
          const okQ = !q || it.textContent.toLowerCase().includes(q);
          const okF = fil === 'all' || (it.dataset.filiere || '').toLowerCase() === fil;
          it.style.display = okQ && okF ? '' : 'none';
        });
        refreshPagers();
      };
      if (attSearch) attSearch.addEventListener('input', applyAtt);
      if (attFiliere) attFiliere.addEventListener('change', applyAtt);
      if (attExport) attExport.addEventListener('click', () => N7SL.exportTableCsv('#attendance-table', 'presences_forum_2026.csv'));
    }

    // Public calendar filter
    const pubTabs = root.querySelectorAll('.pub-filter');
    const pubCards = { forEach: (fn) => root.querySelectorAll('.pub-card').forEach(fn) };   // cartes ajoutées après coup (chargement asynchrone)
    const pubSearch = root.querySelector('#pub-search');
    const pubEmpty = root.querySelector('#pub-empty');
    if (pubTabs.length) {
      let cat = 'all';
      const applyPub = () => {
        const q = ((pubSearch && pubSearch.value) || '').trim().toLowerCase();
        let count = 0;
        pubCards.forEach((c) => {
          const show = (cat === 'all' || c.dataset.cat === cat) && (!q || (c.dataset.search || c.textContent.toLowerCase()).includes(q));
          c.style.display = show ? '' : 'none';
          if (show) count += 1;
        });
        if (pubEmpty) pubEmpty.classList.toggle('hidden', count > 0);
      };
      pubTabs.forEach((t) => {
        t.addEventListener('click', () => {
          cat = t.dataset.cat || 'all';
          pubTabs.forEach((b) => {
            const active = b === t;
            b.setAttribute('aria-selected', active ? 'true' : 'false');
            b.className = active
              ? 'pub-filter px-4 py-2 bg-light-primary text-light-on-primary border-2 border-light-outline rounded shadow-brutal-sm font-label text-label-md whitespace-nowrap'
              : 'pub-filter px-4 py-2 bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline rounded hover:bg-light-surface-container-low font-label text-label-md whitespace-nowrap';
          });
          applyPub();
        });
      });
      if (pubSearch) pubSearch.addEventListener('input', applyPub);
    }

    // Gallery filter & lightbox
    const galBtns = root.querySelectorAll('[data-gallery-filter]');
    const galFigs = root.querySelectorAll('[data-gallery-item]');
    const lightbox = root.querySelector('#gallery-lightbox');
    if (galBtns.length && galFigs.length) {
      galBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const cat = btn.getAttribute('data-gallery-filter') || 'all';
          galBtns.forEach((b) => {
            const active = b === btn;
            b.className = active
              ? 'px-3.5 py-1.5 bg-light-secondary-container text-light-on-secondary-container border-2 border-light-outline rounded shadow-brutal-sm font-label text-label-md'
              : 'px-3.5 py-1.5 bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline rounded hover:bg-light-surface-container-low font-label text-label-md';
          });
          galFigs.forEach((fig) => {
            fig.style.display = cat === 'all' || fig.getAttribute('data-gallery-item') === cat ? '' : 'none';
          });
          refreshPagers();
        });
      });
    }
    if (lightbox) {
      const imgEl = lightbox.querySelector('#lightbox-img');
      const titleEl = lightbox.querySelector('#lightbox-title');
      const metaEl = lightbox.querySelector('#lightbox-meta');
      const descEl = lightbox.querySelector('#lightbox-desc');
      galFigs.forEach((fig) => {
        fig.classList.add('cursor-pointer');
        fig.addEventListener('click', () => {
          const img = fig.querySelector('img');
          const spans = fig.querySelectorAll('figcaption span');
          if (!img || !imgEl) return;
          imgEl.src = img.src;
          imgEl.alt = img.alt;
          if (metaEl && spans[0]) metaEl.textContent = spans[0].textContent;
          if (titleEl && spans[1]) titleEl.textContent = spans[1].textContent;
          if (descEl && spans[2]) descEl.textContent = spans[2].textContent;
          lightbox.classList.remove('hidden');
        });
      });
      lightbox.querySelectorAll('[data-modal-close]').forEach((c) => {
        c.addEventListener('click', () => lightbox.classList.add('hidden'));
      });
    }

    // Admin accounts filter & modal
    const roleFilters = root.querySelectorAll('.role-filter');
    const accSearch = root.querySelector('#account-search');
    const roleModal = root.querySelector('#role-modal');
    if (roleFilters.length || roleModal) {
      let curRole = 'all';
      const applyAcc = () => {
        const q = ((accSearch && accSearch.value) || '').trim().toLowerCase();
        root.querySelectorAll('.account-row, .account-card').forEach((it) => {
          const okR = curRole === 'all' || it.dataset.role === curRole;
          const okQ = !q || (it.dataset.search || it.textContent.toLowerCase()).includes(q);
          it.style.display = okR && okQ ? '' : 'none';
        });
      };
      roleFilters.forEach((btn) => {
        btn.addEventListener('click', () => {
          curRole = btn.dataset.filter || 'all';
          roleFilters.forEach((b) => {
            const active = b === btn;
            b.setAttribute('aria-selected', active ? 'true' : 'false');
            b.className = active
              ? 'role-filter px-3.5 py-2 bg-light-primary text-light-on-primary border-2 border-light-outline rounded shadow-brutal-sm font-label text-label-md tabular-nums whitespace-nowrap'
              : 'role-filter px-3.5 py-2 bg-light-surface-container-lowest text-light-on-surface border-2 border-light-outline rounded hover:bg-light-surface-container-low font-label text-label-md tabular-nums whitespace-nowrap';
          });
          applyAcc();
        });
      });
      if (accSearch) accSearch.addEventListener('input', applyAcc);
      if (roleModal) {
        const mTitle = roleModal.querySelector('#modal-title');
        const mName = roleModal.querySelector('#modal-name');
        const mRole = roleModal.querySelector('#modal-role');
        const mStatus = roleModal.querySelector('#modal-status');
        const newBtn = root.querySelector('#btn-new-account');
        if (newBtn) {
          newBtn.addEventListener('click', () => {
            if (mTitle) mTitle.textContent = 'Créer un compte institutionnel';
            if (mName) mName.value = '';
            roleModal.classList.remove('hidden');
          });
        }
        root.querySelectorAll('.edit-role-btn').forEach((b) => {
          b.addEventListener('click', () => {
            if (mTitle) mTitle.textContent = 'Modifier le rôle serveur';
            if (mName) mName.value = b.dataset.name || '';
            if (mRole && b.dataset.role) mRole.value = b.dataset.role;
            if (mStatus && b.dataset.status) mStatus.value = b.dataset.status;
            roleModal.classList.remove('hidden');
          });
        });
        roleModal.querySelectorAll('#modal-close, #modal-cancel').forEach((c) => {
          c.addEventListener('click', () => roleModal.classList.add('hidden'));
        });
        const rForm = roleModal.querySelector('#role-form');
        if (rForm) {
          rForm.addEventListener('submit', (e) => {
            e.preventDefault();
            roleModal.classList.add('hidden');
            N7SL.toast('Compte enregistré.', 'success');
          });
        }
      }
    }


    // "Coming soon" placeholders: honest notice instead of a silent dead button
    root.querySelectorAll('[data-soon]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        N7SL.toast(`${el.getAttribute('data-soon')} - bientôt disponible.`, 'info');
      });
    });

    // Buttons that navigate (tabs that behave like links)
    root.querySelectorAll('[data-href]').forEach((el) => {
      el.addEventListener('click', () => {
        const h = el.getAttribute('data-href');
        if (!h) return;
        if (h.charAt(0) === '#') window.location.hash = h; else window.location.href = h;
      });
    });

    // Generic file pick (type + size validated). Photo grids are handled below.
    root.querySelectorAll('[data-file-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        N7SL.pickFiles({
          accept: btn.getAttribute('data-file-pick'),
          multiple: btn.hasAttribute('data-file-multiple'),
          maxMb: Number(btn.getAttribute('data-file-max-mb')) || 10,
        }, (files) => {
          N7SL.toast(files.length === 1 ? `Fichier sélectionné : ${files[0].name}` : `${files.length} fichiers sélectionnés`, 'info');
          const lab = btn.getAttribute('data-file-label');
          const target = lab && root.querySelector(lab);
          if (target) target.textContent = files.length === 1 ? `${files[0].name} (${Math.max(1, Math.round(files[0].size / 1024))} Ko)` : `${files.length} fichiers`;
        });
      });
    });

    // Photo grid: add (with previews) / remove, with live counter
    root.querySelectorAll('[data-photo-grid]').forEach((grid) => {
      const max = Number(grid.getAttribute('data-photo-max')) || 10;
      const counter = root.querySelector('[data-photo-count]');
      const proto = grid.querySelector('article');
      const template = proto ? proto.cloneNode(true) : null;
      const sync = () => { if (counter) counter.textContent = String(grid.querySelectorAll('article').length); };
      grid.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-photo-remove]');
        if (!rm) return;
        const card = rm.closest('article');
        const img = card && card.querySelector('img');
        if (img && img.src.indexOf('blob:') === 0) URL.revokeObjectURL(img.src);
        if (card) card.remove();
        sync();
        N7SL.toast('Photo retirée.', 'info');
      });
      root.querySelectorAll('[data-photo-add]').forEach((btn) => {
        btn.addEventListener('click', () => {
          N7SL.pickFiles({ accept: 'image/*', multiple: true, maxMb: 10 }, (files) => {
            let added = 0;
            files.forEach((f) => {
              if (!template || grid.querySelectorAll('article').length >= max) return;
              const card = template.cloneNode(true);
              const img = card.querySelector('img');
              const cap = card.querySelector('span');
              if (img) { img.src = URL.createObjectURL(f); img.alt = f.name; }
              if (cap) cap.textContent = f.name.replace(/\.[^.]+$/, '');
              grid.appendChild(card);
              added += 1;
            });
            sync();
            if (added < files.length) N7SL.toast(`Maximum de ${max} photos atteint.`, 'warning');
            else if (added) N7SL.toast(`${added} photo(s) ajoutée(s).`, 'success');
          });
        });
      });
    });

    // Room booking (state change on the row)
    root.querySelectorAll('[data-booking]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = btn.closest('tr');
        const labelEl = row ? row.querySelector('p, td') : btn.parentElement.querySelector('p');
        const label = labelEl ? labelEl.textContent.replace(/\s+/g, ' ').trim() : 'Salle';
        btn.disabled = true;
        btn.textContent = 'Réservé ✓';
        btn.classList.add('opacity-60', 'cursor-not-allowed');
        if (row) {
          Array.from(row.querySelectorAll('span')).forEach((sp) => {
            if (sp.textContent.trim() === 'Disponible') sp.textContent = 'Réservé';
          });
        }
        N7SL.toast(`Salle réservée - ${label}`, 'success');
      });
    });

    // Client-side pagination over the rows/cards present in the page
    root.querySelectorAll('[data-paginate]').forEach((bar) => {
      const groups = bar.getAttribute('data-paginate').split(',').map((x) => x.trim()).filter(Boolean);
      const size = Number(bar.getAttribute('data-page-size')) || 5;
      const declaredTotal = bar.getAttribute('data-total');
      const noun = bar.getAttribute('data-noun') || '';
      const label = bar.querySelector('span');
      const prev = bar.querySelector('[data-page-prev]');
      const next = bar.querySelector('[data-page-next]');
      let page = 0;
      const render = () => {
        const all = groups.map((sel) => Array.from(root.querySelectorAll(sel)));
        all.forEach((set) => set.forEach((el) => {
          if (el.dataset.pagedOut) { el.classList.remove('hidden'); delete el.dataset.pagedOut; }
        }));
        const vis = all.map((set) => set.filter((el) => el.style.display !== 'none'));
        const n = Math.max(0, ...vis.map((v) => v.length));
        const pages = Math.max(1, Math.ceil(n / size));
        page = Math.min(page, pages - 1);
        const a = page * size;
        const b = a + size;
        vis.forEach((v) => v.forEach((el, i) => {
          if (i < a || i >= b) { el.classList.add('hidden'); el.dataset.pagedOut = '1'; }
        }));
        const loaded = Math.max(0, ...all.map((set) => set.length));
        const total = declaredTotal && n === loaded ? declaredTotal : n;
        if (label) label.textContent = `Affichage ${n ? a + 1 : 0}–${Math.min(b, n)} sur ${total}${noun ? ' ' + noun : ''}`;
        [[prev, page === 0], [next, page >= pages - 1]].forEach(([btn, off]) => {
          if (!btn) return;
          btn.disabled = off;
          btn.classList.toggle('opacity-50', off);
          btn.classList.toggle('cursor-not-allowed', off);
        });
      };
      if (prev) prev.addEventListener('click', () => { page -= 1; render(); });
      if (next) next.addEventListener('click', () => { page += 1; render(); });
      bar.addEventListener('n7sl:refresh', () => { page = 0; render(); });
      render();
    });


    // Dialog triggers (reason / confirm / room / member / account ...)
    root.querySelectorAll('[data-dialog]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const kind = btn.getAttribute('data-dialog');
        const make = presets[kind];
        if (!make) return;
        const d = dialogParams(btn);
        // Capacity rule, e.g. club bureau limited to 7 members
        if (d.max && d.countSelector) {
          const n = root.querySelectorAll(d.countSelector).length;
          if (n >= Number(d.max)) {
            N7SL.toast(`Le bureau est complet (${n}/${d.max}). Retirez un membre avant d’en ajouter un autre.`, 'warning', 5000);
            return;
          }
        }
        const cfg = make(d);
        const doneLabel = d.doneLabel;
        cfg.onSubmit = () => {
          if (!doneLabel) return;
          btn.disabled = true;
          btn.textContent = doneLabel;
          btn.classList.add('opacity-60', 'cursor-not-allowed');
        };
        N7SL.openDialog(cfg);
      });
    });

    // Connexion PHP
    const loginForm = root.querySelector('#login-form');
    if (loginForm) {
      const emailInput = root.querySelector('#login-email');
      const pwdInput = root.querySelector('#login-password');
      const byEmail = {};
      root.querySelectorAll('[data-demo-role]').forEach((b) => { byEmail[(b.getAttribute('data-demo-email') || '').toLowerCase()] = b.getAttribute('data-demo-role'); });
      let selectedRole = 'club';
      root.querySelectorAll('[data-demo-role]').forEach((btn) => {
        btn.addEventListener('click', () => {
          selectedRole = btn.getAttribute('data-demo-role') || 'club';
          if (emailInput && btn.getAttribute('data-demo-email')) {
            emailInput.value = btn.getAttribute('data-demo-email');
            if (pwdInput) pwdInput.value = 'Demo@2026'; // demo accounts only
            [emailInput, pwdInput].forEach((f) => { if (f) N7SL.validateField(f); });
          }
          root.querySelectorAll('[data-demo-role]').forEach((b) => {
            const active = b === btn;
            b.classList.toggle('bg-light-secondary-container', active);
            b.classList.toggle('text-light-on-secondary-container', active);
            b.classList.toggle('shadow-brutal-sm', active);
            b.classList.toggle('bg-light-surface-container-low', !active);
          });
        });
      });
      const loginErr = (() => { let e = root.querySelector('#login-error'); if (!e) { e = document.createElement('p'); e.id = 'login-error'; e.setAttribute('role', 'alert'); e.className = 'hidden p-2.5 border-2 border-light-outline bg-light-error-container text-light-on-error-container rounded font-label text-label-md'; loginForm.insertBefore(e, loginForm.firstChild); } return e; })();
      if (new URLSearchParams(location.search).get('expired') === '1') { loginErr.textContent = 'Votre session a expiré (inactivité ou déconnexion depuis un autre appareil). Reconnectez-vous pour reprendre là où vous étiez.'; loginErr.classList.remove('hidden'); }
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loginErr.classList.add('hidden');
        if (!N7SL.auth) { N7SL.toast('Service d’authentification indisponible.', 'error'); return; }
        const r = await N7SL.auth.login(emailInput ? emailInput.value : '', pwdInput ? pwdInput.value : '');
        if (!r.ok) { loginErr.textContent = r.error; loginErr.classList.remove('hidden'); return; }
        N7SL.toast('Authentification réussie...', 'success', 1000);
        const next = new URLSearchParams(location.search).get('next');
        const home = N7SL.auth.homeFor(r.user);
        const okNext = next && /^[a-z-]+\.html(#[\w?=&.-]*)?$/i.test(next) && next.split('#')[0] === home.split('#')[0] ? next : home;
        setTimeout(() => { window.location.href = okNext; }, 350);
      });
    }

    // New password (reset link)
    const newPwdForm = root.querySelector('#newpwd-form');
    if (newPwdForm) {
      newPwdForm.removeAttribute('data-demo-submit');
      newPwdForm.removeAttribute('data-success-href');
      newPwdForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (!N7SL.validateForm(newPwdForm)) return;
        const token = new URLSearchParams((location.hash.split('?')[1]) || '').get('token');
        const r = await N7SL.auth.resetPassword(token || '', root.querySelector('#new-password').value);
        if (!r.ok) { N7SL.toast(r.error || 'Lien invalide ou expiré.', 'error'); return; }
        N7SL.toast('Mot de passe mis à jour. Vous pouvez vous connecter.', 'success');
        location.hash = '#connexion';
      });
    }

    // Password reset
    const resetForm = root.querySelector('#reset-form');
    const resetSent = root.querySelector('#reset-sent');
    if (resetForm && resetSent) {
      resetForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const emailInput = root.querySelector('#reset-email');
        const sentText = root.querySelector('#sent-email-text');
        if (sentText) sentText.textContent = (emailInput && emailInput.value) || 'votre adresse';
        const rr = N7SL.auth ? await N7SL.auth.requestReset((emailInput && emailInput.value) || '') : null;
        if (rr && !rr.ok) { N7SL.toast(rr.error || 'Demande impossible.', 'error'); return; }
        const lk = resetSent.querySelector('a[href*="nouveau-mot-de-passe"]');
        if (lk) lk.remove();   // le lien n'est jamais affiché : il n'est remis que par e-mail
        resetSent.classList.remove('hidden');
        N7SL.toast('Demande enregistrée.', 'success');
      });
    }
  };

  document.addEventListener('DOMContentLoaded', () => N7SL.bindDynamic(document));
})();
