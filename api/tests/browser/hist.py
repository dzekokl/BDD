import os as _o; exec(open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'mgmt3.py')).read().split("with sync_playwright")[0])
with sync_playwright() as p:
    br=p.chromium.launch()
    v,e=login(br,'rve@enset-media.ac.ma','vie-etudiante.html#annuaire-etudiants')
    cne='R139999999'
    print('student', J(v,"await N7SL.students.create({cne:'R139999999',name:'Hist Test',email:'hist.test@enset-media.ac.ma',filiere:'Génie Informatique',niveau:'2ème année'},N7SL.auth.current())"))
    ids=sql("select id_etudiant from Etudiant where cne='%s'"%cne)
    # membership started and ended today
    print('join', J(v,"await N7SL.adhesions.add('1',{cne:'%s'},N7SL.auth.current())"%cne) if False else '')
    print('join', J(v,"await N7SL.api.adhesions.join('1',{cne:'%s',fonction:'Membre'})"%cne))
    aid=sql("select id_adhesion from Adhesion where id_etudiant=%s"%ids); print('row',sql("select id_adhesion,date_adhesion,date_fin from Adhesion where id_etudiant=%s"%ids))
    print('quit', J(v,"await N7SL.api.adhesions.leave('adh-%s')"%aid))
    print('row kept', sql("select id_adhesion,date_adhesion,date_fin from Adhesion where id_etudiant=%s"%ids))
    print('spa', J(v,"N7SL.adhesions.list({clubId:'1'}).filter(a=>a.id==='adh-%s').map(a=>[a.status,a.date,a.endDate])"%aid) )
    print('rejoin', J(v,"await N7SL.api.adhesions.join('1',{cne:'%s',fonction:'Membre'})"%cne), sql("select count(*) from Adhesion where id_etudiant=%s"%ids))
    # ADE mandate started and ended today
    print('ade add', J(v,"await N7SL.api.ade.add({cne:'%s',poste:'Chargé de communication',year:'2026-2027'})"%cne))
    mid=sql("select id_mandat_ade from Mandat_ADE where id_etudiant=%s"%ids); print('mandat',sql("select poste,date_debut,date_fin from Mandat_ADE where id_etudiant=%s"%ids))
    print('ade end', J(v,"await N7SL.api.ade.remove('ade-%s')"%mid), sql("select poste,date_debut,date_fin from Mandat_ADE where id_etudiant=%s"%ids))
    print('spa history', J(v,"N7SL.ade.history().filter(m=>m.id==='ade-%s').map(m=>[m.poste,m.start,m.end])"%mid))
    print('ade re-add same student', J(v,"await N7SL.api.ade.add({cne:'%s',poste:'Chargé de communication',year:'2026-2027'})"%cne), sql("select count(*),sum(date_fin is null) from Mandat_ADE where id_etudiant=%s"%ids))
    print('errs',e); br.close()
