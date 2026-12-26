from playwright.sync_api import sync_playwright,expect
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from functools import partial
from threading import Thread
import sys
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'site')))
Thread(target=server.serve_forever,daemon=True).start()
url=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 errors=[]
 for w in (1440,390):
  p=b.new_page(viewport={'width':w,'height':925})
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.goto(url,wait_until='domcontentloaded')
  p.wait_for_selector('#gauge path[data-cap="actual"][d*="L"]',timeout=18000)
  p.wait_for_timeout(1100)
  for key in ['24h','1h','6h','7d']:
   if key!='24h':
    p.click('[data-window="'+key+'"]')
    p.wait_for_timeout(140)
   for scale in ['log','linear']:
    p.click('#cap-mode [data-scale="'+scale+'"]')
    paths=p.locator('#gauge [data-cap]').evaluate_all('els=>els.map(e=>[Math.round(e.getTotalLength()),e.getAttribute("d").split("L").length])')
    assert len(paths)==2 and all(x>120 and k>2 for x,k in paths),(key,paths)
    assert p.evaluate('document.body.scrollWidth<=innerWidth')
    print(w,key,scale,p.inner_text('#cap-window'),paths,flush=True)
    if key=='24h' and scale=='log':
     p.locator('#gauge').screenshot(path=str(root/f'.state/right-{w}.png'))
     p.locator('#gauge').hover(position={'x':70,'y':90})
     assert p.locator('#cap-probe circle').count()==2
     assert p.locator('#cap-slot').get_attribute('href').startswith('https://solscan.io/block/')
  p.close()
 assert not errors, errors
 b.close()
