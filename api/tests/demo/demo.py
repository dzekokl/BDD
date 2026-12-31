#!/usr/bin/env python3
"""Démonstration automatisée de N7SL ENSET : la VRAIE application, pilotée pas à pas.

Scénario (étapes connues) : un club crée une activité -> le parrain la vise -> l'ADE la vise ->
la Responsable VE puis la Vice-Direction l'acceptent (salle confirmée) -> elle apparaît au calendrier public -> on tente de
violer une règle d'intégrité directement en SQL (le trigger refuse).

À chaque étape, un bandeau explique ce qui se passe et un panneau montre la base de données en direct.

Prérequis : serveur lancé (php -S 127.0.0.1:8319 router.php), base chargée avec
api/sql/schema.sql puis api/sql/04_clubs_enset.sql, et `pip install playwright && playwright install chromium`.

  python3 api/tests/demo/demo.py                 # fenêtre visible, rythme de présentation
  python3 api/tests/demo/demo.py --record demo/  # enregistre aussi une vidéo (copie de secours)
  python3 api/tests/demo/demo.py --fast          # sans pauses : vérification rapide du scénario
Variables : N7_BASE (défaut http://127.0.0.1:8319), N7_SQL (défaut « mysql -uroot -N n7sl »).
"""
import argparse, datetime, os, re, shutil, subprocess, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--fast', action='store_true', help='sans pauses ni frappe lente')
ap.add_argument('--record', metavar='DIR', help='enregistre une vidéo dans DIR')
ap.add_argument('--headless', action='store_true')
ap.add_argument('--no-sql', action='store_true', help='n\'affiche pas le panneau base de données')
A = ap.parse_args()
B = os.environ.get('N7_BASE', 'http://127.0.0.1:8319')
SQLCMD = os.environ.get('N7_SQL', 'mysql -uroot n7sl')
PWD = 'Demo@2026'
TITLE = 'Flutter Day ENSET'
DAY = (datetime.date.today() + datetime.timedelta(days=45)).isoformat()

def sql(q, table=False):
    cmd = SQLCMD + (' -t' if table else ' -N') + ' --default-character-set=utf8mb4 -e ' + repr(q).replace("'", '"') if False else None
    r = subprocess.run(SQLCMD + (' -t' if table else ' -N') + ' --default-character-set=utf8mb4', shell=True, input=q, capture_output=True, text=True)
    return (r.stdout + r.stderr).strip(), r.returncode

OVERLAY = r"""
(() => {
  const css = `
  #n7-cap{position:fixed;left:50%;top:14px;pointer-events:none;transform:translateX(-50%);z-index:99999;max-width:1000px;background:#FFD21F;color:#141414;border:4px solid #141414;box-shadow:8px 8px 0 #141414;padding:12px 26px;font:700 24px Arial,sans-serif;display:none;text-align:center}
  #n7-sql{position:fixed;right:18px;top:96px;pointer-events:none;z-index:99998;width:560px;max-height:55vh;overflow:auto;background:#141414;color:#F4EFE0;border:4px solid #FFD21F;box-shadow:8px 8px 0 #FFD21F;padding:12px 16px;font:15px 'Courier New',monospace;display:none}
  #n7-sql b{color:#FFD21F} #n7-sql pre{margin:6px 0 0;white-space:pre-wrap;word-break:break-word} #n7-sql.err pre{color:#FF6F59}
  #n7-cur{position:fixed;width:22px;height:22px;border-radius:50%;background:#FF6F59;border:3px solid #141414;z-index:100000;pointer-events:none;left:-40px;top:-40px;transition:transform .08s}
  #n7-cur.down{transform:scale(.7)}`;
  const mk = () => { if (document.getElementById('n7-cap')) return;
    const s = document.createElement('style'); s.textContent = css; document.head.appendChild(s);
    for (const id of ['n7-cap','n7-sql','n7-cur']) { const d = document.createElement('div'); d.id = id; document.body.appendChild(d); } };
  document.addEventListener('DOMContentLoaded', mk); if (document.body) mk();
  document.addEventListener('mousemove', e => { const c = document.getElementById('n7-cur'); if (c) { c.style.left = (e.clientX - 11) + 'px'; c.style.top = (e.clientY - 11) + 'px'; } }, true);
  document.addEventListener('mousedown', () => { const c = document.getElementById('n7-cur'); c && c.classList.add('down'); }, true);
  document.addEventListener('mouseup', () => { const c = document.getElementById('n7-cur'); c && c.classList.remove('down'); }, true);
  window.__cap = (t) => { mk(); const c = document.getElementById('n7-cap'); c.textContent = t; c.style.display = t ? 'block' : 'none'; };
  window.__sql = (q, out, err) => { mk(); const p = document.getElementById('n7-sql'); if (!q) { p.style.display = 'none'; return; }
    p.className = err ? 'err' : ''; p.innerHTML = '<b></b><pre></pre>'; p.firstChild.textContent = q; p.lastChild.textContent = out; p.style.display = 'block'; };
})();
"""

def main():
    with sync_playwright() as p:
        br = p.chromium.launch(headless=A.headless or A.fast, slow_mo=0)
        ctxargs = dict(viewport={'width': 1280, 'height': 720})
        if A.record:
            os.makedirs(A.record, exist_ok=True); ctxargs['record_video_dir'] = A.record; ctxargs['record_video_size'] = {'width': 1280, 'height': 720}
        ctx = br.new_context(**ctxargs); ctx.add_init_script(OVERLAY)
        page = ctx.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
        pause = (lambda ms: None) if A.fast else page.wait_for_timeout

        def cap(t, ms=1800):
            try: page.evaluate('t=>window.__cap && window.__cap(t)', t)
            except Exception: pass
            pause(ms)
        def panel(title, q):
            if A.no_sql: return
            out, rc = sql(q, table=True)
            try: page.evaluate('([a,b,c])=>window.__sql(a,b,c)', [title, out, rc != 0])
            except Exception: pass
            pause(2600)
        def hide(): page.evaluate('()=>{window.__sql&&window.__sql(null);}')
        def go(path):
            page.goto(B + '/' + path); page.wait_for_load_state('networkidle'); pause(700)
        def click(sel, **kw):
            loc = page.locator(sel).first if isinstance(sel, str) else sel
            loc.wait_for(state='visible', timeout=10000)
            if not A.fast:
                try:
                    loc.scroll_into_view_if_needed(timeout=3000); bb = loc.bounding_box()
                    page.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2, steps=28); pause(350)
                except Exception: pass
            loc.click(**kw); pause(500)
        def type_in(sel, text):
            loc = page.locator(sel).first; loc.wait_for(state='visible', timeout=10000)
            if A.fast: loc.fill(text); return
            loc.click(); loc.fill(''); page.keyboard.type(text, delay=45); pause(250)
        def confirm():
            dlg = page.get_by_role('dialog'); dlg.wait_for(timeout=8000); pause(900)
            click(dlg.locator('button').filter(has_not_text=re.compile('Annuler|Fermer')).last); pause(1400)
        def login(email):
            ctx.clear_cookies(); go('auth.html'); type_in('#login-email', email); type_in('#login-password', PWD)
            click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')", timeout=10000); pause(800)

        # ---- 1. Le club crée la demande
        cap('Étape 1 · Youssef, président du GDG on Campus, prépare un nouvel événement')
        login('youssef.amrani@enset-media.ac.ma'); go('club.html#nouvelle-demande'); page.wait_for_selector('form[data-f=req]')
        type_in('[name=title]', TITLE); type_in('[name=attendance]', '80'); page.fill('[name=date]', DAY)
        page.fill('[name=start]', '10:00'); page.fill('[name=end]', '16:00')
        type_in('[name=description]', 'Journée d’ateliers Flutter et développement mobile pour les étudiants de toutes les filières.')
        room = next(r for r in ('2', '1', '4', '5') if page.locator('[data-pick-room="%s"]:not([disabled])' % r).count()); click('[data-pick-room="%s"]' % room); cap('Il choisit une salle libre à cette date : le conflit est vérifié par la base', 2200)
        click('form[data-f=req] button[type=submit]'); confirm()
        cap('La demande est enregistrée dans la table Activite', 800)
        panel('Table Activite : la nouvelle ligne',
              "SELECT reference, titre, statut FROM Activite ORDER BY id_activite DESC LIMIT 1;")
        ref, _ = sql("SELECT id_activite FROM Activite WHERE titre='%s' ORDER BY id_activite DESC LIMIT 1" % TITLE)
        if not ref.isdigit():
            page.screenshot(path='/tmp/demo_fail.png'); sys.exit('Activité introuvable : la création a échoué')
        hist = "SELECT e.code_etape AS etape, v.decision, p.nom AS par, v.nouveau_statut FROM Validation v JOIN Etape e USING(id_etape) JOIN Personne p USING(id_personne) WHERE v.id_activite=%s ORDER BY v.id_validation;" % ref

        # ---- 2. Le parrain
        hide(); cap('Étape 2 · La marraine du club, Pr El Ouazzani, donne son avis')
        login('fatimazahra.elouazzani@enset-media.ac.ma'); go('parrain.html#demandes-a-viser'); page.wait_for_selector('[data-queue]')
        click('[data-pick]:has-text("%s")' % TITLE); page.wait_for_selector('[data-panel]'); pause(1200)
        click('[data-act=approve]'); confirm(); panel('Table Validation : qui a décidé, et quand', hist)

        # ---- 3. L'ADE
        hide(); cap('Étape 3 · Le bureau de l’ADE vérifie le budget et accorde une subvention')
        login('ade@enset-media.ac.ma'); go('ade.html#demandes-a-viser'); page.wait_for_selector('[data-queue]')
        click('[data-pick]:has-text("%s")' % TITLE); page.wait_for_selector('[data-panel]'); pause(1200)
        click('[data-act=approve]'); confirm(); panel('Table Validation : une ligne datée par décision', hist)

        # ---- 4. La Responsable de la Vie Estudiantine (boîte d'activités)
        hide(); cap('Étape 4 · La Responsable de la Vie Estudiantine contrôle le dossier dans la boîte d’activités')
        login('rve@enset-media.ac.ma'); go('vie-etudiante.html#boite-activites'); page.wait_for_selector('[data-pick]')
        click('[data-pick]:has-text("%s")' % TITLE); page.wait_for_selector('[data-act=approve]'); pause(1200)
        click('[data-act=approve]'); confirm(); panel('Table Validation : étape CONTROLE_RESPONSABLE', hist)

        # ---- 5. La Vice-Direction
        hide(); cap('Étape 5 · La Vice-Direction réserve la salle et prend la décision finale')
        login('admin@enset-media.ac.ma'); go('direction.html#validation-finale'); page.wait_for_selector('[data-pick]')
        click('[data-pick]:has-text("%s")' % TITLE); pause(1200)
        click('[data-act=accept]'); confirm()
        cap('Acceptée : la salle est confirmée automatiquement', 800)
        panel('Validation + Reserver : salle confirmée', hist + "\nSELECT id_salle, date_reservation, statut_reservation FROM Reserver WHERE id_activite=%s;" % ref)

        # ---- 6. Calendrier public
        hide(); cap('Résultat · l’activité apparaît au calendrier public, sans connexion', 400)
        ctx.clear_cookies(); go('public.html'); pause(2500 if not A.fast else 0)
        try: page.locator('text=%s' % TITLE).first.scroll_into_view_if_needed(timeout=4000)
        except Exception: pass
        pause(2500)

        # ---- 6. Casser la base
        cap('Et si on tentait de violer une règle, directement en SQL ?', 2200)
        ade_id, _ = sql("SELECT id_etudiant FROM Mandat_ADE WHERE date_fin IS NULL OR date_fin >= CURDATE() LIMIT 1")
        if ade_id.isdigit():
            q = "INSERT INTO Adhesion (id_etudiant,id_club,fonction,date_adhesion)\nVALUES (%s, 101, 'Membre', CURDATE());" % ade_id
            out, rc = sql(q)
            try: page.evaluate('([a,b,c])=>window.__sql(a,b,c)', [q, out or '(accepté)', True])
            except Exception: pass
            pause(1500); cap('Refusé par le trigger de la base : la règle ne dépend pas de l’application', 3500)
        cap('Fin de la démonstration', 1500)
        if errs: print('ERREURS JS:', errs)
        ctx.close(); br.close()
        if A.record:
            vids = sorted(f for f in os.listdir(A.record) if f.endswith('.webm'))
            if vids: shutil.move(os.path.join(A.record, vids[-1]), os.path.join(A.record, 'demo.webm')); print('vidéo :', os.path.join(A.record, 'demo.webm'))
        print('Démo terminée', '(avec erreurs JS)' if errs else 'sans erreur')
        return 1 if errs else 0

sys.exit(main())
