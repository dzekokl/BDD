from playwright.sync_api import sync_playwright
import subprocess,os
import os
B=os.environ.get('N7_BASE','http://127.0.0.1:8319')
from PIL import Image, ImageDraw
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
os.makedirs('storage/photos',exist_ok=True); os.makedirs('/tmp/docs',exist_ok=True)
for i,(bg,fg) in enumerate([((200,170,150),(60,40,30)),((150,180,210),(30,40,70))]):
    im=Image.new('RGB',(400,500),bg); d=ImageDraw.Draw(im); d.ellipse((120,90,280,270),fill=fg); d.ellipse((60,280,340,620),fill=fg); im.save('storage/photos/test_face%d.jpg'%i)
sql("update Personne set photo='storage/photos/test_face0.jpg' where email in ('y.bennani@enset-media.ac.ma','s.elamrani@enset-media.ac.ma'); update Personne set photo='storage/photos/test_face1.jpg' where email='imane.benjelloun@enset-media.ac.ma'")
def login(pg,email):
    pg.goto(B+'/auth.html'); pg.fill('#login-email',email); pg.fill('#login-password','Demo@2026'); pg.click('#login-form button[type=submit]')
    pg.wait_for_function("!location.pathname.endsWith('auth.html')",timeout=10000)
def grab(pg,sel,name,page_url):
    with pg.expect_download(timeout=20000) as d: pg.click(sel)
    f='/tmp/docs/%s.pdf'%name; d.value.save_as(f)
    subprocess.run(['pdftoppm','-r','70','-png',f,'/tmp/docs/'+name],check=True); print(name,os.path.getsize(f))
with sync_playwright() as p:
    br=p.chromium.launch()
    c=br.new_context(accept_downloads=True,viewport={'width':1280,'height':900}); pg=c.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' else None)
    login(pg,'y.bennani@enset-media.ac.ma')
    pg.goto(B+'/club.html#bureau-club'); pg.wait_for_timeout(1500)
    grab(pg,'[data-act=pdf]','trombi_club','')
    print('errs',errs)
    # accès aux photos : bureau / parrain du club oui, personne extérieure au club non
    pid=lambda e: sql("select id_personne from Personne where email='%s'"%e)
    sql("update Personne set photo='storage/photos/test_face1.jpg' where email='salwa.benslimane@enset-media.ac.ma'")
    ok=c.request.get(B+'/api/public/profil.php?photo='+pid('imane.benjelloun@enset-media.ac.ma')).status
    ko=c.request.get(B+'/api/public/profil.php?photo='+pid('salwa.benslimane@enset-media.ac.ma')).status
    print('photo bureau du club',ok,'photo hors club',ko); assert ok==200 and ko==403
    c2=br.new_context(accept_downloads=True,viewport={'width':1280,'height':900}); pg=c2.new_page()
    login(pg,'rve@enset-media.ac.ma')
    pg.goto(B+'/vie-etudiante.html#bureau-ade'); pg.wait_for_timeout(1500)
    grab(pg,'[data-act=trombi]','trombi_ade','')
    pg.goto(B+'/vie-etudiante.html#presences-statistiques'); pg.wait_for_timeout(1500)
    grab(pg,'[data-act=pdf]','presences','')
    # le PDF contient bien le bureau complet (4 membres) et le parrain ; les photos sont embarquées
    txt=subprocess.run(['pdftotext','/tmp/docs/trombi_club.pdf','-'],capture_output=True,text=True).stdout
    for n in ['Said El Amrani','Youssef Bennani','Othmane Lazrak','Imane Benjelloun','Anas Berrada']: assert n in txt, n
    imgs=subprocess.run(['pdfimages','-list','/tmp/docs/trombi_club.pdf'],capture_output=True,text=True).stdout
    assert imgs.count('jpeg')+imgs.count('image')>=5, imgs
    br.close()
