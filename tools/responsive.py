from pathlib import Path
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
site=Path(__file__).resolve().parents[1]/'site'
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel="chrome",headless=True)
 p=b.new_page(locale='en-US')
 issues=[]
 for path in ['','rules/','coins/','proof/','history/','launch/','c/4MXBHE2wsq96Yb8AWfTALkBnj61SrU69dKJQFNm5pump/']:
  p.goto(f'http://127.0.0.1:{server.server_port}/'+path)
  p.wait_for_timeout(220)
  for w in [320,360,390,414,480,680,768,850,851,960,1024,1280,1600]:
   p.set_viewport_size({'width':w,'height':955})
   p.wait_for_timeout(42)
   overflow=p.evaluate('document.documentElement.scrollWidth-window.innerWidth')
   if overflow>1:issues.append((path,w,overflow))
   if path=='' and w in [320,414,768,851,1024,1280]:p.screenshot(path=str(site.parent.parent/f'OD-review/home-{w}.png'))
  if path=='rules/':
   assert '0.24192 SOL' in p.locator('#fee-model').inner_text()
   p.fill('#budget','0.25')
   assert '0.05 SOL' in p.locator('#fee-model').inner_text()
  print('Checked',path)
 print(issues)
 assert not issues
 b.close()
