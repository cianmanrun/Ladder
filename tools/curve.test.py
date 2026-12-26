"""Browser-only override for non-indexed markets. Reads live SOL/USD and the real launch curve."""
from pathlib import Path
import json,sys,time
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'site')))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
mint=json.loads((root/'tools/launches.json').read_text())[0]['mint']
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page()
 p.set_default_timeout(22000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 config=dict(officialMint=None,revision=1)
 def feed(route):route.fulfill(json=config,headers={'Access-Control-Allow-Origin':'*'})
 p.route('https://api.github.com/repos/cianmanrun/Ladder/contents/token.json*',feed)
 p.route('https://raw.githubusercontent.com/cianmanrun/Ladder/token-config/token.json*',feed)
 p.route('https://datapi.jup.ag/v2/charts/'+mint+'*',lambda route:route.abort())
 p.route('https://api.dexscreener.com/tokens/v1/solana/'+mint+'*',lambda route:route.abort())
 p.add_init_script("window.EventSource=undefined")
 p.goto(base,wait_until='domcontentloaded')
 p.wait_for_selector('html[data-token-revision="1"]')
 start=time.monotonic()
 config.update(officialMint=mint,revision=2)
 p.wait_for_selector('html[data-token-revision="2"]')
 print('No SSE, config change',round(time.monotonic()-start,2))
 assert p.locator('.pump-buy').get_attribute('href').endswith(mint)
 p.wait_for_selector('#gauge svg')
 print('Chain estimate',p.inner_text('#cap-now'),p.inner_text('#series-status'),round(time.monotonic()-start,2))
 p.wait_for_selector('#trace svg')
 assert 'Pump curve' in p.inner_text('#series-status')
 print('Two observed prices',round(time.monotonic()-start,2))
 assert not errors,errors
 b.close()
server.shutdown()
