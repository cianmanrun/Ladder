from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from threading import Thread
from functools import partial
from playwright.sync_api import sync_playwright,expect
import json,sys
root=Path(__file__).resolve().parents[1]
class Quiet(SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'site')))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
rows=json.loads((root/'tools/launches.json').read_bytes())
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':1360,'height':930},permissions=['clipboard-read','clipboard-write'])
 p.set_default_timeout(12000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.goto(base+'rewards/',wait_until='domcontentloaded')
 p.wait_for_selector('#lookup-reward button:enabled')
 p.screenshot(path=str(root/'.state/reward-page.png'),full_page=True)
 p.fill('#r-input','bad-data');p.click('#lookup-reward button')
 assert 'Enter a Solana' in p.inner_text('#r-status')
 p.click('#examples button')
 expect(p.locator('#r-status')).not_to_contain_text('Reading',timeout=24000)
 print(p.inner_text('#r-status'),errors,flush=True)
 assert p.locator('#r-result').is_visible()
 assert rows[-1]['mint'] in p.inner_text('#r-detail')
 p.click('#r-share')
 assert rows[-1]['signature'] in p.evaluate("navigator.clipboard.readText()")
 with p.expect_download() as dl:p.click('#r-file')
 assert json.loads(dl.value.path().read_bytes())['reserve']==rows[-1]['reserve']
 for width in [1440,1100,981,921,851,769,390,320]:
  p.set_viewport_size({'width':width,'height':900})
  p.wait_for_timeout(150)
  assert p.evaluate('document.body.scrollWidth<=innerWidth'),width
  if width>850:
   assert p.evaluate("document.querySelector('nav').getBoundingClientRect().right<document.querySelector('.actions').getBoundingClientRect().left"),width
  if width==390:p.screenshot(path=str(root/'.state/reward-mobile.png'),full_page=True)
 p.click('#r-project')
 p.wait_for_selector('#check-reward')
 assert rows[-1]['signature'] in p.locator('#check-reward').get_attribute('href')
 p.click('#check-reward')
 p.wait_for_selector('#r-result')
 assert not errors,errors
 print('Verified mainnet receipt, report, clipboard, export, coin link and 8 widths.')
 b.close()
