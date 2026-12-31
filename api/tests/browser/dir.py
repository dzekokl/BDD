from playwright.sync_api import sync_playwright
import subprocess
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8319')
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
def login(br,u):
    c=br.new_context(viewport={'width':1280,'height':900}); page=c.new_page(); errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B+'/auth.html'); page.fill('#login-email',u); page.fill('#login-password','Demo@2026'); page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')"); return page,errs
with sync_playwright() as p:
    br=p.chromium.launch()
    # L'événement ADE n°13 passe d'abord par la boîte d'activités de la Responsable de la Vie Estudiantine
    rv,er=login(br,'rve@enset-media.ac.ma'); rv.goto(B+'/vie-etudiante.html#boite-activites'); rv.wait_for_selector('[data-pick]')
    rv.click('[data-pick]:has-text("Journée d’intégration")'); rv.wait_for_selector('[data-act=approve]'); rv.click('[data-act=approve]')
    rv.get_by_role('dialog').get_by_role('button', name='Valider et transmettre').click(); rv.wait_for_timeout(1500)
    print('after rve', sql("select id_activite,statut from Activite where id_activite=13")); assert 'EN_ATTENTE_ADMINISTRATION' in sql("select statut from Activite where id_activite=13")
    a,ea=login(br,'admin@enset-media.ac.ma'); print(a.url)
    a.goto(B+'/direction.html#validation-finale'); a.wait_for_selector('main h1, main h2'); a.wait_for_timeout(800)
    print('queue', a.locator('[data-pick]').count(), a.inner_text('main')[:300].replace('\n',' | '))
    a.click('[data-act=accept]'); a.get_by_role('dialog').get_by_role('button', name='Accepter').click(); a.wait_for_timeout(1500)
    print('after admin', sql("select id_activite,statut from Activite where id_activite=13"))
    # rooms panel
    a.goto(B+'/direction.html#salles-reservations'); a.wait_for_timeout(1000)
    print('rooms pending buttons', a.locator('[data-act=rconfirm]').count(), 'block btn', a.locator('[data-act=block]').count())
    before=sql("select id_activite,id_salle,date_reservation,heure_debut_res,statut_reservation from Reserver where statut_reservation='EN_ATTENTE' limit 3"); print(before)
    if a.locator('[data-act=rconfirm]').count():
        a.locator('[data-act=rconfirm]').first.click(); a.wait_for_timeout(1500)
        print('after confirm', sql("select count(*) from Reserver where statut_reservation='EN_ATTENTE'"))
    s,es=login(br,'sg@enset-media.ac.ma')
    s.goto(B+'/direction.html#logistique-achats'); s.wait_for_timeout(1000)
    print('sg', s.inner_text('main')[:300].replace('\n',' | '))
    s.locator('[data-act=ok]').first.click(); s.wait_for_timeout(1800)
    print('after sg', sql("select id_activite,statut from Activite where id_activite=13"), sql("select statut_reservation from Reserver where id_activite=13"))
    print('ERR', ea, es); br.close()
