"""Archives & rapports de la Responsable VE : vue d'ensemble, filtres (dans l'adresse), statistiques, exports CSV/PDF."""
from playwright.sync_api import sync_playwright
import os
B = os.environ.get('N7_BASE', 'http://127.0.0.1:8319')
with sync_playwright() as p:
    br = p.chromium.launch()
    c = br.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True); page = c.new_page(); errs = []
    page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B + '/auth.html'); page.fill('#login-email', 'rve@enset-media.ac.ma'); page.fill('#login-password', 'Demo@2026')
    page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')")
    def go(q=''):
        page.goto(B + '/vie-etudiante.html#historique-archives' + q); page.wait_for_selector('[data-filters]'); page.wait_for_timeout(500)
    def rows(): return page.locator('[data-list] tbody tr').count()
    go()
    assert 'Archives & rapports' in page.inner_text('main h1'), page.inner_text('main h1')
    nav = page.locator('a[data-spa-nav=historique-archives]').first.inner_text(); assert 'Archives' in nav, nav
    # vue d'ensemble : tous les dossiers hors brouillon, y compris ceux qui ne sont pas encore passés par la Responsable
    txt = page.inner_text('main')
    assert 'Synthèse par club' in txt and 'Dossiers par mois' in txt and 'Issue des dossiers' in txt and 'taux d\'acceptation' in txt, txt[:400]
    all_rows = page.inner_text('[data-list]')
    assert 'Atelier Arduino' in all_rows, 'l\'archive montre aussi les dossiers encore en cours de validation'
    n_all = int(page.inner_text('span:has-text("dossier(s)")').split()[0]); assert n_all == 12, n_all
    # issue « Refusées » dans l'adresse
    go('?s=refused'); assert rows() == 4, rows()
    body = page.inner_text('main'); assert 'refus par étape' in body.lower() and 'par Vice-Direction' in body and 'par Secrétariat général' in body, body[:300]
    go('?s=accepted'); assert rows() == 3, rows()
    go('?y=2019-2020'); assert rows() == 12 and 'Mandat 2026-2027' in page.inner_text('[data-filters]'), 'mandat inconnu : retour au mandat en cours'
    page.fill('[data-q]', 'zzzz'); page.wait_for_timeout(200); assert 'Aucun dossier ne correspond' in page.inner_text('[data-list]')
    # filtre par combo : l'adresse est mise à jour et le filtre se rappelle après rechargement
    go()
    page.click('.n7-combo[data-name=s] [data-combo-trigger]'); page.click('.n7-combo[data-name=s] li[data-v=refused]'); page.wait_for_timeout(600)
    assert 's=refused' in page.url, page.url; assert rows() == 4
    page.reload(); page.wait_for_selector('[data-filters]'); page.wait_for_timeout(400); assert rows() == 4
    # mois : dans un mandat
    go('?y=all&s=done'); assert 'Tous les mandats' in page.inner_text('[data-filters]')
    # exports qui suivent les filtres
    go('?s=refused')
    with page.expect_download() as d: page.click('[data-act=csv]')
    path = d.value.path(); raw = open(path, 'rb').read().decode('utf-8-sig'); lines = [l for l in raw.split('\r\n') if l]
    assert lines[0].startswith('Référence;Date;') and len(lines) == 5 and 'Motif de refus' in lines[0], lines[:2]
    assert d.value.suggested_filename.startswith('archives-annuel-') and d.value.suggested_filename.endswith('.csv'), d.value.suggested_filename
    with page.expect_download(timeout=30000) as d2: page.click('[data-act=pdf]')
    f = d2.value; assert f.suggested_filename.startswith('rapport-annuel-') and f.suggested_filename.endswith('.pdf'), f.suggested_filename
    assert open(f.path(), 'rb').read(5) == b'%PDF-'
    # Excel : un classeur avec synthèse, activités et un onglet par club ; rapport d'un seul club depuis la synthèse
    go()
    with page.expect_download(timeout=30000) as dx: page.click('[data-act=xlsx]')
    assert dx.value.suggested_filename.endswith('.xlsx'); assert open(dx.value.path(), 'rb').read(2) == b'PK'
    with page.expect_download(timeout=30000) as dc: page.click('[data-list] ~ *, [data-act=clubpdf]')
    assert dc.value.suggested_filename.startswith('rapport-annuel-Club-') and dc.value.suggested_filename.endswith('.pdf'), dc.value.suggested_filename
    # ouverture du dossier et du bilan depuis l'archive
    go('?s=done'); page.click('[data-list] [data-act=bilan]'); page.wait_for_selector('text=Participants'); assert 'details-bilan-activite' in page.url
    go('?s=refused'); page.click('[data-list] [data-act=open]'); page.wait_for_selector('[data-status-banner]'); assert 'refus' in page.inner_text('[data-status-banner]').lower()
    # la boîte d'activités reste limitée aux dossiers acceptés par la Vice-Direction
    page.goto(B + '/vie-etudiante.html#boite-activites?t=all'); page.wait_for_selector('[data-pick]'); page.wait_for_timeout(400)
    assert page.locator('[data-pick]:has-text("Atelier Arduino")').count() == 0
    # le président du club a son propre rapport (son club uniquement)
    c2 = br.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True); pg = c2.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/auth.html'); pg.fill('#login-email', 'y.bennani@enset-media.ac.ma'); pg.fill('#login-password', 'Demo@2026')
    pg.click('#login-form button[type=submit]'); pg.wait_for_function("!location.pathname.endsWith('auth.html')")
    pg.goto(B + '/club.html#rapport-club'); pg.wait_for_selector('[data-filters]'); pg.wait_for_timeout(500)
    assert 'Rapport du club' in pg.inner_text('main h1')
    assert pg.locator('a[data-spa-nav=rapport-club]').count() >= 1
    txt = pg.inner_text('main'); assert 'Dossiers par mois' in txt or 'Issue des dossiers' in txt, txt[:300]
    with pg.expect_download(timeout=30000) as e1: pg.click('[data-act=pdf]')
    assert e1.value.suggested_filename.startswith('rapport-annuel-') and e1.value.suggested_filename.endswith('.pdf')
    with pg.expect_download(timeout=30000) as e2: pg.click('[data-act=xlsx]')
    assert e2.value.suggested_filename.endswith('.xlsx')
    with pg.expect_download(timeout=30000) as e3: pg.click('[data-act=csv]')
    body = open(e3.value.path(), 'rb').read().decode('utf-8-sig'); clubs_col = {l.split(';')[5] for l in body.split('\r\n')[1:] if l}
    assert clubs_col and all('Robotique' in x for x in clubs_col), clubs_col
    print('ERR', errs); assert not errs; br.close()
