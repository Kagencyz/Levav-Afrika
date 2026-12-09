"""Axe colour-contrast + page-error sweep across Levav routes at 390 px.

Usage: python3 scripts/qa/contrast_sweep.py [base_url] [chrome_path]
Needs: pip install playwright; npm i --no-save axe-core; a signed-in token file
(/tmp/tokens.txt with an 'admin <jwt>' line) for protected routes, optional.
"""
import json, os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:5173'
CHROME = sys.argv[2] if len(sys.argv) > 2 else '/usr/bin/google-chrome'
tokens = dict(l.split(' ',1) for l in open('/tmp/tokens.txt').read().strip().splitlines()) if os.path.exists('/tmp/tokens.txt') else {}
JOB=os.environ.get('LEVAV_QA_JOB_ID','00000000-0000-4000-8000-000000000000')
routes = ['/','/talent','/talent/x','/booking/x','/employers','/opportunities',f'/jobs/{JOB}','/impact','/feed','/learn','/about','/contact','/auth','/welcome','/onboarding','/profile/create',f'/apply/{JOB}','/messages','/dashboard','/my-jobs','/admin/jobs','/admin','/employer/analytics','/talent/analytics','/employer/jobs','/settings','/payments/x','/projects','/smart-match','/contract/x','/quickwork','/levav28','/content-studio','/champion-apply','/skill-gap','/market-intel','/screening','/nope-404']
axe = open(os.path.join(os.path.dirname(__file__), '..', '..', 'node_modules', 'axe-core', 'axe.min.js')).read()
os.makedirs('/tmp/levav-qa', exist_ok=True)
results = {}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width':390,'height':844}, is_mobile=True, has_touch=True, reduced_motion='reduce')
    if 'admin' in tokens and 'localhost' in BASE:
        ctx.add_cookies([{'name':'levav_auth_token','value':tokens['admin'].strip(),'domain':'localhost','path':'/'}])
    pg = ctx.new_page()
    errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)[:160]))
    for r in routes:
        errs.clear()
        try:
            pg.goto(BASE+r, wait_until='networkidle', timeout=30000)
        except Exception as e:
            results[r]={'error':str(e)[:100]}; continue
        pg.wait_for_timeout(1200)
        name = (r.strip('/') or 'home').replace('/','_')[:40]
        pg.screenshot(path=f'/tmp/levav-qa/{name}.png')
        pg.add_script_tag(content=axe)
        v = pg.evaluate("""async () => { const r = await axe.run(document, {runOnly:{type:'rule',values:['color-contrast']}, resultTypes:['violations']});
          return r.violations.flatMap(x => x.nodes.map(n => ({html:n.html.slice(0,140), msg:(n.any[0]||{}).message||''}))); }""")
        bg = pg.evaluate("getComputedStyle(document.body).backgroundColor")
        results[r] = {'contrast': len(v), 'samples': v[:4], 'pageErrors': list(errs), 'bodyBg': bg}
    b.close()
json.dump(results, open('/tmp/levav-qa/report.json','w'), indent=1)
tot=0
for r,x in results.items():
    c=x.get('contrast','ERR'); tot+= c if isinstance(c,int) else 0
    print(f"{r:28} contrast={c} errors={len(x.get('pageErrors',[]))}")
print('TOTAL contrast violations', tot)
