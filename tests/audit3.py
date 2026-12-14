from tlib import *
import re
PORT={'club':('club',['mon-club','nouvelle-demande','bureau-club','bilans-presences','depot-bilan-photos','parametres']),
 'parrain':('parrain',['demandes-a-viser','mes-clubs','historique-avis','parametres']),
 'ade':('ade',['demandes-a-viser','planning-inter-clubs','clubs-subventions','parametres']),
 'vd':('direction',['validation-finale','salles-reservations','activites-validees','bilans-rapports','logistique-achats','parametres']),
 've':('vie-etudiante',['tableau-de-bord','boite-activites','calendrier-salles','historique-archives','details-bilan-activite','registre-etudiants','budget-ade','journal-audit','galerie-photos','presences-statistiques','clubs-ade-parrains','bureau-ade','marraines-parrains','details-club?id=club-gi','nouveau-club','ajouter-membre-ade','ajouter-parrain-marraine','administration-comptes','administration-nouveau-compte','administration-modifier-compte?id=u-ade1','parametres'])}
bad=[];tot=0
with sync_playwright() as pw:
    b,ctx=newctx(pw); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('dialog',lambda d:d.dismiss())
    for role,(page,views) in PORT.items():
        login(pg,role)
        for v in views:
            url=f'{B}{page}.html#{v}'
            pg.goto(url); pg.reload(); pg.wait_for_timeout(350)
            n=pg.locator('#spa-main :is(button,a[href],[role=tab],summary)').count()
            soon=pg.locator('#spa-main [data-soon]').count()+pg.locator('#spa-main a[href="#"]').count()
            if soon: bad.append((role,v,'soon/#',soon))
            if len(pg.inner_text('#spa-main'))<60: bad.append((role,v,'empty view'))
            for i in range(n):
                pg.goto(url); pg.reload(); pg.wait_for_timeout(200)
                if pg.locator('#spa-main :is(button,a[href],[role=tab],summary)').count()<=i: continue
                el=pg.locator('#spa-main :is(button,a[href],[role=tab],summary)').nth(i)
                if not el.is_visible() or el.get_attribute('type')=='submit' or el.is_disabled(): continue
                label=(el.inner_text() or el.get_attribute('aria-label') or '')[:30].replace('\n',' ')
                before=(pg.evaluate("document.getElementById('spa-main').innerHTML.length"),pg.url,pg.locator('[data-n7sl-dialog]').count(),pg.locator('.n7sl-toast').count())
                try:
                    with pg.expect_download(timeout=700) as d: el.click(timeout=1500)
                    tot+=1; continue
                except Exception: pass
                try: pg.wait_for_timeout(250)
                except: pass
                after=(pg.evaluate("document.getElementById('spa-main').innerHTML.length"),pg.url,pg.locator('[data-n7sl-dialog]').count(),pg.locator('.n7sl-toast').count())
                tot+=1
                det=(el.evaluate("e=>e.tagName=='SUMMARY'||e.getAttribute('aria-selected')==='true'",timeout=500) if el.count() else True)
                if before==after and not det: bad.append((role,v,'no effect',label))
print('controls clicked',tot); 
for x in bad: print('BAD',x)
print('page errors',errs[:5])
