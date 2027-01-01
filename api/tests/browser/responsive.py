"""Mise en page adaptative : aucun débordement horizontal de la page à 375/768/1024/1280/1366 px."""
from playwright.sync_api import sync_playwright
import os
B = os.environ.get('N7_BASE', 'http://127.0.0.1:8080')
CASES = [('y.bennani@enset-media.ac.ma', 'club.html', ['mon-club', 'nouvelle-demande', 'agenda-global', 'bilans-presences', 'bureau-club']),
         ('rve@enset-media.ac.ma', 'vie-etudiante.html', ['boite-activites', 'historique-archives', 'registre-etudiants']),
         ('ade@enset-media.ac.ma', 'ade.html', ['demandes-a-viser'])]
bad = []
with sync_playwright() as p:
    br = p.chromium.launch()
    for user, page_, views in CASES:
        for w in (375, 768, 1024, 1280, 1366):
            c = br.new_context(viewport={'width': w, 'height': 800}); pg = c.new_page()
            pg.goto(B + '/auth.html'); pg.fill('#login-email', user); pg.fill('#login-password', 'Demo@2026'); pg.click('#login-form button[type=submit]')
            pg.wait_for_function("!location.pathname.endsWith('auth.html')")
            for v in views:
                pg.goto(B + '/' + page_ + '#' + v); pg.wait_for_timeout(900)
                o = pg.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")
                if o > 1: bad.append((page_, v, w, o))
            c.close()
    br.close()
print('DEBORDEMENTS', bad); assert not bad
