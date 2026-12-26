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
import os
lookup_mint=os.environ.get('MARKET_TEST_MINT','EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
paths=['','launch/','coins/','history/','proof/','rules/','coin/?mint='+lookup_mint]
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
            assert r.status==200,(path,r.status)
            loc=p.locator
            text=lambda sel:loc(sel).first.inner_text()
            click=lambda sel:loc(sel).first.click()
            def wait(sel): loc(sel).first.wait_for(timeout=25000)
            if i==0:
                assert loc('#plot, #note, #watch').count()==0
                assert text('.pump-buy')=='Buy $BURNONE'
                assert loc('#burnone-x').get_attribute('href')=='https://x.com/burnonecoin'
                assert text('.linkbar a')=='Launch a coin'
                assert 'Launched on BurnOne' in text('#launches')
                wait('html[data-token-revision]')
                if loc('#trading').get_attribute('data-mint'):
                    wait('#trace svg')
                    wait('#gauge svg')
                    wait('#refetch:enabled')
                    assert loc('#gauge svg').get_attribute('data-scale')=='log'
                    assert '//' not in text('#gauge') and loc('button[data-scale=focus]').count()==0
                    assert loc('#gauge [data-zoom]').count()==0
                    def check_readout():
                        value=lambda k:float(loc(k).get_attribute('title')[1:].replace(',',''))
                        assert abs(value('#cap-now')/value('#cap-one')/float(text('#progress')[:-1].replace(',',''))*100-1)<0.001
                    check_readout()
                    assert loc('#gauge [data-cap]').count()==2
                    assert loc('#gauge path:not([data-cap]), #gauge #cap-gap, #gauge line').count()==0
                    assert loc('#gauge svg').evaluate('''svg=>[...svg.querySelectorAll('text')].every(t=>+t.getAttribute('x')>svg.clientWidth-73||+t.getAttribute('y')>+svg.dataset.baseline)''')
                    loc('#gauge').hover(position={'x':6, 'y':44})
                    check_readout()
                    assert loc('#cap-probe circle').count()==2
                    click('button[data-scale="linear"]')
                    ratio=loc('#gauge svg').evaluate('''svg=>{
                        const dy=k=>svg.dataset.baseline-svg.querySelector('[data-cap='+k+']').getPointAtLength(0).y
                        return dy('actual')/dy('target')
                    }''')
                    loc('#gauge').hover(position={'x':6, 'y':44})
                    assert loc('#cap-probe circle').count()==2
                    check_readout()
                    assert abs(ratio-float(text('#progress')[:-1].replace(',',''))/100)<max(ratio*0.001,0.000001)
                    loc('#cap-now').hover()
                    assert loc('#cap-probe circle').count()==0
                    assert loc('#trading').get_attribute('data-mint') in loc('.market-mint').get_attribute('href')
                    for frame in ['1h','6h','7d','24h']:
                        click('[data-window="'+frame+'"]')
                        wait('#trace svg');wait('#refetch:enabled')
                        assert loc('#gauge [data-cap]').count()==2
                        assert text('#cap-now')==text('#market-cap'),(text('#cap-now'),text('#market-cap'))
                        assert loc('#cap-slot').is_visible()
                        plotted=float(text('#last-price')[1:].replace(',',''))
                        pct=float(text('#progress')[:-1].replace(',',''))
                        assert abs(pct/100/plotted-1)<0.001
                        print(frame,text('#last-price'),text('#progress'),text('#series-status'))
                    click('button[data-scale="linear"]')
                    assert loc('button[data-scale="linear"]').get_attribute('aria-pressed')=='true'
                    click('button[data-scale="log"]')
                    loc('#gauge').press('ArrowLeft')
                    assert loc('#cap-probe circle').count()==2
                    check_readout()
                    loc('#gauge').press('Escape')
                    assert loc('#cap-probe circle').count()==0
                    click('button[data-scale="linear"]')
                    click('[data-style="candles"]')
                    assert loc('[data-candle]').count()>1
                    click('[data-style="area"]')
                    click('#levels');assert loc('[data-level]').count()==0
                    click('#levels');click('#trades');assert loc('[data-swap]').count()==0
                    click('#trades')
                    wait('[data-swap]')
                    click('[data-swap]')
                    assert 'solscan.io/tx/' in loc('#trade-info a').get_attribute('href')
                    loc('#series').press('ArrowLeft')
                    assert 'UTC' in text('#cursor')
                    loc('#series').press('Escape')
                    assert not loc('#cursor').is_visible()
                    click('#refetch');wait('#refetch:enabled')
                else:
                    assert loc('#trace .empty-plot,#gauge .empty-plot').count()==2
                    for chart in ('#trace','#gauge'):
                        assert loc(chart+' .plot-grid').is_visible()
                        assert loc(chart).bounding_box()['height']>=200
                        assert text(chart+' strong')=='TBA'
                    for period in ('1h','6h','7d','24h'):
                        click('[data-window="'+period+'"]')
                        assert loc('.empty-plot[data-period="'+period+'"]').count()==2
                    click('[data-style="candles"]')
                    assert 'Candles' in text('#series-status')
                    click('[data-style="area"]')
                    click('#trades')
                    assert loc('#trade-key').is_hidden()
                    click('#trades')
                    assert loc('#trade-key').is_visible()
                    click('button[data-scale="linear"]')
                    assert loc('button[data-scale="linear"]').get_attribute('aria-pressed')=='true'
                    click('button[data-scale="log"]')
                    assert not loc('#gauge svg,#trace svg').count()
                    assert not loc('.market-mint').get_attribute('href')
                    assert text('#cap-now')==text('#last-price')=='TBA'
                    assert loc('#ledger .reserve a').count()==2
                loc('#lookup input').fill('abc')
                click('#lookup button')
                assert 'valid' in text('#lookup-status')
                if w<600:
                    click('#menu')
                    assert loc('nav.open a').count()==6
                    p.keyboard.press('Escape')
                p.reload(wait_until='load');wait('html[data-token-revision]')
                p.wait_for_timeout(550)
                p.evaluate('window.scrollTo(0,0)')
            elif i==1:
                click('#plan button[type=submit]' if loc('#plan button[type=submit]').count() else '#plan>button')
                wait('#wallet-picker[open]')
                click('#dismiss-picker')
                p.wait_for_timeout(100)
                p.evaluate('''window.phantom={solana:{connect:async()=>({publicKey:"2qyD4fP5dj75EvhGguSvNSsuUiTRdSV7qPHQV1FaYiC6"}),signTransaction(){throw Error('Unexpected signature')}}}''')
                click('#launch-primary')
                click('#wallet-options button')
                wait('#active-wallet:visible')
                click('#launch-primary')
                assert 'artwork' in text('#plan-msg')
                loc('#reserve').fill('2RdGTz4hbQmpY1ybtRKikvGZPVaRLeFN8sYEnkw4d285')
                loc('#file').set_input_files(str(shots/f'{w}-0.png'))
                wait('#picture')
                loc('#name').fill('Supply study')
                loc('#symbol').fill('AB-c')
                assert loc('#symbol').input_value()=='ABC'
                assert text('#preview-name')=='Supply study' and text('#preview-ticker')=='$ABC'
                assert loc('#preview-image').is_visible() and loc('#note').count()==0
                loc('#first').fill('0.12')
                assert text('#cost')=='0.13 SOL'
                click('#plan>button')
                wait('dialog[open]')
                with p.expect_download() as dl:click('#download')
                draft=json.loads(dl.value.path().read_bytes())
                assert draft['firstBuyLamports']==120000000 and draft['status']=='draft'
                click('#back')
            elif i==2:
                assert loc('#launches').count()==1
                assert loc('#references').count()==0
            elif i==3:
                assert 'Buybacks & Burns' in text('main')
                assert loc('#ledger').count()==1
            elif i==4:
                loc('#verify input').fill('wrong')
                click('#verify button')
                assert '64-byte' in text('#verify-status')
                assert not loc('#sample').count()
            elif i==5:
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
            elif i==6:
                wait('#refresh:enabled')
                print(text('#result')[:240]); assert 'Unavailable' not in text('#result')
                if loc('#save').count():
                    click('#save')
                    assert 'Remove' in text('#save')
                    click('#copy')
                    loc('#balance input').fill(lookup_mint)
                    click('#balance button')
                    wait('#balance button:enabled')
                    print('wallet',text('#balance-status')); assert 'slot' in text('#balance-status')
                else:errors.append('Mint lookup missing')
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
            p.goto(base)
            assert loc('#watch').count()==0
            assert lookup_mint not in loc('#launches').inner_html()
            p.goto(base+'coins/')
            wait('#watch tbody tr')
            click('#watch a');wait('#save');click('#save')
            assert 'Save coin' in text('#save')
        p.close()
    print('Errors',errors)
    assert not errors
    b.close()
