# Logo du club : téléversement par le bureau, affichage dans le profil du club, intégration au document généré (data: URI)
from playwright.sync_api import sync_playwright
import subprocess,os,json
from PIL import Image
B=os.environ.get('N7_BASE','http://127.0.0.1:8080')
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
Image.new('RGB',(300,300),(200,30,30)).save('/tmp/logo_test.png')
def ck(l,c):
    print(('PASS ' if c else 'FAIL ')+l)
    if not c: raise SystemExit(1)
def login(pg,email):
    pg.goto(B+'/auth.html'); pg.fill('#login-email',email); pg.fill('#login-password','Demo@2026'); pg.click('#login-form button[type=submit]')
    pg.wait_for_function("!location.pathname.endsWith('auth.html')",timeout=10000)
with sync_playwright() as p:
    br=p.chromium.launch(); c=br.new_context(); pg=c.new_page(); login(pg,'y.bennani@enset-media.ac.ma')
    csrf=pg.evaluate("N7SL.api.csrf()")
    r=c.request.post(B+'/api/public/profil.php',multipart={'action':'logo_club','id_club':'1','image':{'name':'l.png','mimeType':'image/png','buffer':open('/tmp/logo_test.png','rb').read()}},headers={'X-CSRF-Token':csrf})
    ck('own club logo upload',r.status==200 and json.loads(r.text())['ok'])
    r=c.request.post(B+'/api/public/profil.php',multipart={'action':'logo_club','id_club':'2','image':{'name':'l.png','mimeType':'image/png','buffer':open('/tmp/logo_test.png','rb').read()}},headers={'X-CSRF-Token':csrf})
    ck('other club refused',r.status==403)
    r=c.request.post(B+'/api/public/profil.php',multipart={'action':'logo_club','id_club':'1','image':{'name':'x.txt','mimeType':'text/plain','buffer':b'hello'}},headers={'X-CSRF-Token':csrf})
    ck('non-image refused',r.status==400)
    ck('logo served',c.request.get(B+'/api/public/profil.php?logo_club=1').status==200)
    pg.goto(B+'/club.html'); pg.wait_for_timeout(1200)
    ck('snapshot exposes the logo',pg.evaluate("N7SL.clubs.get('1').logo")=='srv-clublogo-1')
    # document généré : le logo du club est intégré
    r=c.request.post(B+'/api/public/documents.php',data=json.dumps({'action':'generer','id_activite':1,'type':'BILAN'}),headers={'X-CSRF-Token':csrf,'Content-Type':'application/json'})
    out=json.loads(r.text()); print(str(out)[:200])
    ident=sql("select max(id_document) from Document where id_activite=1")
    h=c.request.get(B+'/api/public/document.php?id_document='+ident).text()
    ck('generated bilan embeds ENSET, ADE and club logos',h.count('data:image/')>=3 and 'lg-club' in h)
    # retrait
    r=c.request.post(B+'/api/public/profil.php',data=json.dumps({'action':'logo_club_retirer','id_club':1}),headers={'X-CSRF-Token':csrf,'Content-Type':'application/json'})
    ck('logo removed',r.status==200 and sql("select logo is null from Club where id_club=1")=='1')
    br.close()
