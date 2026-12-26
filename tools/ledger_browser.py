"""Isolated wallet event tests. Test receipts are only returned by the Playwright routes."""
from pathlib import Path
import json,time,sys
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
from solders.signature import Signature
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'site')))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
wallets=[json.loads((root/'tools/asset.json').read_bytes())['reserveWallet'],*json.loads((root/'tools/tracking.json').read_bytes())['additionalWallets']]
mint=json.loads((root/'tools/launches.json').read_bytes())[0]['mint']
test_time=int(time.time())
def b58(raw):
    n=int.from_bytes(bytes.fromhex(raw),'big')
    out=''
    while n:
        n,i=divmod(n,58)
        out='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'[i]+out
    return out
token='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
def transfer(pid,kind,**info):
    return dict(programId=pid,parsed=dict(type=kind,info=info),stackHeight=3)
def record(wallet,buy,slot):
    sig=str(Signature.new_unique())
    ix=transfer(token,'burn',authority=wallet,mint=mint,account='ata',amount='1000000')
    legs=[]
    if buy:
        ix=dict(programId='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P',data=b58('38fc74089edfcd5f'),
               accounts=['g','f',mint,'curve','vault','ata',wallet],stackHeight=2)
        legs=[transfer(token,'transferChecked',source='vault',destination='ata',mint=mint,tokenAmount={'amount':'3000000'}),
              transfer('11111111111111111111111111111111','transfer',source=wallet,destination='curve',lamports=5000000)]
        if wallet==wallets[1]:
            legs.insert(0,ix)
            ix={'programId':'router'}
    return dict(slot=slot,blockTime=test_time,transaction=dict(signatures=[sig],message=dict(
        accountKeys=[dict(pubkey=wallet,signer=True),dict(pubkey='ata',signer=False)],instructions=[ix])),
        meta=dict(err=None,postTokenBalances=[dict(owner=wallet,mint=mint,accountIndex=1,uiTokenAmount={'decimals':6})],
                  innerInstructions=[dict(index=0,instructions=legs)]))
txs=[record(w,b,490000000+i) for i,(w,b) in enumerate([(wallets[0],True),(wallets[1],False),(wallets[1],True),(wallets[0],False)])]
sigs=[tx['transaction']['signatures'][0] for tx in txs]
headers={'Access-Control-Allow-Origin':'*'}
seen=set()
def rpc(route):
    d=route.request.post_data_json
    m=d['method']
    assert m!='sendTransaction'
    if m=='getSignaturesForAddress':
        addr,opts=d['params']
        seen.add(addr)
        assert opts['commitment']=='finalized'
        ids=[wallets.index(addr)] if addr in wallets and opts['limit']==100 else []
        value=[dict(signature=sigs[i],slot=txs[i]['slot'],err=None) for i in ids]
    elif m=='getTransaction' and d['params'][0] in sigs:
        assert d['params'][1]['maxSupportedTransactionVersion']>=1
        value=txs[sigs.index(d['params'][0])]
    else:return route.continue_()
    route.fulfill(json=dict(jsonrpc='2.0',id=d['id'],result=value),headers=headers)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='chrome')
 p=b.new_page()
 p.set_default_timeout(13000)
 p.add_init_script("""window.EventSource=undefined;window.WebSocket=class{
   constructor(){window.sock=this;this.streams=[];setTimeout(()=>this.onopen?.(),0)}
   send(s){this.streams.push(JSON.parse(s).params)}
   close(){}
 }""")
 def feed(route):route.fulfill(json=dict(revision=10,officialMint=mint),headers=headers)
 p.route('https://api.github.com/repos/cianmanrun/Ladder/contents/token.json*',feed)
 p.route('https://raw.githubusercontent.com/cianmanrun/Ladder/token-config/token.json*',feed)
 p.route('https://solana-rpc.publicnode.com/**',rpc)
 p.route('https://api.mainnet-beta.solana.com/**',rpc)
 p.goto(base+'history/',wait_until='domcontentloaded')
 p.wait_for_selector('#entries .entry:nth-child(2)')
 assert seen.issuperset(wallets)
 assert p.evaluate('sock.streams.map(x=>x[0].mentions[0])')==wallets
 assert p.evaluate('sock.streams.every(x=>x[1].commitment==="finalized")')
 def push(items):
    p.evaluate("""ids=>ids.forEach(signature=>sock.onmessage({data:JSON.stringify({method:'logsNotification',params:{result:{value:{err:null,signature}}}})}))""",items)
 push(sigs[2:]+sigs)
 p.wait_for_selector('#entries .entry:nth-child(4)')
 assert p.locator('#entries .entry').count()==4
 assert p.locator('#totals b').all_text_contents()==['0.01','6','2']
 for kind in ['Buyback','Burn']:
    p.locator('#filters button',has_text=kind).click()
    assert p.locator('#entries .entry').count()==2
    for w in wallets: assert p.locator('#entries .source a[href$="'+w+'"]').count()==1
 p.locator('#entries a:has-text("Verify")').first.click()
 p.wait_for_selector('#proof table')
 p.goto(base,wait_until='domcontentloaded')
 def series(route):
    route.fulfill(json={'candles':[dict(time=test_time-x,open=1,high=1,low=1,close=1) for x in (600,300,0)]},headers=headers)
 p.route('https://datapi.jup.ag/v2/charts/'+mint+'*',series)
 p.reload(wait_until='domcontentloaded')
 p.wait_for_selector('#entries .entry:nth-child(2)')
 push(sigs)
 p.wait_for_selector('#entries .entry:nth-child(4)')
 p.wait_for_selector('[data-buy-proof]',state='attached')
 assert p.locator('[data-buy-proof]').count()==2
 assert p.locator('[data-burn-proof]').count()==2
 print('Homepage received both wallets and both types of chart markers.')
 print('Two wallets: direct buy, nested buy, burns, live notifications, deduplication, totals, filters and proof passed.')
 b.close()
server.shutdown()
