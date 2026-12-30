import os as _o; exec(open(_o.path.join(_o.path.dirname(_o.path.abspath(__file__)),'mgmt3.py')).read().split("with sync_playwright")[0])
print(sql("update Activite set date_debut='2026-12-20', date_fin='2026-12-20' where id_activite=2"))
with sync_playwright() as p:
    br=p.chromium.launch()
    c,e=login(br,'y.bennani@enset-media.ac.ma','club.html')
    d="{title:'Sortie terrain',type:'Atelier',attendance:20,date:'2027-03-10',endDate:'2027-03-10',start:'10:00',end:'12:00',budget:0,roomWishId:'',place:'Parc Technologique, Salé',audience:'Tous',objectives:'Découvrir',description:'Visite d un site industriel pour les étudiants.',speakers:'',logistics:{needed:false,detail:''}}"
    r=J(c,"await N7SL.requests.create(N7SL.auth.current().clubId,"+d+",N7SL.auth.current())"); print('create',r[:200])
    print('db', sql("select reference,lieu_autre,statut from Activite order by id_activite desc limit 1"))
    print('where', J(c,"(()=>{const r=N7SL.requests.list({clubId:N7SL.auth.current().clubId}).find(r=>r.title==='Sortie terrain');return [r.place,r.roomWishId]})()"))
    print('prize', J(c,"await N7SL.prizes.add('ACT-2026-002',{title:'Meilleur projet',rank:1,amount:500,cne:'R130000001',description:'Remis par le jury'},N7SL.auth.current())"))
    print('prize desc', J(c,"N7SL.prizes.list({requestId:'ACT-2026-002'}).map(p=>p.description)"), sql("select description from Prix"))
    print('errs',e); br.close()
