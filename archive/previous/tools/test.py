"""Smoke tests for a local build or the published /Ladder/ site."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
import sys, json, re

root=Path(__file__).resolve().parents[1]/'site'
if len(sys.argv)>1:
    base=sys.argv[1].rstrip('/')+'/'
else:
    class Handler(SimpleHTTPRequestHandler):
        def log_message(self,*args):pass
    http=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)))
    Thread(target=http.serve_forever,daemon=True).start()
    base=f'http://127.0.0.1:{http.server_port}/'
coins=json.loads((root/'api/pad/list.json').read_bytes())['list']
links=['','coins/','launch/']+['c/'+c['mint']+'/' for c in coins]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    errors=[]
    for width,height in [(1440,940),(390,844)]:
        context=b.new_context(viewport={'width':width,'height':height},locale='en-US',permissions=['clipboard-read','clipboard-write'])
        p=context.new_page()
        p.set_default_timeout(6500)
        p.on('pageerror', lambda e:errors.append(str(e)))
        p.on('response', lambda r:errors.append((r.status,r.url)) if r.status>=400 and r.url.startswith(base) else None)
        p.on('request',lambda r:errors.append(r.url) if r.method!='GET' and r.url!='https://solana-rpc.publicnode.com/' else None)
        for path in links:
            r=p.goto(base+path,wait_until="load",timeout=20000)
            assert r.status==200, (path,r.status)
            p.locator('.snapshot').first.wait_for()
            if path=='' or path.startswith('c/'):
                p.locator('#chart svg path').first.wait_for()
                assert p.locator('#big .g').count()==20
                if path=='':
                    p.locator('#ml a').first.wait_for()
                    assert p.locator('#ml a').count()==len(coins)
                for rng in (['15m','6h','24h','all','1h'] if not path else ['15m','all','1h']):
                    with p.expect_response(lambda r:r.url.endswith('/'+rng+'.json')) as fetched:
                        p.locator(f'#tabs button[data-r="{rng}"]').click()
                    assert fetched.value.ok
                p.locator('#big .g').first.press('Enter')
                assert 'Rung 1' in p.locator('#rung').inner_text()
                if p.locator('#more').is_visible():p.locator('#more').click()
                n=p.evaluate('JSON.parse(document.querySelector("#d0").textContent).moves.length')
                assert p.locator('[data-t]').count()==n
                p.locator('#ca' if not path else '#meta button').click()
                assert p.evaluate('navigator.clipboard.readText()')==p.evaluate('JSON.parse(document.querySelector("#d0").textContent).mint')
                if width==1440:
                    p.locator('#go').click()
                    p.locator('#go:enabled').wait_for(timeout=37000)
                    print('proof',p.locator('#say').inner_text())
                    if not path:
                        p.locator('#bi').fill('CQgjZ2jiJgiP9hjp9Fz2CDf8bWyrg4CbRxZxYCP6QGzE')
                        p.locator('#bf button').click()
                        p.locator('#fi').fill('4MXBHE2wsq96Yb8AWfTALkBnj61SrU69dKJQFNm5pump')
                        p.locator('#ff button').click()
                        p.locator('#bf button:enabled').wait_for(timeout=37000)
                        p.locator('#ff button:enabled').wait_for(timeout=20000)
                        print('lookups',p.locator('#bs').inner_text(),p.locator('#fr').inner_text())
            elif path=='coins/':
                for tab in p.locator('#sort button').all():
                    tab.click()
                    assert p.locator('#list a').count()==len(coins)
            else:
                p.locator('#name').fill("Sample")
                p.locator('#sym').fill("ab#c")
                assert p.locator('#sym').input_value()=='ABC'
                p.locator('#buy').fill('0.2')
                assert '0.215 SOL' in p.locator('#ct').inner_text()
                p.locator('#file').set_input_files(str(root/'img/og.png'))
                p.locator('#pi').wait_for()
                p.locator('#go').click()
                p.locator('dialog[open]').wait_for()
                p.locator('#wx').click()
            p.evaluate('window.scrollTo({top:0,behavior:"instant"})')
            p.wait_for_timeout(180)
            assert p.evaluate('document.documentElement.scrollWidth')<=width
            broken=p.evaluate('Array.from(document.images).filter(i=>i.src && !i.naturalWidth && i.loading!=="lazy").map(i=>i.src)')
            assert not broken,broken
            print(width,path[:10],p.title(), 'OK')
            if path in ['', 'coins/', 'launch/'] or path==links[3]:
                p.screenshot(path=str(root.parent.parent/f"Ladder-{width}-{links.index(path)}.png"))
        context.close()
    print('Errors',errors)
    assert not errors
    b.close()
