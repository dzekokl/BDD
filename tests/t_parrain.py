from tlib import *
r=R()
with sync_playwright() as pw:
    b,ctx=newctx(pw); pg=ctx.new_page(); errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append(m.text) if m.type=='error' and 'ERR_FAILED' not in m.text else None)
    login(pg,'parrain'); pg.goto(B+'parrain.html'); pg.wait_for_timeout(400)
    n0=pg.evaluate("N7SL.workflow.inboxCount(N7SL.auth.current())")
    r.ok('inbox seeded',n0>=2,n0)
    r.ok('queue items = inbox',pg.locator('[data-pick]').count()==n0,pg.locator('[data-pick]').count())
    r.ok('badge matches',pg.locator('a[data-spa-nav=demandes-a-viser] [role=status] span').first.inner_text()==str(n0))
    # revise without note -> error, status unchanged
    pid=pg.get_attribute('[data-panel]','data-panel')
    pg.click('[data-act=revise]'); pg.wait_for_timeout(200)
    r.ok('revise w/o note rejected',any('10 caract' in t for t in pg.eval_on_selector_all('.n7sl-toast','e=>e.map(x=>x.textContent)')))
    r.ok('status unchanged',pg.evaluate("id=>N7SL.requests.get(id).status",pid)=='pending_parrain')
    pg.fill('#avis','Merci de préciser le budget détaillé.'); pg.click('[data-act=revise]'); pg.wait_for_timeout(300)
    r.ok('revise -> revision',pg.evaluate("id=>N7SL.requests.get(id).status",pid)=='revision')
    r.ok('inbox decreased',pg.locator('[data-pick]').count()==n0-1)
    # approve via dialog
    pid2=pg.get_attribute('[data-panel]','data-panel')
    pg.click('[data-act=approve]'); pg.wait_for_timeout(200); pg.click('[data-n7sl-dialog] button[type=submit]'); pg.wait_for_timeout(300)
    r.ok('approve -> pending_ade',pg.evaluate("id=>N7SL.requests.get(id).status",pid2)=='pending_ade')
    # refuse
    if pg.locator('[data-panel]').count():
        pid3=pg.get_attribute('[data-panel]','data-panel')
        pg.fill('#avis','Dossier non conforme au règlement.'); pg.click('[data-act=refuse]'); pg.wait_for_timeout(200); pg.click('[data-n7sl-dialog] button[type=submit]'); pg.wait_for_timeout(300)
        r.ok('refuse -> refused',pg.evaluate("id=>N7SL.requests.get(id).status",pid3)=='refused')
    # other views
    for v in ['mes-clubs','historique-avis','parametres']:
        pg.goto(B+'parrain.html#'+v); pg.reload(); pg.wait_for_timeout(300)
        r.ok(v+' renders',pg.locator('#spa-main h1').count()==1 and len(pg.inner_text('#spa-main'))>80)
    pg.goto(B+'parrain.html#historique-avis'); pg.reload(); pg.wait_for_timeout(300)
    r.ok('history has the 3 decisions',pg.locator('#spa-main tbody tr').count()>=3,pg.locator('#spa-main tbody tr').count())
    pg.click('[data-tab=revision]'); pg.wait_for_timeout(100)
    r.ok('tab filter',pg.locator('#spa-main tbody tr').count()>=1)
    with pg.expect_download() as d: pg.click('[data-act=csv]')
    r.ok('csv downloads',d.value.suggested_filename.endswith('.csv'),d.value.suggested_filename)
    pg.goto(B+'parrain.html#parametres'); pg.reload(); pg.wait_for_timeout(300)
    pg.fill('[data-f=profile] [name=firstName]','Nadia'); pg.fill('[data-f=profile] [name=lastName]','Test Benmoussa'); pg.fill('[data-f=profile] [name=office]','D-999'); pg.click('[data-f=profile] button[type=submit]'); pg.wait_for_timeout(200)
    r.ok('profile saved + shell updated',pg.locator('[data-me=name]').first.inner_text()=='Pr. Nadia Test Benmoussa' and pg.evaluate("N7SL.auth.current().office")=='D-999')
    pg.fill('[name=cur]','Demo@2026'); pg.fill('#np','Nouveau@2027x'); pg.fill('[name=again]','Nouveau@2027x'); pg.click('[data-f=pwd] button[type=submit]'); pg.wait_for_timeout(300)
    r.ok('password changed',pg.evaluate("N7SL.auth.login('parrain.gi@enset-media.ac.ma','Nouveau@2027x').ok"))
    pg.set_viewport_size({'width':390,'height':800}); 
    login(pg,'parrain'); pg.goto(B+'parrain.html'); pg.wait_for_timeout(300)
    r.ok('no h-overflow @390',pg.evaluate("document.documentElement.scrollWidth<=window.innerWidth+1"),pg.evaluate("document.documentElement.scrollWidth"))
    r.ok('no page errors',not errs,errs[:3])
    pg.screenshot(path='shots/p3_parrain.png')
    b.close()
r.done()
