(function () {
  'use strict';

  const API = './api/public';
  let state = {
    actor: null,
    csrf: null,
    clubs: [],
    salles: [],
    activites: [],
  };

  const $ = (id) => document.getElementById(id);

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function toast(msg, type = 'info') {
    const box = $('toast-box');
    box.textContent = msg;
    box.className = 'fixed bottom-5 right-5 z-50 px-4 py-3 border-2 border-light-outline rounded shadow-brutal-sm font-label text-label-md';
    if (type === 'error') box.classList.add('bg-red-100', 'text-red-900');
    else if (type === 'success') box.classList.add('bg-emerald-100', 'text-emerald-900');
    else box.classList.add('bg-light-secondary-container', 'text-light-on-surface');
    box.classList.remove('hidden');
    setTimeout(() => box.classList.add('hidden'), 4000);
  }

  async function apiFetch(path, options = {}) {
    const res = await fetch(`${API}/${path}`, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(state.csrf ? { 'X-CSRF-Token': state.csrf } : {}),
      },
      ...options,
    });
    const data = await res.json();
    if (!data.ok) {
      throw new Error(data.error || 'Erreur serveur');
    }
    return data;
  }

  async function init() {
    try {
      const me = await apiFetch('me.php', { method: 'GET' });
      state.actor = me.actor;
      state.csrf = me.csrf;
      state.clubs = me.clubs || [];
      state.salles = me.salles || [];
      render();
      if (state.actor) {
        await loadActivites();
      }
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  function render() {
    const loggedIn = Boolean(state.actor);
    $('login-section').classList.toggle('hidden', loggedIn);
    $('app-section').classList.toggle('hidden', !loggedIn);

    const userBar = $('user-bar');
    if (!loggedIn) {
      userBar.innerHTML = '';
      return;
    }

    const a = state.actor;
    userBar.innerHTML = `
      <span class="px-3 py-1 border-2 border-light-outline rounded bg-light-surface-container-low font-label text-label-sm">
        ${esc(a.prenom)} ${esc(a.nom)} · <strong>${esc(a.roles.join(', '))}</strong>
      </span>
      <button id="logout-btn" type="button" class="px-3 py-1.5 border-2 border-light-outline rounded bg-red-100 text-red-900 font-label text-label-sm">
        Déconnexion
      </button>
    `;
    $('logout-btn').addEventListener('click', handleLogout);

    const isPres = a.roles.includes('PRESIDENT_OU_VICE');
    $('create-section').classList.toggle('hidden', !isPres);
    if (isPres) {
      renderCreateFormOptions();
    }

    if (a.roles.includes('PARRAIN')) {
      $('inbox-title').textContent = 'Activités en attente de votre avis (Parrain)';
      $('inbox-subtitle').textContent = 'Un refus exige un motif obligatoire et clôture le dossier.';
    } else if (a.roles.includes('ADE')) {
      $('inbox-title').textContent = 'Vérification ADE & Ressources';
      $('inbox-subtitle').textContent = 'Contrôlez les salles réservées. L\'acceptation génère la fiche transmise à l\'Administration.';
    } else if (a.roles.includes('ADMINISTRATION')) {
      $('inbox-title').textContent = 'Validation Administration';
      $('inbox-subtitle').textContent = 'Réceptionnez la fiche générée par l\'ADE et validez la phase avant transmission au RVE.';
    } else if (a.roles.includes('RVE')) {
      $('inbox-title').textContent = 'Décision finale (RVE)';
      $('inbox-subtitle').textContent = 'Point final : acceptez (si toutes les phases précédentes sont validées) ou refusez avec motif.';
    } else {
      $('inbox-title').textContent = 'Mes activités soumises';
      $('inbox-subtitle').textContent = 'Suivez l\'avancement et les motifs de refus éventuels.';
    }
  }

  function renderCreateFormOptions() {
    const dirIds = new Set((state.actor.clubs_diriges || []).map((c) => Number(c.id_club)));
    const initSelect = $('act-initiateur');
    initSelect.innerHTML = (state.actor.clubs_diriges || [])
      .map((c) => `<option value="${c.id_club}">${esc(c.nom_club)} (${esc(c.sigle)}) — ${esc(c.poste)}</option>`)
      .join('');

    $('act-clubs-list').innerHTML = state.clubs
      .map((c) => {
        const checked = dirIds.has(Number(c.id_club)) ? 'checked' : '';
        return `<label class="inline-flex items-center gap-1.5 text-sm">
          <input type="checkbox" name="clubs[]" value="${c.id_club}" ${checked}>
          <span>${esc(c.sigle)}</span>
        </label>`;
      })
      .join('');

    $('act-salles-list').innerHTML = state.salles
      .map((s) => `<label class="inline-flex items-center gap-1.5 text-sm">
        <input type="checkbox" name="salles[]" value="${s.id_salle}">
        <span>${esc(s.nom_salle)} (${esc(s.capacite)} pl.)</span>
      </label>`)
      .join('');
  }

  async function loadActivites() {
    try {
      const data = await apiFetch('activites.php', { method: 'GET' });
      state.activites = data.activites || [];
      renderActivites();
    } catch (e) {
      toast(e.message, 'error');
    }
  }

  function renderActivites() {
    const container = $('activities-list');
    if (!state.activites.length) {
      container.innerHTML = '<p class="text-body-md text-light-on-surface-variant">Aucune activité à afficher pour votre rôle actuellement.</p>';
      return;
    }

    const roles = state.actor.roles || [];
    container.innerHTML = state.activites.map((act) => {
      const clubsStr = (act.clubs || []).map((c) => `${esc(c.sigle)}${Number(c.est_initiateur) ? ' ★' : ''}`).join(', ');
      const sallesStr = (act.salles || []).length
        ? act.salles.map((s) => `${esc(s.nom_salle)} (${esc(s.statut_reservation)})`).join(', ')
        : 'Aucune salle';

      let actionsHtml = '';
      if (roles.includes('PARRAIN') && act.code_etape === 'AVIS_PARRAIN') {
        actionsHtml = decisionControlsHtml(act.id_activite, act.id_club_a_valider, true);
      } else if (roles.includes('ADE') && act.code_etape === 'VERIF_ADE') {
        actionsHtml = decisionControlsHtml(act.id_activite, null, true);
      } else if (roles.includes('ADMINISTRATION') && act.code_etape === 'VALIDATION_ADMINISTRATION') {
        const docRecu = Number(act.recu_papier) === 1;
        actionsHtml = `
          <div class="mt-3 p-2.5 bg-amber-50 border border-amber-300 rounded text-sm text-amber-900 flex flex-wrap items-center justify-between gap-2">
            <label class="inline-flex items-center gap-2 font-semibold cursor-pointer">
              <input type="checkbox" class="js-papier-check rounded border-light-outline" data-id="${act.id_activite}" ${docRecu ? 'checked' : ''}>
              <span>Document généré par l'ADE reçu</span>
            </label>
            <span class="text-xs">${docRecu ? 'Document réceptionné — vous pouvez valider.' : 'En attente de réception du document pour accepter.'}</span>
          </div>
          ${decisionControlsHtml(act.id_activite, null, true, !docRecu)}`;
      } else if (roles.includes('RVE') && act.code_etape === 'DECISION_RVE') {
        actionsHtml = decisionControlsHtml(act.id_activite, null, true);
      } else if (roles.includes('PRESIDENT_OU_VICE') && act.statut === 'EN_ATTENTE_ADMINISTRATION') {
        actionsHtml = `
          <div class="mt-3 p-2.5 bg-amber-50 border border-amber-300 rounded text-sm text-amber-900">
            <strong>Action club :</strong> Récupérez la fiche imprimée et cachetée auprès de l'ADE, puis déposez-la à l'Administration pour validation.
          </div>`;
      } else if (roles.includes('PRESIDENT_OU_VICE') && act.statut === 'EN_ATTENTE_RVE') {
        actionsHtml = `
          <div class="mt-3 p-2.5 bg-amber-50 border border-amber-300 rounded text-sm text-amber-900">
            <strong>Suivi dossier :</strong> Phase validée par l'Administration, en attente de la décision finale du RVE.
          </div>`;
      }

      const canPrintDoc = (roles.includes('ADE') || roles.includes('ADMINISTRATION') || roles.includes('RVE')) && act.id_document;
      const docLink = canPrintDoc
        ? `<a href="${API}/document.php?id_document=${act.id_document}" target="_blank" class="px-3 py-1 border border-light-outline rounded text-xs bg-light-secondary-container font-semibold hover:underline">${roles.includes('ADE') ? 'Imprimer &amp; Cacheter Fiche' : 'Voir Fiche ADE'}</a>`
        : '';

      const motifHtml = act.dernier_motif_refus
        ? `<div class="mt-2 p-2.5 bg-red-50 border border-red-300 rounded text-sm text-red-900"><strong>Motif du refus :</strong> ${esc(act.dernier_motif_refus)}</div>`
        : '';

      return `
        <article class="border-2 border-light-outline rounded-md p-4 bg-white shadow-brutal-sm">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <span class="font-mono text-xs text-light-on-surface-variant">#${act.id_activite} · ${esc(act.type)}</span>
              <h3 class="font-display text-title-lg">${esc(act.titre)}</h3>
              <p class="text-sm text-light-on-surface-variant mt-0.5">
                Clubs : <strong>${clubsStr}</strong> · Du ${esc(act.date_debut)} au ${esc(act.date_fin)} (${esc(act.heure_debut)} - ${esc(act.heure_fin)})
              </p>
              <p class="text-sm text-light-on-surface-variant">Salles : ${sallesStr} · Budget : ${esc(act.budget_prevu)} MAD</p>
            </div>
            <div class="flex flex-col items-end gap-1.5">
              <span class="px-2.5 py-1 border border-light-outline rounded font-mono text-xs bg-light-secondary-container">${esc(act.statut)}</span>
              <span class="text-xs text-light-on-surface-variant">Étape : ${esc(act.libelle_etape)}</span>
              <div class="flex gap-2 mt-1">
                ${docLink}
                <a href="./historique.html?id=${act.id_activite}" class="px-3 py-1 border border-light-outline rounded text-xs bg-light-surface-container-low hover:underline">Historique</a>
              </div>
            </div>
          </div>
          ${motifHtml}
          ${actionsHtml}
        </article>
      `;
    }).join('');

    bindActivityActions();
  }

  function decisionControlsHtml(idActivite, idClub, allowRefuse, acceptDisabled = false) {
    const clubAttr = idClub ? `data-club="${idClub}"` : '';
    const disabledAttr = acceptDisabled ? 'disabled' : '';
    return `
      <div class="mt-3 pt-3 border-t border-light-outline-variant flex flex-col gap-2">
        <div class="flex flex-wrap gap-2">
          <button type="button" class="js-accept-btn px-4 py-1.5 bg-emerald-600 text-white border-2 border-light-outline rounded font-label text-label-sm disabled:opacity-50 disabled:cursor-not-allowed"
            data-id="${idActivite}" ${clubAttr} ${disabledAttr}>Accepter</button>
          ${allowRefuse ? `<button type="button" class="js-toggle-refuse px-4 py-1.5 bg-red-600 text-white border-2 border-light-outline rounded font-label text-label-sm"
            data-id="${idActivite}">Refuser</button>` : ''}
        </div>
        <div class="js-refuse-box hidden flex flex-col gap-2 p-3 bg-red-50 border border-red-300 rounded" data-id="${idActivite}">
          <label class="font-label text-label-sm text-red-900">Motif du refus (obligatoire) *</label>
          <textarea class="js-refuse-motif w-full border border-red-400 rounded p-2 text-sm bg-white" rows="2" placeholder="Expliquez la raison du refus..."></textarea>
          <div>
            <button type="button" class="js-confirm-refuse px-4 py-1.5 bg-red-700 text-white rounded font-label text-label-sm"
              data-id="${idActivite}" ${clubAttr}>Confirmer le refus</button>
          </div>
        </div>
      </div>
    `;
  }

  function bindActivityActions() {
    document.querySelectorAll('.js-accept-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Confirmer la transmission de cette décision ?')) return;
        try {
          const res = await apiFetch('changer_statut.php', {
            method: 'POST',
            body: JSON.stringify({
              id_activite: Number(btn.dataset.id),
              id_club: btn.dataset.club ? Number(btn.dataset.club) : null,
              decision: 'ACCEPTE',
              csrf: state.csrf,
            }),
          });
          toast(`Décision enregistrée : ${res.nouveau_statut}`, 'success');
          await loadActivites();
        } catch (e) {
          toast(e.message, 'error');
        }
      });
    });

    document.querySelectorAll('.js-toggle-refuse').forEach((btn) => {
      btn.addEventListener('click', () => {
        const box = btn.closest('article').querySelector('.js-refuse-box');
        box.classList.toggle('hidden');
      });
    });

    document.querySelectorAll('.js-confirm-refuse').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const box = btn.closest('.js-refuse-box');
        const motif = box.querySelector('.js-refuse-motif').value.trim();
        if (!motif) {
          toast('Le motif de refus est obligatoire.', 'error');
          return;
        }
        if (!confirm('Confirmer la transmission de cette décision ?')) return;
        try {
          const res = await apiFetch('changer_statut.php', {
            method: 'POST',
            body: JSON.stringify({
              id_activite: Number(btn.dataset.id),
              id_club: btn.dataset.club ? Number(btn.dataset.club) : null,
              decision: 'REFUSE',
              motif,
              csrf: state.csrf,
            }),
          });
          toast(`Activité refusée (${res.nouveau_statut})`, 'success');
          await loadActivites();
        } catch (e) {
          toast(e.message, 'error');
        }
      });
    });

    document.querySelectorAll('.js-papier-check').forEach((chk) => {
      chk.addEventListener('change', async () => {
        const idAct = Number(chk.dataset.id);
        const acceptBtn = chk.closest('article').querySelector('.js-accept-btn');
        try {
          await apiFetch('papier.php', {
            method: 'POST',
            body: JSON.stringify({
              action: 'receptionner',
              id_activite: idAct,
              recu: chk.checked,
              csrf: state.csrf,
            }),
          });
          acceptBtn.disabled = !chk.checked;
          toast(chk.checked ? 'Réception papier enregistrée.' : 'Réception papier annulée.', 'success');
        } catch (e) {
          chk.checked = !chk.checked;
          toast(e.message, 'error');
        }
      });
    });

    document.querySelectorAll('.js-deposer-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch('papier.php', {
            method: 'POST',
            body: JSON.stringify({
              action: 'deposer',
              id_activite: Number(btn.dataset.id),
              csrf: state.csrf,
            }),
          });
          toast('Dépôt papier enregistré.', 'success');
          await loadActivites();
        } catch (e) {
          toast(e.message, 'error');
        }
      });
    });
  }

  async function handleLogout() {
    await apiFetch('logout.php', { method: 'POST', body: '{}' });
    state.actor = null;
    render();
  }

  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const data = await apiFetch('login.php', {
        method: 'POST',
        body: JSON.stringify({
          email: $('login-email').value.trim(),
          password: $('login-password').value,
        }),
      });
      state.actor = data.actor;
      state.csrf = data.csrf;
      const me = await apiFetch('me.php', { method: 'GET' });
      state.clubs = me.clubs || [];
      state.salles = me.salles || [];
      render();
      await loadActivites();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  document.querySelectorAll('[data-quick-email]').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('login-email').value = btn.dataset.quickEmail;
      $('login-password').value = 'Demo@2026';
    });
  });

  $('create-activity-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!confirm('Confirmer la transmission de cette demande d\'activité aux parrains ?')) return;
    const form = e.target;
    const clubs = Array.from(form.querySelectorAll('input[name="clubs[]"]:checked')).map((i) => Number(i.value));
    const salles = Array.from(form.querySelectorAll('input[name="salles[]"]:checked')).map((i) => Number(i.value));

    try {
      const res = await apiFetch('activites.php', {
        method: 'POST',
        body: JSON.stringify({
          titre: $('act-titre').value.trim(),
          type: $('act-type').value,
          date_debut: $('act-date-debut').value,
          date_fin: $('act-date-fin').value,
          heure_debut: $('act-heure-debut').value,
          heure_fin: $('act-heure-fin').value,
          budget_prevu: Number($('act-budget').value || 0),
          id_club_initiateur: Number($('act-initiateur').value),
          clubs,
          salles,
          description: $('act-description').value.trim(),
          csrf: state.csrf,
        }),
      });
      toast(`Activité #${res.id_activite} soumise aux parrains.`, 'success');
      form.reset();
      await loadActivites();
    } catch (err) {
      toast(err.message, 'error');
    }
  });

  $('refresh-btn').addEventListener('click', loadActivites);

  init();
})();
