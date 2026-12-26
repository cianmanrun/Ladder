"""Browser checks against either an ephemeral HTTP server or the live project URL."""
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from functools import partial
import json,sys
site=Path(__file__).resolve().parents[1]/'site'
shots=site.parent.parent/'OD-review'
shots.mkdir(exist_ok=True)
if len(sys.argv)>1: base=sys.argv[1].rstrip('/')+'/'
else:
    class Quiet(SimpleHTTPRequestHandler):
        def log_message(self,*args): pass
    server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(site)))
    Thread(target=server.serve_forever,daemon=True).start()
    base='http://127.0.0.1:'+str(server.server_port)+'/'
coins=json.loads((site/'data/coins.json').read_bytes())
paths=['','launch/','coins/','history/','proof/','rules/','coin/?mint='+coins[0]['mint']]+['c/'+c['mint']+'/' for c in coins]
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    for w,h in [(1440,980),(390,844)]:
        p=b.new_page(viewport={'width':w,'height':h},locale="en-US",reduced_motion='reduce',permissions=['clipboard-write','clipboard-read'])
        p.set_default_timeout(7000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda msg:errors.append(msg.text[:180]) if 'Content Security Policy' in msg.text else None)
        p.on('response',lambda r:errors.append([r.status,r.url]) if r.status>=400 and r.url.startswith(base) else None)
        for i,path in enumerate(paths):
            print('Testing',w,i,flush=True)
            r=p.goto(base+path,wait_until="load",timeout=24000)
            assert r.status==200
            loc=p.locator
            text=lambda sel:loc(sel).first.inner_text()
            click=lambda sel:loc(sel).first.click()
            def wait(sel): loc(sel).first.wait_for(timeout=25000)
            if i==0:
                wait('#plot svg')
                assert text('#target')=='$750,000,000'
                click('#cross')
                assert text('#price')=='$1.00'
                click('[data-burn="50"]')
                assert text('#price')=='$0.50'
                loc('#valuation').fill('100000000')
                loc('#valuation').press('Enter')
                click('#cross')
                assert text('#target')=='$100,000,000'
                loc('#valuation').fill('0')
                loc('#valuation').press('Enter')
                assert loc('#cross').is_disabled()
                click('#reset')
                assert text('#price')=='$0.3333'
                loc('#lookup input').fill('abc')
                click('#lookup button')
                assert 'valid' in text('#lookup-status')
                if w<600:
                    click('#menu')
                    assert loc('nav.open a').count()==5
                    p.keyboard.press('Escape')
                p.reload(wait_until='load');wait('#plot svg')
                p.evaluate('window.scrollTo(0,0)')
            elif i==1:
                click('#plan button[type=submit]' if loc('#plan button[type=submit]').count() else '#plan>button')
                assert 'artwork' in text('#plan-msg')
                loc('#file').set_input_files(str(site/coins[1]['pic']))
                wait('#picture')
                loc('#name').fill('Supply study')
                loc('#symbol').fill('AB-c')
                assert loc('#symbol').input_value()=='ABC'
                loc('#first').fill('0.12')
                assert text('#cost')=='0.13 SOL'
                click('#plan>button')
                wait('dialog[open]')
                with p.expect_download() as dl:click('#download')
                draft=json.loads(dl.value.path().read_bytes())
                assert draft['firstBuyLamports']==120000000 and draft['status']=='draft'
                click('#back')
            elif i==2:
                wait('#references a')
                for el in loc('#ref-sort button').all():el.click()
                assert loc('#references tbody tr').count()==5
            elif i==3:
                wait('#ledger tbody tr')
                click('#next');click('#previous')
                loc('#type').select_option('failed')
                assert loc('#ledger tbody tr').count()==3
                loc('#type').select_option('')
                loc('#search').fill('486133062')
                assert loc('#ledger tbody tr').count()>=1
                loc('#search').fill('')
                loc('#token').select_option(coins[1]['mint'])
            elif i==4:
                loc('#verify input').fill('wrong')
                click('#verify button')
                assert '64-byte' in text('#verify-status')
                click('#sample')
                wait('#proof a')
                print('burn result',text('#verify-status'),text('#proof')[:160])
                if not loc('#proof tbody').count():errors.append('RPC burn unavailable')
            elif i==6:
                wait('#refresh:enabled')
                print(text('#result')[:240]); assert 'Unavailable' not in text('#result')
                if loc('#save').count():
                    click('#save')
                    assert 'Remove' in text('#save')
                    click('#copy')
                    loc('#balance input').fill(coins[0]['owner'])
                    click('#balance button')
                    wait('#balance button:enabled')
                    print('wallet',text('#balance-status')); assert 'slot' in text('#balance-status')
                else:errors.append('Mint lookup missing')
            elif i>=7:
                wait('#ledger tbody tr');wait('#market-chart svg')
                for btn in loc('#ranges button').all():
                    btn.click()
                    wait('#market-chart svg')
                click('details summary')
                assert loc('details table').count()==1
                if i==7:
                    click('#ask');wait('#ask:enabled')
                    print('compare',text('#compare-status'))
                    assert 'Slot' in text('#compare-status')
            p.evaluate('window.scrollTo(0,0)')
            p.wait_for_timeout(120)
            assert p.evaluate('document.body.scrollWidth')<=w,(path,w)
            p.evaluate('Promise.allSettled(Array.from(document.images, i=>i.decode()))')
            broken=p.evaluate('Array.from(document.images).filter(i=>i.src&&!i.naturalWidth).map(i=>i.src)')
            assert not broken,(path,w,broken)
            if i<=7:p.screenshot(path=str(shots/f'{w}-{i}.png'),full_page=True)
        if w==1440:
            p.goto(base+'coins/')
            wait('#watch tbody tr')
            click('#watch a');wait('#save');click('#save')
            assert 'Save coin' in text('#save')
        p.close()
    print('Errors',errors)
    assert not errors
    b.close()
