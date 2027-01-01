/* N7Cal : grille mensuelle partagée (agenda public, agenda global, planning inter-clubs).
   Mise en page « planning inter-clubs » : cases aérées, pastilles lisibles ; sur mobile seuls les jours avec activités sont listés. */
(function (g) {
  'use strict';
  const e = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const WD = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  const WD_LONG = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
  const pad = (n) => String(n).padStart(2, '0');
  const TONE = {
    soon: 'bg-light-secondary-container text-light-on-secondary-container',
    past: 'bg-light-surface-container-high text-light-on-surface-variant',
    warn: 'bg-light-tertiary-container text-light-on-tertiary-container',
    bad: 'bg-light-error-container text-light-on-error-container',
  };
  /**
   * opts.ym 'YYYY-MM' ; opts.today 'YYYY-MM-DD' ;
   * opts.events [{id,date,end,start,title,tip,href,tone:'soon|past|warn|bad',prize}] ; opts.max chips per day (default 3)
   * Clickable chips: <a href> if ev.href, else <button data-cal-open="id">.
   */
  function grid(opts) {
    const [Y, M] = opts.ym.split('-').map(Number);
    const nDays = new Date(Y, M, 0).getDate();
    const lead = (new Date(Y, M - 1, 1).getDay() + 6) % 7;
    const max = opts.max || 3;
    const cells = [];
    for (let i = 0; i < lead; i++) cells.push('<div class="hidden md:block" aria-hidden="true"></div>');
    let shown = 0;
    for (let d = 1; d <= nDays; d++) {
      const iso = `${opts.ym}-${pad(d)}`;
      const day = (opts.events || []).filter((x) => x.date <= iso && (x.end || x.date) >= iso).sort((a, b) => String(a.start).localeCompare(String(b.start)));
      shown += day.length;
      const dow = (lead + d - 1) % 7;
      const chip = (x) => {
        const cl = `block w-full text-left px-2 py-1 rounded border-2 border-light-outline font-label text-label-sm truncate hover:brightness-95 ${TONE[x.tone || 'soon']}`;
        const label = `${x.flag ? x.flag + ' ' : ''}${x.start ? e(x.start) + ' ' : ''}${e(x.title)}${x.prize ? ' 🏆' : ''}`;
        return x.href ? `<a href="${e(x.href)}" class="${cl}" title="${e(x.tip || x.title)}">${label}</a>` : `<button type="button" data-cal-open="${e(x.id)}" class="${cl}" title="${e(x.tip || x.title)}">${label}</button>`;
      };
      const more = day.length > max ? `<span class="font-label text-label-sm text-light-on-surface-variant px-1" title="${e(day.slice(max).map((x) => x.title).join(' · '))}">+ ${day.length - max} autre(s)</span>` : '';
      cells.push(`<div class="min-h-[104px] border-2 ${iso === opts.today ? 'border-light-primary bg-light-secondary-container/20' : 'border-light-outline'} rounded bg-light-surface-container-lowest p-2 flex flex-col gap-1.5 ${day.length ? '' : 'hidden md:flex'}"><span class="font-label text-label-md ${iso === opts.today ? 'text-light-primary font-bold' : 'text-light-on-surface-variant'}"><span class="md:hidden capitalize">${WD_LONG[dow]} </span>${d}</span>${day.slice(0, max).map(chip).join('')}${more}</div>`);
    }
    return {
      shown,
      html: `<div class="grid grid-cols-1 md:grid-cols-7 gap-2" role="grid" aria-label="Calendrier ${MONTHS[M - 1]} ${Y}">${WD.map((x) => `<div class="hidden md:block font-label text-label-md text-center uppercase text-light-on-surface-variant" role="columnheader">${x}</div>`).join('')}${cells.join('')}</div>`,
    };
  }
  g.N7Cal = { grid, MONTHS, WD, pad, label: (ym) => { const [y, m] = ym.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; }, shift: (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; } };
})(window);
