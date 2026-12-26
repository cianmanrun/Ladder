from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from pathlib import Path
from threading import Thread
import sys
root=Path(__file__).resolve().parents[1]/'site'
class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Handler,directory=str(root)))
Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome',headless=True)
 for w,h in [(1440,990),(390,844)]:
  p=b.new_page(viewport={'width':w,'height':h},locale='en-US')
  p.on('pageerror',lambda e:print(e))
  p.goto('http://127.0.0.1:'+str(server.server_port)+'/'+(sys.argv[1] if len(sys.argv)>1 else ''))
  p.wait_for_timeout(700)
  p.screenshot(path=str(root.parent.parent/f'OD-{w}.png'))
 b.close()
