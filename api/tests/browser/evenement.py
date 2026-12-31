"""Fiche publique d'un événement (prix, bilan), liens depuis l'agenda public, agenda global dans les espaces club et parrain."""
from playwright.sync_api import sync_playwright
import os, json, urllib.request, urllib.error
B = os.environ.get('N7_BASE', 'http://127.0.0.1:8319')
def api(path):
    try: return json.load(urllib.request.urlopen(B + path))
    except urllib.error.HTTPError as e: return {'ok': False, 'status': e.code, **json.load(e)}
with sync_playwright() as p:
    br = p.chromium.launch(); errs = []
    # --- API : jamais de champ interne
    d = api('/api/public/evenement_public.php?ref=ACT-2026-001')['evenement']
    for k in ('budget_prevu', 'subvention_accordee', 'logistique_detail', 'materiel_ade'): assert k not in d, k
    assert d['prix'] and all('montant' not in x for x in d['prix']), 'les montants des prix ne sont pas publics'
    assert d['bilan'] and d['etat'] == 'realisee'
    assert api('/api/public/evenement_public.php?ref=ACT-2026-003').get('status') == 404, 'activité en cours de validation : non publique'
    assert api('/api/public/evenement_public.php?ref=abc').get('status') == 400
    # --- page publique : liste -> fiche
    pg = br.new_context(viewport={'width': 1280, 'height': 900}).new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(B + '/public.html#realisees'); pg.wait_for_selector('a[href*="evenement.html?ref="]')
    assert 'Voir le détail' in pg.inner_text('main')
    pg.goto(B + '/public.html'); pg.wait_for_selector('a[href*="evenement.html?ref="]')
    pg.goto(B + '/evenement.html?ref=ACT-2026-001'); pg.wait_for_selector('h1')
    t = pg.inner_text('main')
    for w in ('Journée Portes Ouvertes Robotique', 'Club Robotique ENSET', 'Prix décernés', 'Meilleur stand', 'Lauréat', 'Bilan', 'Participants', 'Ajouter à mon agenda'):
        assert w.lower() in t.lower(), w
    assert 'MAD' not in t, 'aucun montant sur la fiche publique'
    pg.goto(B + '/evenement.html?ref=ACT-2026-003'); pg.wait_for_selector('h1'); assert 'introuvable' in pg.inner_text('main').lower()
    # --- agenda global dans les espaces
    for who, page in (('y.bennani@enset-media.ac.ma', 'club.html'), ('s.elamrani@enset-media.ac.ma', 'parrain.html')):
        c = br.new_context(viewport={'width': 1280, 'height': 900}); q = c.new_page(); q.on('pageerror', lambda e: errs.append(str(e)))
        q.goto(B + '/auth.html'); q.fill('#login-email', who); q.fill('#login-password', 'Demo@2026'); q.click('#login-form button[type=submit]')
        q.wait_for_function("!location.pathname.endsWith('auth.html')"); q.goto(B + '/' + page + '#agenda-global'); q.wait_for_selector('#ag-list a, #ag-list p', timeout=8000); q.wait_for_timeout(600)
        txt = q.inner_text('#ag-list'); assert 'Chargement' not in txt, txt[:200]
        assert q.locator('#ag-list a[href*="evenement.html"]').count() >= 1, (who, txt[:200])
        q.click('[data-ag=passe]'); q.wait_for_timeout(800); assert q.locator('#ag-list a').count() >= 1
    assert not errs, errs
    print('OK evenement')
