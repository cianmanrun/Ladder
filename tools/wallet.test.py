from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from pathlib import Path
import sys
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
site=Path(__file__).resolve().parents[1]/'site'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':390,'height':900})
 p.set_default_timeout(9000)
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda m:errors.append(m.text[:180]) if 'Content Security Policy' in m.text else None)
 p.add_init_script("""window.phantom={solana:{connect:async()=>{throw Error("Wallet request rejected")},signTransaction:()=>{throw Error('unexpected signing')}}}""")
 p.goto(base+'launch/')
 print(p.evaluate("""async()=>{const m=await import('./../wallet.js?v=bo9');const make=await m.itemFactory();const item=await make(new TextEncoder().encode("test"),"text/plain");return [item.id.length,item.getRaw().length,[...m.wallets().keys()]]}"""))
 print(p.evaluate("""async()=>{const r=await fetch('https://turbo.ardrive.io/');return (await r.json()).freeUploadLimitBytes}"""))
 p.locator('#file').set_input_files({'name':'logo.png','mimeType':'image/png','buffer':p.locator('.logo').screenshot()})
 p.wait_for_selector('#picture')
 p.fill('#name','Supply study')
 p.fill('#symbol','ABC')
 p.fill('#first','0.1')
 p.fill('#reserve','11111111111111111111111111111111')
 p.click('#plan>button')
 p.click('#connect')
 p.click('#wallets button')
 p.wait_for_selector('#send-status:has-text("canceled")')
 assert not errors,errors
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 p.click('#back')
 p.goto(base+'coins/')
 p.wait_for_selector('#launch-records')
 p.wait_for_timeout(1200)
 print(p.locator('#launches').inner_text()[:180])
 assert not errors,errors
 b.close()
server.shutdown()
