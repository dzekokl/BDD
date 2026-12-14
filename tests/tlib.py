import re, json as _j
from playwright.sync_api import sync_playwright
B='http://127.0.0.1:8765/'
import os
_CSS=open(os.environ.get('TWCSS','/tmp/claude-0/-home-claude/b4491e92-a27a-5216-b0ce-d30cd4db65a9/scratchpad/twbuild/out.css')).read()
def _tw(route):
    route.fulfill(status=200,content_type='application/javascript',body="document.head.appendChild(Object.assign(document.createElement('style'),{textContent:"+_j.dumps(_CSS)+"}))")
EM={'club':'s.elamrani','parrain':'parrain.gi','ade':'othmane.amrani','ve':'n.benmoussa','vd':'k.mansouri','sg':'s.bennani'}
def newctx(pw,w=1280,h=900):
    b=pw.chromium.launch(); ctx=b.new_context(viewport={'width':w,'height':h})
    ctx.route(re.compile(r'cdn\.tailwindcss\.com'),_tw); ctx.route(re.compile(r'fonts\.(googleapis|gstatic)\.com|googleusercontent'),lambda r:r.abort())
    return b,ctx
def login(pg,role):
    """fresh seed + real login through the store (same-origin storage)"""
    pg.goto(B+'auth.html'); 
    pg.evaluate("([e])=>{N7SL.store.seedDemo();N7SL.auth.logout&&N7SL.auth.logout();const r=N7SL.auth.login(e+'@enset-media.ac.ma','Demo@2026');if(!r.ok)throw new Error(r.error)}",[EM[role]])
def reseed(pg):
    pg.evaluate("N7SL.store.seedDemo()")
class R:
    def __init__(s): s.res=[]
    def ok(s,name,cond,extra=''):
        s.res.append(bool(cond)); print(('PASS ' if cond else 'FAIL ')+name+('' if cond else ' :: '+str(extra)))
    def done(s): print(f'{sum(s.res)}/{len(s.res)}')
def switch(pg,role):
    """log in as another role WITHOUT reseeding"""
    pg.goto(B+'auth.html')
    pg.evaluate("([e])=>{N7SL.auth.logout&&N7SL.auth.logout();const r=N7SL.auth.login(e+'@enset-media.ac.ma','Demo@2026');if(!r.ok)throw new Error(r.error)}",[EM[role]])
