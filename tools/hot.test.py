"""Browser-only config override. No repository writes, wallet connection, or orders."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
import time,sys,json
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
site=Path(__file__).resolve().parents[1]/'site'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
import os
mint=os.environ['MARKET_TEST_MINT']
test=''
errors=[]
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':1440,'height':980})
 p.add_init_script('''Object.defineProperty(navigator,'clipboard',{value:{writeText:async v=>{window.copied=v}}})''')
 p.on('pageerror',lambda e:errors.append(str(e)))
 config={'revision':1,'officialMint':None}
 def respond(route):
    route.fulfill(json=config,headers={'Access-Control-Allow-Origin':'*'})
 p.route('https://api.github.com/repos/cianmanrun/Ladder/contents/token.json*',respond)
 p.add_init_script("window.EventSource=class { constructor(){window.fakeWake=this} close(){} }")
 p.route('https://raw.githubusercontent.com/cianmanrun/Ladder/token-config/token.json*',respond)
 p.goto(base)
 p.wait_for_selector('html[data-token-revision]')
 p.evaluate("window.identity='same page'")
 print('before',p.locator('#ticker').inner_text(),p.locator('#market-cap').inner_text())
 def check(m):
    assert p.evaluate("window.identity")=='same page'
    for key in ['#trading','#trace','#gauge']:assert p.locator(key).get_attribute('data-mint')==m
    for key in ['.market-mint','#inspect-market']:
        href=p.locator(key).get_attribute('href')
        assert href.endswith(m) if m else href is None
    expected='https://pump.fun/'+('coin/'+m if m!=test else '')
    assert p.locator('.pump-buy').get_attribute('href')==expected
    assert p.locator('#burnone-x').get_attribute('href')=='https://x.com/burnonecoin'
 check(test)
 assert p.locator('.empty-plot').count()==2
 start=time.monotonic()
 config.update(revision=2,officialMint=mint)
 p.evaluate('window.fakeWake.onmessage()')
 p.wait_for_selector('html[data-token-revision="2"]')
 check(mint)
 print('Header, Pump and both chart bindings',round(time.monotonic()-start,3))
 p.wait_for_selector('#ledger #sync:has-text("No verified")')
 assert p.locator('#ledger .entry').count()==0
 print('Ledger',round(time.monotonic()-start,2))
 p.locator('.official-ca').click()
 assert p.evaluate('window.copied')==mint
 p.wait_for_selector('#trace svg')
 print('price series',round(time.monotonic()-start,2))
 p.wait_for_selector('#gauge svg')
 print('cap series',round(time.monotonic()-start,2))
 p.wait_for_selector('#refetch:enabled')
 assert p.locator('#ticker').inner_text()=='$BURNONE'
 assert p.locator('.empty-plot').count()==0
 print('new cap',p.locator('#cap-now').inner_text())
 config.update(revision=3,officialMint='invalid')
 p.evaluate("window.dispatchEvent(new Event('online'))")
 p.wait_for_timeout(450)
 check(mint)
 config.update(revision=1,officialMint=None)
 p.evaluate("window.dispatchEvent(new Event('online'))")
 p.wait_for_timeout(400)
 check(mint)
 p.context.set_offline(True)
 p.evaluate("window.dispatchEvent(new Event('online'))")
 p.wait_for_timeout(400)
 check(mint)
 config.update(revision=4,officialMint=None)
 p.context.set_offline(False)
 p.wait_for_selector('html[data-token-revision="4"]')
 check(test)
 assert p.locator('#trace svg,#gauge svg').count()==0
 assert p.locator('.empty-plot').count()==2
 assert p.locator('.official-ca').is_disabled()
 assert p.locator('#totals').is_hidden() and p.locator('#entries').inner_text()==''
 assert not errors,errors
 print('reset, stale config, invalid address, offline, reconnect, copy, X passed')
 b.close()
server.shutdown()
