"""Retours de relecture : SG (entrée propre + rapport logistique), ADE (fiches confirmées complètes), parrain (derniers dossiers du plus récent au plus ancien)."""
from playwright.sync_api import sync_playwright
import subprocess, os
B = os.environ.get('N7_BASE', 'http://127.0.0.1:8080')
def sql(q): return subprocess.run(['mysql', '-uroot', '-N', '--default-character-set=utf8mb4', 'n7sl', '-e', q], capture_output=True, text=True).stdout.strip()
def login(br, u):
    c = br.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True); page = c.new_page(); errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B + '/auth.html'); page.fill('#login-email', u); page.fill('#login-password', 'Demo@2026'); page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')"); return page, errs
with sync_playwright() as p:
    br = p.chromium.launch(); allerr = []
    # --- SG
    s, e = login(br, 'sg@enset-media.ac.ma'); allerr += e
    s.goto(B + '/direction.html#validation-finale'); s.wait_for_timeout(1200)
    assert 'logistique-achats' in s.url, s.url
    assert 'Logistique & achats' in s.inner_text('main h1'), s.inner_text('main h1')
    assert not s.locator('aside a[data-spa-nav=validation-finale]:visible, nav a[data-spa-nav=validation-finale]:visible').count(), 'pas de file Validation pour le SG'
    assert s.locator('a[data-spa-nav=rapport-logistique]').count() >= 1 and s.locator('a[data-spa-nav=bilans-rapports]').count() == 0
    s.goto(B + '/direction.html#rapport-logistique'); s.wait_for_selector('[data-filters]'); s.wait_for_timeout(600)
    assert 'Rapport logistique' in s.inner_text('main h1')
    body = s.inner_text('main'); assert 'Dossiers avec logistique' in body and 'Éléments demandés' in body and 'Décisions du SG' in body.replace('DÉCISIONS DU SG', 'Décisions du SG') or 'décisions du sg' in body.lower(), body[:400]
    n = s.locator('[data-list] tbody tr').count(); assert n >= 1, n
    with s.expect_download(timeout=30000) as d1: s.click('[data-act=pdf]')
    assert d1.value.suggested_filename.startswith('rapport-logistique-annuel') and open(d1.value.path(), 'rb').read(5) == b'%PDF-'
    with s.expect_download(timeout=30000) as d2: s.click('[data-act=xlsx]')
    assert d2.value.suggested_filename.endswith('.xlsx')
    with s.expect_download(timeout=30000) as d3: s.click('[data-act=csv]')
    raw = open(d3.value.path(), 'rb').read().decode('utf-8-sig'); assert raw.startswith('Référence;Date;Activité;'), raw[:80]
    s.goto(B + '/direction.html#rapport-logistique?s=todo'); s.wait_for_selector('[data-filters]'); s.wait_for_timeout(500)
    assert s.locator('[data-list] tbody tr').count() >= 1 and 'À viser' in s.inner_text('[data-list]')
    # --- ADE : la fiche d'un dossier déjà passé à la Responsable VE reste disponible à l'impression
    a, e = login(br, 'ade@enset-media.ac.ma'); allerr += e
    a.goto(B + '/ade.html#demandes-a-viser'); a.wait_for_timeout(1500)
    sec = a.locator('section:has(h2:has-text("Fiches confirmées par l")) ')
    txt = sec.inner_text(); assert 'Gala annuel ENSET' in txt, txt[:300]
    assert sec.locator('[data-print]').count() >= 6, sec.locator('[data-print]').count()
    # --- Parrain : derniers dossiers du plus récent au plus ancien
    pr, e = login(br, 's.elamrani@enset-media.ac.ma'); allerr += e
    pr.goto(B + '/parrain.html#mes-clubs'); pr.wait_for_timeout(1200)
    titles = pr.locator('h3:has-text("Derniers dossiers") + ul li span:first-child').all_inner_texts()
    assert len(titles) >= 2, titles
    dates = [sql("select date_soumission from Activite where titre='%s' limit 1" % t.replace("'", "\\'")) for t in titles]
    assert dates == sorted(dates, reverse=True), (titles, dates)
    print('ERR', allerr); assert not allerr; br.close()
