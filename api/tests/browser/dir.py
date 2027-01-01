from playwright.sync_api import sync_playwright
import subprocess
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8319')
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
def login(br,u):
    c=br.new_context(viewport={'width':1280,'height':900}); page=c.new_page(); errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B+'/auth.html'); page.fill('#login-email',u); page.fill('#login-password','Demo@2026'); page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')"); return page,errs
with sync_playwright() as p:
    br=p.chromium.launch()
    # Circuit : ADE -> Vice-Direction (matériel + salles) -> Responsable VE -> SG (si logistique)
    a,ea=login(br,'admin@enset-media.ac.ma'); print(a.url)
    a.goto(B+'/direction.html#validation-finale'); a.wait_for_selector('[data-pick]'); a.wait_for_timeout(500)
    a.click('[data-pick]:has-text("Soirée culturelle")'); a.wait_for_selector('[data-dneed]')
    assert a.locator('[data-dneed]').count() == 3, 'matériel du dossier listé'
    a.locator('[data-dneed]').first.uncheck()
    a.click('[data-act=accept]'); a.get_by_role('dialog').get_by_role('button', name='Accepter').click(); a.wait_for_timeout(1500)
    print('after admin', sql("select statut from Activite where id_activite=5"), sql("select approuve_admin from Besoin_activite where id_activite=5 order by id_besoin"))
    assert 'EN_ATTENTE_RESPONSABLE' in sql("select statut from Activite where id_activite=5")
    assert sorted(sql("select approuve_admin from Besoin_activite where id_activite=5").split()) == ['0', '1', '1']
    rv,er=login(br,'rve@enset-media.ac.ma'); rv.goto(B+'/vie-etudiante.html#boite-activites'); rv.wait_for_selector('[data-pick]')
    assert rv.locator('[data-pick]:has-text("Atelier Arduino")').count() == 0, 'la RVE ne voit pas les dossiers pas encore acceptés par la Vice-Direction'
    assert rv.locator('[data-pick]:has-text("Conférence Cybersécurité")').count() == 0
    rv.click('[data-pick]:has-text("Soirée culturelle")'); rv.wait_for_selector('[data-act=approve]'); rv.click('[data-act=approve]')
    rv.get_by_role('dialog').get_by_role('button', name='Accepter').click(); rv.wait_for_timeout(1500)
    print('after rve (sans logistique)', sql("select statut from Activite where id_activite=5")); assert 'ACCEPTEE' in sql("select statut from Activite where id_activite=5")
    rv.goto(B+'/vie-etudiante.html#boite-activites'); rv.wait_for_selector('[data-pick]')
    rv.click('[data-pick]:has-text("Gala annuel")'); rv.wait_for_selector('[data-act=approve]')
    assert 'envoyer au SG' in rv.inner_text('[data-act=approve]'), 'bouton explicite vers le SG'
    rv.click('[data-act=approve]'); rv.get_by_role('dialog').get_by_role('button', name='Accepter').click(); rv.wait_for_timeout(1500)
    print('after rve (logistique)', sql("select statut from Activite where id_activite=7")); assert 'EN_ATTENTE_SG' in sql("select statut from Activite where id_activite=7")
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
    s.locator('[data-act=ok]').first.click(); s.wait_for_timeout(1800)
    print('after sg', sql("select id_activite,statut from Activite where id_activite in (7,13)"))
    assert sql("select count(*) from Activite where id_activite in (7,13) and statut='ACCEPTEE'") == '2'
    print('ERR', ea, es); br.close()
