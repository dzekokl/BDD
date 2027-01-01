from playwright.sync_api import sync_playwright
import subprocess
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8080')
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
def login(br,u,pg):
    c=br.new_context(viewport={'width':1280,'height':900}); page=c.new_page(); errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B+'/auth.html'); page.fill('#login-email',u); page.fill('#login-password','Demo@2026'); page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')")
    page.goto(B+'/'+pg); page.wait_for_timeout(900); return page,errs
J=lambda page,code: page.evaluate("async()=>{const r="+code+";return JSON.stringify(r)}")
with sync_playwright() as p:
    br=p.chromium.launch()
    v,e1=login(br,'rve@enset-media.ac.ma','vie-etudiante.html#registre-etudiants')
    print('students in registry', J(v,"N7SL.students.list().length"), sql("select count(*) from Etudiant"))
    print('create', J(v,"await N7SL.students.create({cne:'R131000001',name:'Salma Alaoui',email:'s.alaoui@enset-media.ac.ma',filiere:'Génie Informatique',niveau:'2ᵉ année',phone:'0600000000'},{})")[:200])
    print('dup cne', J(v,"await N7SL.students.create({cne:'R131000001',name:'Autre Nom',email:'x@enset-media.ac.ma'},{})"))
    print('bad cne', J(v,"await N7SL.students.create({cne:'12',name:'Autre Nom',email:'x@enset-media.ac.ma'},{})"))
    print('update', J(v,"await N7SL.students.update(N7SL.students.byCne('R131000001').id,{niveau:'3ᵉ année',name:'Salma Alaoui-Idrissi'},{})"))
    print(sql("select p.prenom,p.nom,e.niveau,p.actif from Etudiant e join Personne p using(id_personne) where cne='R131000001'"))
    print('club create', J(v,"await N7SL.clubs.create({name:'Club Photo',short:'PHOTO',category:'Culture',email:'photo@enset-media.ac.ma',description:'d',presidentCne:'R131000001',parrainId:N7SL.users.list({role:'parrain'})[0].id},{})")[:300])
    print(sql("select id_club,nom_club,statut from Club where sigle='PHOTO'; select poste from Diriger_club where id_club=(select id_club from Club where sigle='PHOTO'); select actif,doit_changer_mdp from Personne where email='s.alaoui@enset-media.ac.ma'; select count(*) from Parrainer where id_club=(select id_club from Club where sigle='PHOTO')"))
    print('delete student w/ account', J(v,"await N7SL.students.remove(N7SL.students.byCne('R131000001').id,{})"))
    print('club suspend', J(v,"await N7SL.clubs.update(N7SL.clubs.list().find(c=>c.short==='PHOTO').id,{status:'suspended'},{})"), sql("select statut from Club where sigle='PHOTO'"))
    print('club delete', J(v,"await N7SL.clubs.remove(N7SL.clubs.list().find(c=>c.short==='PHOTO').id,{})"), sql("select count(*) from Club where sigle='PHOTO'"))
    print('delete club with activities', J(v,"await N7SL.clubs.remove(N7SL.clubs.list().find(c=>c.short==='CRENSET'||true).id,{})"))
    c,e2=login(br,'y.bennani@enset-media.ac.ma','club.html#tableau-de-bord')
    print('president edits own club', J(c,"await N7SL.clubs.update(N7SL.auth.current().clubId,{email:'robot@enset-media.ac.ma',description:'Nouvelle'},N7SL.auth.current())"), sql("select email from Club where id_club=1"))
    print('president edits name (denied)', J(c,"await N7SL.api.call('gestion_clubs.php',{body:{action:'supprimer',id_club:1}})"))
    print('ERR',e1,e2); br.close()
