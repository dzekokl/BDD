"""Bandeau d'état de la vue détaillée et ordre du circuit affiché (ADE -> Vice-Direction -> Responsable VE -> SG)."""
from playwright.sync_api import sync_playwright
import os
B = os.environ.get('N7_BASE', 'http://127.0.0.1:8319')
def login(br, u):
    c = br.new_context(viewport={'width': 1280, 'height': 900}); page = c.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B + '/auth.html'); page.fill('#login-email', u); page.fill('#login-password', 'Demo@2026')
    page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')")
    return page, errs
def banner(page, home, ref):
    page.goto(B + home + '#activite-detail?ref=' + ref); page.wait_for_selector('[data-status-banner]'); page.wait_for_timeout(400)
    return page.inner_text('[data-status-banner]'), page.inner_text('main')
with sync_playwright() as p:
    br = p.chromium.launch()
    club, e1 = login(br, 'y.bennani@enset-media.ac.ma')
    bn, main = banner(club, '/club.html', 'ACT-2026-002')
    assert 'Acceptée' in bn or 'acceptée' in bn, bn
    bn, _ = banner(club, '/club.html', 'ACT-2026-009')
    assert 'refus' in bn.lower(), bn
    rve, e2 = login(br, 'rve@enset-media.ac.ma')
    bn, main = banner(rve, '/vie-etudiante.html', 'ACT-2026-007')
    assert 'Responsable de la Vie Estudiantine' in bn and 'décision finale' in bn, bn
    assert 'Dernière décision' in bn, bn
    i = main.index('Vice-Direction (matériel et salles)'); j = main.index('Responsable Vie Estudiantine (décision)'); k = main.index('Secrétariat général (logistique)')
    assert i < j < k, 'ordre du circuit'
    ade, e3 = login(br, 'ade@enset-media.ac.ma')
    bn, main = banner(ade, '/ade.html', 'ACT-2026-013')
    assert 'Secrétariat général' in bn, bn
    assert 'Marraine' not in main.split('Circuit de validation')[1], 'un événement ADE ne passe ni par les parrains ni par la vérification ADE'
    print('ERR', e1, e2, e3); assert not (e1 or e2 or e3); br.close()
