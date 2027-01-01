import re,glob,sys
from playwright.sync_api import sync_playwright
import os; B=os.environ.get('N7_BASE','http://127.0.0.1:8080')
css=''.join(open(f).read() for f in glob.glob('css/*.css') if not f.endswith('tailwind.src.css'))
def known(tok):
    esc=re.sub(r'([^a-zA-Z0-9_-])',lambda m:'\\'+m.group(1),tok)
    return ('.'+esc) in css or ('.'+esc.replace('\\','\\\\')) in css
portals=[('y.bennani@enset-media.ac.ma','club.html'),('s.elamrani@enset-media.ac.ma','parrain.html'),('ade@enset-media.ac.ma','ade.html'),('admin@enset-media.ac.ma','direction.html'),('rve@enset-media.ac.ma','vie-etudiante.html')]
missing={}
def collect(pg,where):
    toks=pg.evaluate("[...new Set([...document.querySelectorAll('*')].flatMap(e=>typeof e.className==='string'?e.className.split(/\\s+/):[]))].filter(Boolean)")
    for t in toks:
        if t.startswith('js-') or t.startswith('data-'): continue
        if not known(t): missing.setdefault(t,set()).add(where)
with sync_playwright() as p:
    br=p.chromium.launch()
    for email,page in portals:
        c=br.new_context(viewport={'width':1280,'height':900}); pg=c.new_page()
        pg.goto(B+'/auth.html'); pg.fill('#login-email',email); pg.fill('#login-password','Demo@2026'); pg.click('#login-form button[type=submit]')
        pg.wait_for_function("!location.pathname.endsWith('auth.html')",timeout=10000); pg.wait_for_timeout(1200)
        hashes=pg.evaluate("[...new Set([...document.querySelectorAll('a[href*=\"#\"]')].map(a=>a.getAttribute('href').split('#')[1]).filter(h=>h&&!h.includes('?')))]")
        collect(pg,page+'#home')
        for h in hashes:
            pg.evaluate("location.hash='%s'"%h); pg.wait_for_timeout(500); collect(pg,page+'#'+h)
        print(page,len(hashes),'views')
    for pg_ in ['auth.html','public.html','index.html']:
        pg=br.new_page(); pg.goto(B+'/'+pg_); pg.wait_for_timeout(800); collect(pg,pg_)
    br.close()
print('classes not defined in CSS:',len(missing))
for t,w in sorted(missing.items()): print(' ',t,sorted(w)[:2])
