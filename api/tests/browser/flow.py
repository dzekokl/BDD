from playwright.sync_api import sync_playwright
import subprocess, datetime
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8080')
def login(page, email):
    page.goto(B+'/auth.html'); page.fill('#login-email', email); page.fill('#login-password','Demo@2026')
    page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')", timeout=8000)
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
day=(datetime.date.today()+datetime.timedelta(days=50)).isoformat()
with sync_playwright() as p:
    br=p.chromium.launch(); page=br.new_context(viewport={'width':1280,'height':900}).new_page()
    errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.on('request', lambda r: print('REQ', r.post_data[300:]) if 'activites.php' in r.url and r.post_data else None)
    login(page,'y.bennani@enset-media.ac.ma'); page.wait_for_selector('[data-dossiers]')
    # --- draft then submit
    page.goto(B+'/club.html#nouvelle-demande'); page.wait_for_selector('form[data-f=req]')
    page.fill('[name=title]','Atelier robotique test UI'); page.fill('[name=attendance]','30'); page.fill('[name=date]',day)
    page.fill('[name=start]','14:00'); page.fill('[name=end]','16:00'); page.fill('[name=description]','Atelier de robotique pour les nouveaux membres du club.')
    page.evaluate("(()=>{const o=N7SL.bookings.conflicts;N7SL.bookings.conflicts=function(...a){const r=o.apply(this,a);if(a[0]==='3')console.log('CONF',JSON.stringify(a),JSON.stringify(r));return r;}})()"); page.on('console', lambda m: print('C', m.text[:300]) if m.text.startswith('CONF') else None); print('PRE', page.evaluate("JSON.stringify({d:document.querySelector('[name=date]').value,s:document.querySelector('[name=start]').value,e:document.querySelector('[name=end]').value,a:document.querySelector('[name=attendance]').value,t:document.querySelectorAll('[data-rooms] button').length, ex:location.hash})")); page.click('.n7-combo[data-name=roomWishId] [data-combo-trigger]'); page.click('.n7-combo[data-name=roomWishId] li[data-v="3"]'); page.wait_for_timeout(300); print('V1', page.input_value('[name=roomWishId]')); page.click('[data-rc=LOGISTIQUE] [data-combo-trigger]'); page.click('[data-rc=LOGISTIQUE] li[data-v]:not([data-v=""])'); page.click('[data-radd=LOGISTIQUE]'); print('V2', page.input_value('[name=roomWishId]')); page.fill('[name=logiDetail]','Rallonges et sonorisation'); print('V3', page.input_value('[name=roomWishId]'), page.evaluate("Array.from(document.querySelectorAll('[data-rooms] button')).map(b=>b.dataset.pickRoom+(b.disabled?'X':''))"))
    page.click('[data-act=draft]'); page.wait_for_selector('[data-dossiers]'); page.wait_for_timeout(500)
    print('draft rows:', sql("SELECT id_activite,reference,statut,logistique_requise,logistique_detail FROM Activite WHERE titre LIKE 'Atelier robotique test UI'"), sql("SELECT id_salle,statut_reservation FROM Reserver WHERE id_activite=(SELECT MAX(id_activite) FROM Activite)"))
    card=page.locator('[data-dossiers] article', has_text='Atelier robotique test UI'); print('card shown:', card.count(), card.first.inner_text().replace('\n',' ')[:120])
    card.first.locator('[data-act=submit]').click(); page.get_by_role('button', name='Transmettre', exact=True).click()
    page.wait_for_timeout(1200)
    print('BODY', page.evaluate("Array.from(document.querySelectorAll('[class*=toast],[role=status]')).map(e=>e.innerText).join('|')"))
    print('after submit:', sql("SELECT statut FROM Activite WHERE titre LIKE 'Atelier robotique test UI'"))
    print('card status text:', page.locator('[data-dossiers] article', has_text='Atelier robotique test UI').first.inner_text().replace('\n',' ')[:160])
    # direct submit of a second one
    page.goto(B+'/club.html#nouvelle-demande'); page.wait_for_selector('form[data-f=req]')
    page.fill('[name=title]','Conference directe test UI'); page.fill('[name=attendance]','40'); page.fill('[name=date]',day)
    page.fill('[name=start]','10:00'); page.fill('[name=end]','12:00'); page.fill('[name=description]','Conférence soumise directement au parrain.'); page.click('.n7-combo[data-name=roomWishId] [data-combo-trigger]'); page.click('.n7-combo[data-name=roomWishId] li[data-v="5"]')
    page.click('form[data-f=req] button[type=submit]'); page.get_by_role('button', name='Confirmer et transmettre').click()
    page.wait_for_timeout(1200); print('direct:', sql("SELECT statut FROM Activite WHERE titre='Conference directe test UI'"))
    # delete: create third draft and delete
    page.goto(B+'/club.html#nouvelle-demande'); page.wait_for_selector('form[data-f=req]'); page.fill('[name=title]','Brouillon a supprimer'); page.fill('[name=date]',day); page.click('[data-act=draft]'); page.wait_for_selector('[data-dossiers]'); page.wait_for_timeout(800)
    page.locator('[data-dossiers] article', has_text='Brouillon a supprimer').first.locator('[data-act=del]').click(); page.get_by_role('dialog').get_by_role('button', name='Supprimer').click(); page.wait_for_timeout(1000)
    print('deleted:', sql("SELECT COUNT(*) FROM Activite WHERE titre='Brouillon a supprimer'"))
    page.screenshot(path='/tmp/club2.png')
    # logout, parrain
    page.context.clear_cookies()
    login(page,'s.elamrani@enset-media.ac.ma'); page.wait_for_timeout(800); print('parrain url', page.url)
    page.goto(B+'/parrain.html#demandes-a-viser'); page.wait_for_selector('[data-queue]')
    print('inbox:', page.locator('[data-queue] [data-it]').count(), page.locator('[data-queue]').inner_text().replace('\n',' ')[:200])
    page.click('[data-pick]:has-text("Conference directe test UI")') if page.locator('[data-pick]:has-text("Conference directe")').count() else None
    page.wait_for_selector('[data-panel]'); print('panel:', page.locator('[data-panel] h2, [data-panel] h3').first.inner_text())
    page.click('[data-act=approve]'); page.get_by_role('button', name='Confirmer et transmettre').click(); page.wait_for_timeout(1200)
    print('after parrain:', sql("SELECT titre,statut FROM Activite WHERE titre LIKE '%test UI'"))
    # refuse the other
    if page.locator('[data-pick]').count():
        page.click('[data-pick]').__class__
    page.fill('#avis','Pas assez de details fournis.') if page.locator('#avis').count() else None
    if page.locator('[data-act=refuse]').count():
        page.click('[data-act=refuse]'); page.get_by_role('button', name='Refuser', exact=True).last.click(); page.wait_for_timeout(1200)
    print('final:', sql("SELECT titre,statut FROM Activite WHERE titre LIKE '%test UI'"), sql("SELECT decision,motif_refus,nouveau_statut FROM Validation ORDER BY id_validation DESC LIMIT 2"))
    print('ERR', [e for e in errs])
    br.close()
