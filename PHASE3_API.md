# Phase 3 — contract (read this first)

Static front-end, no build step. French UI. Data = `js/store.js` (read its header + each function's doc comment; it is the source of truth for signatures). Shell = `js/core-ui.js`. Exports = `js/export.js`.

## Rules for view files
* Each portal page loads (in order): store.js, core-ui.js, export.js, `js/views/<yours>.js`, app.js(defer), spa-router.js(defer).
* **Do NOT edit any `*.html`, `store.js`, `core-ui.js`, `app.js`, `spa-router.js`** (shared; other agents work in parallel). Only edit the view files you own. If you need a change in a shared file, describe it in your final report instead.
* Register a view: `N7SL.views.register('<view-id>', (main, ctx) => {...})`. `main` = `#spa-main`, already filled with the *static template markup* of that view (cloned from `<template data-view>`); you may mutate it (fill the existing markup from data, keep classes/design) or replace `main.innerHTML`. `ctx = {user, params, view, refresh(), go(view, params)}`. Hash params: `#details-club?id=club-gi`. After a mutation call `ctx.refresh()` (re-renders the view; `N7SL.bindDynamic` is re-run automatically after your function returns).
* To see a template's current markup: `python3 -I ../vt.py <file>.html <view-id> [limit]` (run from `spa/`; prints text) or Read the template directly with grep -n 'data-view="<id>"'.
* Keep the existing visual language (neo-brutalist Tailwind classes like `border-2 border-light-outline rounded-md shadow-brutal`, tokens in `js/tailwind.config.js`). Reuse classes already used in the templates. Helpers: `N7SL.esc`, `N7SL.ui.statusBadge(status)`, `N7SL.ui.emptyState`, `N7SL.ui.ask({...}, cb)` (dialog with error display), `N7SL.ui.report(result, okMsg)`, `N7SL.openDialog(cfg)` (cfg.onSubmit may return `{error}` to keep the dialog open), `N7SL.toast(msg,'success'|'error')`, `N7SL.export.csv/pdf`, `N7SL.dates.*`, `N7SL.money`.
* **Always escape user data** (`N7SL.esc`) when building HTML strings. Never `innerHTML` raw user input.
* No placeholder static numbers: counters, tables, lists, calendars, charts must come from the store. Remove demo-only static rows. Empty states must be handled.
* Forms: use real validation (`N7SL.validateForm(form)`; inputs support `required, minlength, data-institutional, data-min-today, data-strong, data-match, data-after`). Show store errors (`result.error`, `result.errors` keyed by field) to the user.
* Every button on your views must do something real (mutate store, navigate, export, open a dialog). The `data-soon` placeholders in your views must be replaced by real behaviour.
* Role checks are enforced in the store; surface its French error messages via toast/dialog.
* Session: `ctx.user` (`{id,name,role,clubId?,...}`); roles: club, parrain, ade, ve, vd, sg. Demo password `Demo@2026`; emails: club s.elamrani@, parrain parrain.gi@ (marraine of club-gi & club-robo), ade othmane.amrani@, ve n.benmoussa@, vd k.mansouri@, sg s.bennani@ (all `@enset-media.ac.ma`).
* Seed data is relative to today; `N7SL.store.seedDemo()` resets it.

## Testing (mandatory, you write and run your own tests)
* Static server already running at http://127.0.0.1:8765/ serving `spa/`. (If not: `cd spa && python3 -m http.server 8765 &`.)
* Helper lib `../tlib.py` (scratchpad): `newctx(pw)`, `login(pg, role)` (reseeds + logs in via store, role in club/parrain/ade/ve/vd/sg), `R()` with `.ok(name, cond, extra)` / `.done()`. Look at `../t_core.py` for an example. Local Tailwind CSS is injected for the CDN script; after adding new utility classes in JS rebuild into YOUR OWN file: `cd ../twbuild && npx tailwindcss -c tailwind.config.cjs -i in.css -o out-<yourname>.css` and run tests with `TWCSS=<abs path to that file>`.
* Write `../t_<yourname>.py`: render every view you own for the right role (no page errors: `pg.on('pageerror')`; no console errors), click every actionable control, assert on the store state (`pg.evaluate("N7SL.requests.get('ACT-2026-0xx').status")`) and on the DOM. Seeded request IDs are ACT-2026-010…055 (list via `N7SL.requests.list()`).
* Also check at 390px width (no horizontal overflow) for your main views.
* Finish with a report: views done, anything NOT done or needing a shared-file change, test results (n/m).
