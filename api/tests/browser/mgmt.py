from playwright.sync_api import sync_playwright
import subprocess
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8319')
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
def login(br,u,page_):
    c=br.new_context(viewport={'width':1280,'height':900}); page=c.new_page(); errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B+'/auth.html'); page.fill('#login-email',u); page.fill('#login-password','Demo@2026'); page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')")
    page.goto(B+'/'+page_); page.wait_for_timeout(900); return page,errs
J=lambda page,code: page.evaluate("async()=>{const r="+code+";return JSON.stringify(r)}")
with sync_playwright() as p:
    br=p.chromium.launch()
    v,e1=login(br,'rve@enset-media.ac.ma','vie-etudiante.html#budget-ade')
    print('create', J(v,"await N7SL.budget.create({year:'2027-2028',semester:'S1',amount:80000,from:'2027-09-01',to:'2028-01-31'},{})"))
    print('overlap', J(v,"await N7SL.budget.create({year:'2026-2027',semester:'S2',amount:1,from:'2027-03-01',to:'2027-04-01'},{})"))
    print(sql("select annee_universitaire,semestre,montant from Budget_ADE"))
    print('lower than engaged', J(v,"await N7SL.budget.update(N7SL.budget.list().find(b=>b.year==='2026-2027'&&b.semester==='S1').id,{amount:1000},{})"))
    print('update', J(v,"await N7SL.budget.update(N7SL.budget.list().find(b=>b.year==='2027-2028').id,{amount:90000},{})"))
    print('delete S1 (engaged)', J(v,"await N7SL.budget.remove(N7SL.budget.list().find(b=>b.year==='2026-2027'&&b.semester==='S1').id,{})"))
    print('delete S2', J(v,"await N7SL.budget.remove(N7SL.budget.list().find(b=>b.year==='2027-2028').id,{})"))
    print('forbidden room for RVE', J(v,"await N7SL.api.call('gestion_salles.php',{body:{action:'creer',nom_salle:'X',capacite:5}})"))
    v.goto(B+'/vie-etudiante.html#journal-audit'); v.wait_for_timeout(900); print('journal', v.inner_text('main')[:260].replace('\n',' | '))
    a,e2=login(br,'admin@enset-media.ac.ma','direction.html#salles-reservations')
    print('room create', J(a,"await N7SL.rooms.create({name:'Salle Test 9',type:'td',capacity:30,building:'B',equipment:'Projecteur',available:true},{})"))
    rid="N7SL.rooms.list().find(r=>r.name==='Salle Test 9').id"
    print('room update', J(a,"await N7SL.rooms.update("+rid+",{capacity:45},{})"))
    print('room w/ bookings unavailable', J(a,"await N7SL.rooms.update('1',{available:false},{})"))
    print(sql("select nom_salle,capacite,disponible from Salle where nom_salle like 'Salle Test%'"))
    c,e3=login(br,'y.bennani@enset-media.ac.ma','club.html#tableau-de-bord')
    print('unread before', sql("select count(*) from Notification where lu=0 and id_personne=(select id_personne from Personne where email='y.bennani@enset-media.ac.ma')"))
    print('markRead', J(c,"await N7SL.notifications.markRead({}, null)"))
    print('unread after', sql("select count(*) from Notification where lu=0 and id_personne=(select id_personne from Personne where email='y.bennani@enset-media.ac.ma')"))
    print('audit', sql("select action,cible from Journal_audit"))
    print('ERR',e1,e2,e3); br.close()
