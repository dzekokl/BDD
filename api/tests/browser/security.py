import json, subprocess, urllib.request, urllib.error, http.cookiejar, re, time
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8080')+'/api/public/'
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
class C:
    def __init__(s): s.cj=http.cookiejar.CookieJar(); s.o=urllib.request.build_opener(urllib.request.HTTPCookieProcessor(s.cj)); s.csrf=None
    def post(s,path,body,csrf=True):
        h={'Content-Type':'application/json'}
        if csrf and s.csrf: h['X-CSRF-Token']=s.csrf
        r=urllib.request.Request(B+path,json.dumps(body).encode(),h)
        try:
            x=s.o.open(r); return x.status,json.loads(x.read()),x.headers
        except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b'{}'),e.headers
    def get(s,path):
        try:
            x=s.o.open(B+path); return x.status,json.loads(x.read())
        except urllib.error.HTTPError as e: return e.code,json.loads(e.read() or b'{}')
    def login(s,e,p):
        st,d,h=s.post('login.php',{'email':e,'password':p},False)
        if st==200: s.csrf=d['csrf']
        return st,d,h
ck=lambda n,c: print(('PASS' if c else 'FAIL'),n)
ADE='ade@enset-media.ac.ma'; OK='Demo@2026'
sql("delete from Limite_connexion")
print('== lockout')
c=C()
for i in range(4): st,d,_=c.login(ADE,'bad'); 
ck('4 failures still 401',st==401); ck('counter 4',sql("select tentatives_echec from Personne where email='%s'"%ADE)=='4')
st,d,_=c.login(ADE,'bad'); ck('5th failure 401',st==401)
ck('locked in DB',sql("select verrouille_jusqua>NOW() from Personne where email='%s'"%ADE)=='1')
st,d,h=c.login(ADE,OK); ck('correct password refused while locked (423)',st==423 and 'verrouillé' in d['error']); ck('Retry-After header',h.get('Retry-After') is not None)
ck('audit row',sql("select count(*) from Journal_audit where action='auth.verrouillage'")=='1')
sql("update Personne set verrouille_jusqua=NOW()-INTERVAL 1 MINUTE where email='%s'"%ADE)
st,d,_=c.login(ADE,OK); ck('login after lock expiry',st==200); ck('counter reset',sql("select tentatives_echec from Personne where email='%s'"%ADE)=='0')
print('== rate limit per IP')
sql("delete from Limite_connexion")
codes=[C().login('nobody%d@x.ma'%i,'x')[0] for i in range(22)]
ck('20 x 401 then 429',codes[:20]==[401]*20 and codes[20]==429)
st,d,h=C().login(ADE,OK); ck('even right password throttled from that IP',st==429 and h.get('Retry-After'))
sql("delete from Limite_connexion")
ck('unknown email does not lock anything',sql("select count(*) from Personne where verrouille_jusqua>NOW()")=='0')
print('== password change')
c=C(); c.login(ADE,OK)
st,d,_=c.post('mot_de_passe.php',{'action':'changer','actuel':'wrong','nouveau':'Nouveau@2027'}); ck('wrong current',st==422 and d.get('field')=='actuel')
st,d,_=c.post('mot_de_passe.php',{'action':'changer','actuel':OK,'nouveau':'weak'}); ck('weak refused',st==422)
st,d,_=c.post('mot_de_passe.php',{'action':'changer','actuel':OK,'nouveau':OK}); ck('same refused',st==422)
st,d,_=c.post('mot_de_passe.php',{'action':'changer','actuel':OK,'nouveau':'Nouveau@2027'},False); ck('no csrf refused',st==403)
st,d,_=c.post('mot_de_passe.php',{'action':'changer','actuel':OK,'nouveau':'Nouveau@2027'}); ck('change ok',st==200)
ck('old password fails',C().login(ADE,OK)[0]==401); sql("delete from Limite_connexion; update Personne set tentatives_echec=0,verrouille_jusqua=NULL")
ck('new password works',C().login(ADE,'Nouveau@2027')[0]==200)
c=C(); c.login(ADE,'Nouveau@2027'); c.post('mot_de_passe.php',{'action':'changer','actuel':'Nouveau@2027','nouveau':OK})
print('== forced change enforcement')
rve=C(); rve.login('rve@enset-media.ac.ma',OK)
st,d,_=rve.post('gestion_comptes.php',{'action':'creer','type':'SG','nom':'Test','prenom':'Forced','email':'forced@enset-media.ac.ma','telephone':'0600','fonction':'Adjoint','service':'SG'})
tmp=d.get('mot_de_passe_provisoire'); ck('account created with temp password',st in (200,201) and bool(tmp))
f=C(); st,d,_=f.login('forced@enset-media.ac.ma',tmp); ck('temp login ok',st==200 and d['actor']['doit_changer_mdp'] is True)
st,d=f.get('notifications.php'); st2,d2=f.get('stats.php'); ck('API blocked until change (403)',st2==403 and d2.get('doit_changer_mdp'))
ck('me.php still reachable',f.get('me.php')[0]==200); ck('snapshot still reachable',f.get('snapshot.php')[0]==200)
st,d,_=f.post('mot_de_passe.php',{'action':'changer','actuel':tmp,'nouveau':'Choisi@2027'}); ck('change lifts the block',st==200 and f.get('stats.php')[0]!=403)
print('== reset by link')
import os
log='storage/mails.log'
if os.path.exists(log): os.remove(log)
c=C(); st,d,_=c.post('mot_de_passe.php',{'action':'demander','email':ADE},False); msg1=d['message']; ck('request accepted',st==200)
st,d,_=c.post('mot_de_passe.php',{'action':'demander','email':'nobody@enset-media.ac.ma'},False); ck('unknown email: same answer',st==200 and d['message']==msg1)
txt=open(log).read(); ck('mail written once (unknown email wrote nothing)',txt.count('À :')==1)
tok=re.search(r'token=([0-9a-f]{64})',txt).group(1)
ck('token not stored in clear',sql("select count(*) from Reinit_mdp where token_hash='%s'"%tok)=='0')
st,d,_=c.post('mot_de_passe.php',{'action':'demander','email':ADE},False); ck('cooldown: no second token',sql("select count(*) from Reinit_mdp")=='1')
st,d,_=c.post('mot_de_passe.php',{'action':'confirmer','token':tok,'nouveau':'weak'},False); ck('weak refused',st==422)
st,d,_=c.post('mot_de_passe.php',{'action':'confirmer','token':'0'*64,'nouveau':'Reset@2027x'},False); ck('bad token refused',st==422)
sql("update Personne set verrouille_jusqua=NOW()+INTERVAL 10 MINUTE, tentatives_echec=3 where email='%s'"%ADE)
st,d,_=c.post('mot_de_passe.php',{'action':'confirmer','token':tok,'nouveau':'Reset@2027x'},False); ck('reset ok',st==200)
st,d,_=c.post('mot_de_passe.php',{'action':'confirmer','token':tok,'nouveau':'Reset@2028x'},False); ck('token single use',st==422)
st,d,_=C().login(ADE,'Reset@2027x'); ck('login with new password (lock cleared)',st==200)
sql("delete from Limite_connexion; insert into Reinit_mdp(id_personne,token_hash,date_creation,date_expiration) select id_personne,sha2('exp',256),NOW()-INTERVAL 1 HOUR,NOW()-INTERVAL 30 MINUTE from Personne where email='%s'"%ADE)
st,d,_=c.post('mot_de_passe.php',{'action':'confirmer','token':'exp','nouveau':'Reset@2029x'},False); ck('expired token refused',st==422)
print('== reset request rate limit')
sql("delete from Limite_connexion"); r=[C().post('mot_de_passe.php',{'action':'demander','email':'a%d@x.ma'%i},False)[0] for i in range(7)]
ck('5 accepted then 429',r[:5]==[200]*5 and r[5]==429)
print('== logout CSRF')
sql("delete from Limite_connexion")
c=C(); c.login(ADE,'Reset@2027x')
st,d,_=c.post('logout.php',{},False); ck('logout without token refused',st==403); ck('still logged in',c.get('me.php')[1]['actor'] is not None)
st,d,_=c.post('logout.php',{}); ck('logout with token',st==200); ck('session gone',c.get('me.php')[1]['actor'] is None)
st,d,_=C().post('logout.php',{},False); ck('logout without session is idempotent',st==200)
sql("update Personne set mot_de_passe_hash=(select h from (select mot_de_passe_hash h from Personne where email='rve@enset-media.ac.ma') t) where email='%s'"%ADE)
print('done')
