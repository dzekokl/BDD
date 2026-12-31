"""Page d'accueil : présentation de la plateforme, agenda, connexion ; aucune page « Portails » ni bouton Portails dans les espaces."""
from playwright.sync_api import sync_playwright
import os
B = os.environ.get('N7_BASE', 'http://127.0.0.1:8319')
with sync_playwright() as p:
    br = p.chromium.launch(); c = br.new_context(viewport={'width': 1280, 'height': 900}); pg = c.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/'); pg.wait_for_selector('#home-next li')
    t = pg.inner_text('body')
    assert 'Portails' not in t and 'PORTAILS' not in t, 'La page d’accueil ne doit plus être une page de portails'
    for w in ('Se connecter', 'Le parcours d\'une activité', 'Responsable', 'Vice-Direction', 'Agenda public'):
        assert w in t, w
    assert pg.locator('a[href="./auth.html"]').count() >= 2
    pg.wait_for_function("document.querySelector('#home-next li') && !document.querySelector('#home-next li').textContent.includes('Chargement')")
    # connexion directe vers le bon espace, sans page intermédiaire
    pg.click('a[href="./auth.html"] >> nth=0'); pg.wait_for_selector('#login-email')
    pg.fill('#login-email', 'rve@enset-media.ac.ma'); pg.fill('#login-password', 'Demo@2026'); pg.click('#login-form button[type=submit]')
    pg.wait_for_function("!location.pathname.endsWith('auth.html')", timeout=10000)
    assert pg.url.endswith('direction.html') or pg.url.endswith('vie-etudiante.html'), pg.url
    pg.wait_for_timeout(800)
    assert 'Portails' not in pg.inner_text('body'), 'Bouton Portails encore présent dans l’espace'
    assert not errs, errs
    print('OK landing', pg.url)
