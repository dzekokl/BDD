from playwright.sync_api import sync_playwright
import subprocess,json,urllib.request
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8080')
def sql(q): return subprocess.run(['mysql','-uroot','-N','n7sl','-e',q],capture_output=True,text=True).stdout.strip()
d=json.load(urllib.request.urlopen(B+'/api/public/calendrier_public.php'))
print('api', [(a['reference'],a['titre'],a['clubs'],a['lieu']) for a in d['activites']])
print('statuses in DB', sql("select statut,count(*) from Activite group by statut"))
raw=urllib.request.urlopen(B+'/api/public/calendrier_public.php').read().decode()
print('no private fields', not any(k in raw for k in ['budget','email','intervenants','logistique','motif']))
with sync_playwright() as p:
    br=p.chromium.launch(); pg=br.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(B+'/public.html'); pg.wait_for_timeout(1500)
    print('cards', pg.locator('.pub-card').count(), 'empty hidden', pg.locator('#pub-empty.hidden').count())
    print('text', pg.inner_text('main')[:300].replace('\n',' | '))
    pg.fill('#pub-search','hackathon'); pg.wait_for_timeout(500); print('visible after search', pg.evaluate("[...document.querySelectorAll('.pub-card')].filter(c=>c.style.display!=='none').length"))
    print('errs',errs); br.close()
