from pathlib import Path
import sys, tempfile
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
site=Path(__file__).resolve().parents[1]/'site'
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 else f'http://127.0.0.1:{server.server_port}/'
out=Path(tempfile.gettempdir())
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    fallback=b.new_page(java_script_enabled=False)
    fallback.goto(base+'coins/',wait_until='load')
    assert fallback.locator('#launch-records .launch-art img').count()>=3
    assert fallback.locator('#launch-records .launch-ca a').count()>=3
    assert fallback.locator('#launch-records .launch-name').first.get_attribute('href').find('&launch=')>0
    fallback.close()
    p=b.new_page(permissions=['clipboard-write','clipboard-read'])
    p.set_default_timeout(12000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.add_init_script("""const events=new Map()
    window.phantom={solana:{connect:async()=>({publicKey:'11111111111111111111111111111111'}),disconnect:async()=>{window.closedCount=(window.closedCount||0)+1},signTransaction(){throw Error('unexpected signature')},on:(n,f)=>events.set(n,f),off:n=>events.delete(n)}}
    window.switchWallet=()=>events.get('accountChanged')?.('changed')
    """)
    for url in ['coins/','']:
        p.goto(base+url,wait_until='domcontentloaded')
        p.wait_for_selector('.launch-art img')
        p.wait_for_selector('[data-funds]:not(:empty)')
        assert p.locator('.launch-art img').count()>=3
        if url:
            p.wait_for_selector('#launch-checked:has-text("Checked")')
            old=p.inner_text('#launch-checked')
            p.wait_for_timeout(1050)
            with p.expect_request(lambda req: req.method=='POST' and 'getSignaturesForAddress' in (req.post_data or '')):
                p.click('#launch-refresh')
            p.wait_for_selector('#launch-refresh:enabled')
            assert old!=p.inner_text('#launch-checked') and 'Checked' in p.inner_text('#launch-checked')
        btn=p.locator('.copy-mint').first
        btn.click()
        assert p.evaluate('navigator.clipboard.readText()')==btn.get_attribute('data-mint')
        for width in [1360,1024,768,681,390,320]:
            p.set_viewport_size(dict(width=width,height=920))
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
            if url and width in [1360,390,768]:p.locator('#launches').screenshot(path=str(out/f'burn-rows-{width}.png'))
        if url:
            p.locator('.launch-name').first.click()
            p.wait_for_selector('.launch-heading img')
            assert p.locator('#reserve-link a').count()==3
    for width in [1360,390]:
        p.set_viewport_size(dict(width=width,height=900))
        p.goto(base+'launch/',wait_until='domcontentloaded')
        p.fill('#name','Keep me')
        assert p.inner_text('#launch-primary')=='Connect wallet'
        for cycle in ['manual','changed']:
            p.click('#launch-primary')
            p.click('#wallet-options button')
            p.wait_for_selector('#active-wallet:visible')
            assert p.inner_text('#launch-primary')=='Review launch'
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
            if cycle=='manual':
                p.click('#disconnect')
                assert p.evaluate('window.closedCount')==1
            else:p.evaluate('switchWallet()')
            assert p.inner_text('#launch-primary')=='Connect wallet'
            assert p.input_value('#name')=='Keep me'
            assert p.locator('#active-wallet').is_hidden()
    assert not errors,errors
    print('Home, coins, full CA copy, details, wallet, disconnect, account switch, drafts and widths passed.')
    b.close()
server.shutdown()
