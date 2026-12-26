from pathlib import Path
import base64,json,hashlib
from solders.keypair import Keypair
from solders.transaction import VersionedTransaction
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
site=Path(__file__).resolve().parents[1]/'site'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}/'
user,reserve=str(Keypair().pubkey()),str(Keypair().pubkey())
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page(viewport={'width':1440,'height':1000})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.add_init_script("""window.phantom={solana:{connect:async()=>({publicKey:'"""+user+"""'}),signTransaction:async tx=>{window.requested=true;throw Error('User rejected')}}}""")
 headers={'Access-Control-Allow-Origin':'*'}
 def upload(route):
    raw=route.request.post_data_buffer
    assert len(raw)<107520
    id=base64.urlsafe_b64encode(hashlib.sha256(raw[2:66]).digest()).decode().rstrip('=')
    route.fulfill(json={'id':id},headers=headers)
 p.route('https://turbo.ardrive.io/tx',upload)
 def rpc(route):
    d=route.request.post_data_json
    method=d['method']
    assert method!='sendTransaction'
    if method=='getBalance': value=1000000000
    elif method=='getFeeForMessage':value=5000
    elif method=='simulateTransaction':
        tx=VersionedTransaction.from_bytes(base64.b64decode(d['params'][0]))
        assert str(tx.message.account_keys[0])==user
        value={'err':None,'logs':[],'accounts':[dict(owner='11111111111111111111111111111111',data=['','base64'],lamports=997543600,executable=False,rentEpoch=1)]}
    else:
        route.continue_()
        return
    route.fulfill(json=dict(jsonrpc='2.0',id=d['id'],result=dict(context=dict(slot=400000000),value=value)),headers=headers)
 p.route('https://solana-rpc.publicnode.com/**',rpc)
 p.route('https://api.mainnet-beta.solana.com/**',rpc)
 p.goto(base+'launch/')
 p.locator('#file').set_input_files({'name':'logo.png','mimeType':'image/png','buffer':p.locator('.logo').screenshot()})
 p.wait_for_selector('#picture')
 p.fill('#name','Browser test')
 p.fill('#symbol','TEST')
 p.fill('#first','0.01')
 p.fill('#reserve',reserve)
 p.click('#plan>button')
 p.click('#wallet-options button')
 p.click('#launch-primary')
 p.click('#execute')
 try:
    p.wait_for_selector('#approve:visible',timeout=27000)
    p.click('#approve')
    p.wait_for_selector('#send-status:has-text("canceled")',timeout=8000)
    assert p.evaluate('window.requested') and not errors
    print('Browser reached approval and rejected signing, no upload or payment.')
 finally:
    print(p.locator('#send-status').inner_text(),errors)
 b.close()
server.shutdown()
