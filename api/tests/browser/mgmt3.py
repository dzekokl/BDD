from playwright.sync_api import sync_playwright
import subprocess
B='http://127.0.0.1:8319'
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
def login(br,u,pg):
    c=br.new_context(viewport={'width':1280,'height':900}); page=c.new_page(); errs=[]; page.on('pageerror', lambda e: errs.append(str(e)))
    page.goto(B+'/auth.html'); page.fill('#login-email',u); page.fill('#login-password','Demo@2026'); page.click('#login-form button[type=submit]'); page.wait_for_function("!location.pathname.endsWith('auth.html')")
    page.goto(B+'/'+pg); page.wait_for_timeout(900); return page,errs
J=lambda page,code: page.evaluate("async()=>{const r="+code+";return JSON.stringify(r)}")[:230]
with sync_playwright() as p:
    br=p.chromium.launch()
    v,e1=login(br,'rve@enset-media.ac.ma','vie-etudiante.html#administration-comptes')
    print('users listed', J(v,"N7SL.users.list().length"), sql("select count(*) from Personne where actif=1"))
    print('--- accounts')
    print('create parrain', J(v,"await N7SL.users.create({name:'Pr. Omar Tahiri',email:'o.tahiri@enset-media.ac.ma',role:'parrain',grade:'Professeur',dept:'Informatique',office:'B12',phone:'0611',clubIds:[]},{})"))
    print('dup email', J(v,"await N7SL.users.create({name:'Pr. Autre Nom',email:'o.tahiri@enset-media.ac.ma',role:'parrain'},{})"))
    print('2 clubs refused', J(v,"await N7SL.users.create({name:'Pr. Deux Clubs',email:'dc@enset-media.ac.ma',role:'parrain',clubIds:['1','2']},{})"))
    print('create SG staff', J(v,"await N7SL.users.create({name:'Mme Laila Fassi',email:'l.fassi@enset-media.ac.ma',role:'sg',fonction:'Adjointe',service:'Secrétariat'},{})"))
    uid="N7SL.users.list().find(u=>u.email==='o.tahiri@enset-media.ac.ma').id"
    print('assign club via update', J(v,"await N7SL.users.update("+uid+",{clubIds:['2']},N7SL.auth.current())"), sql("select count(*) from Parrainer where id_club=2 and id_parrain=(select id_parrain from Parrain where id_personne=(select id_personne from Personne where email='o.tahiri@enset-media.ac.ma')) and date_fin_parrainage is null"))
    print('suspend', J(v,"await N7SL.users.update("+uid+",{status:'suspended'},N7SL.auth.current())"), sql("select actif from Personne where email='o.tahiri@enset-media.ac.ma'"))
    print('reset pw', J(v,"await N7SL.users.resetPassword("+uid+",{})"))
    print('change type refused', J(v,"await N7SL.users.update("+uid+",{role:'sg'},N7SL.auth.current())"))
    print('suspend self refused', J(v,"await N7SL.users.update(N7SL.auth.current().id,{status:'suspended'},N7SL.auth.current())"))
    print('delete self refused', J(v,"await N7SL.users.remove(N7SL.auth.current().id,N7SL.auth.current())"))
    print('delete new parrain', J(v,"await N7SL.users.remove("+uid+",N7SL.auth.current())"))
    print('delete user w/ history', J(v,"await N7SL.users.remove(N7SL.users.list({role:'ade'})[0].id,N7SL.auth.current())"))
    print('--- ADE bureau')
    print('student', J(v,"await N7SL.students.create({cne:'R132000001',name:'Hiba Nadir',email:'h.nadir@enset-media.ac.ma',filiere:'Génie Informatique',niveau:'2ᵉ année'},{})")[:60])
    print('ade add', J(v,"await N7SL.ade.add({cne:'R132000001',poste:'Resp. Événements',year:'2026-2027'},{})"))
    print('ade 2nd tresorier new student', J(v,"await N7SL.ade.add({cne:'R132000002',name:'Yassine Akil',email:'y.akil@enset-media.ac.ma',poste:'Trésorier(ère)'},{})"))
    print('ade club member refused', J(v,"await N7SL.ade.add({studentId:N7SL.adhesions.list({status:'active'})[0].studentId,poste:'Membre'},{})"))
    print(sql("select poste,annee_universitaire,date_fin from Mandat_ADE"))
    mid="N7SL.ade.list().find(m=>m.cne==='R132000001').id"
    print('ade update', J(v,"await N7SL.ade.update("+mid+",{poste:'Resp. Communication'},{})"))
    print('ade end', J(v,"await N7SL.ade.remove("+mid+",{})"), sql("select count(*) from Mandat_ADE where date_fin is null"))
    v.goto(B+'/vie-etudiante.html#bureau-ade'); v.wait_for_timeout(700); print('page ok', v.inner_text('main')[:120].replace('\n',' '))
    print('--- club bureau/members (president)')
    c,e2=login(br,'y.bennani@enset-media.ac.ma','club.html#bureau')
    print('members visible', J(c,"N7SL.adhesions.list({clubId:N7SL.auth.current().clubId,status:'active'}).length"), sql("select count(*) from Adhesion where id_club=1 and date_fin is null"))
    print('join new student', J(c,"await N7SL.adhesions.join(N7SL.auth.current().clubId,{cne:'R133000001',name:'Nora Berrada',email:'n.berrada@enset-media.ac.ma',filiere:'GI',niveau:'1ère année',fonction:'Membre'},N7SL.auth.current())"))
    print('join twice', J(c,"await N7SL.adhesions.join(N7SL.auth.current().clubId,{cne:'R133000001'},N7SL.auth.current())"))
    adecne=sql("select e.cne from Mandat_ADE m join Etudiant e using(id_etudiant) where m.date_fin is null limit 1")
    print('join ADE member refused', J(c,"await N7SL.adhesions.join(N7SL.auth.current().clubId,{cne:'"+adecne+"'},N7SL.auth.current())"))
    aid="N7SL.adhesions.list({clubId:N7SL.auth.current().clubId}).find(a=>a.cne==='R133000001').id"
    print('fonction', J(c,"await N7SL.adhesions.update("+aid+",{fonction:'Photographe'},N7SL.auth.current())"))
    print('bureau add resp', J(c,"await N7SL.clubs.addBureauMember(N7SL.auth.current().clubId,{cne:'R133000001',poste:'Resp. Logistique'},N7SL.auth.current())"))
    print('bureau add 2nd tresorier refused', J(c,"await N7SL.clubs.addBureauMember(N7SL.auth.current().clubId,{cne:'R133000002',name:'Imad Zahi',email:'i.zahi@enset-media.ac.ma',poste:'Trésorier(ère)'},N7SL.auth.current())"))
    print('leave while in bureau refused', J(c,"await N7SL.adhesions.leave("+aid+",N7SL.auth.current())"))
    print('bureau end', J(c,"await N7SL.clubs.removeBureauMember(N7SL.auth.current().clubId,N7SL.clubs.get(N7SL.auth.current().clubId).bureau.find(b=>b.poste==='Resp. Logistique').id,N7SL.auth.current())"))
    print('history', J(c,"N7SL.clubs.bureauHistory(N7SL.auth.current().clubId).length"))
    print('leave', J(c,"await N7SL.adhesions.leave("+aid+",N7SL.auth.current())"), sql("select date_fin from Adhesion a join Etudiant e using(id_etudiant) where e.cne='R133000001'"))
    c.goto(B+'/club.html#bureau'); c.wait_for_timeout(700); print('page ok', c.inner_text('main')[:100].replace('\n',' '))
    print('ERR',e1,e2); br.close()
