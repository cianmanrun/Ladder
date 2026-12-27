"""Browser smoke test with public RPC and the finalized migration snapshot."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
from threading import Thread
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
root=Path(__file__).resolve().parents[1]
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(root/'site')))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 and sys.argv[1]!='local' else f'http://127.0.0.1:{server.server_port}/'
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel='chrome',headless=True)
    p=browser.new_page(viewport={'width':1440,'height':1050},color_scheme='light')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(18000)
    for path in ['', 'history/']:
        p.goto(base+path,wait_until='domcontentloaded')
        p.wait_for_function("()=>document.querySelector('#burn-share')?.textContent.includes('%') && /[0-9]/.test(document.querySelector('#sum-paid').textContent)")
        p.evaluate('document.fonts.ready')
        print(p.locator('#supply-burns').inner_text(),flush=True)
        assert p.locator('#boost-paid').inner_text()=='17.584506225'
        assert p.locator('#boost-bought').inner_text()==p.locator('#boost-burn').inner_text()=='74,948,727.077583'
        p.wait_for_selector('#totals b')
        assert p.locator('#totals b').all_text_contents()==p.locator('.burn-combined b').all_text_contents()
        if path:
            p.select_option('#wallet-filter','-3')
            assert p.locator('#totals b').all_text_contents()==['17.584506225','74,948,727.077583','74,948,727.077583']
            assert p.locator('#entries .boost').count()==12
            p.select_option('#wallet-filter','-1')
        p.click('#boost-toggle')
        panel=p.locator('#supply-burns')
        if out: panel.screenshot(path=str(out/'details.png'))
        urls=set()
        for i in range(6):
            items=p.locator('#boost-list a[href*="solscan.io/tx/"]')
            assert items.count()==5
            urls.update(items.evaluate_all('es=>es.map(e=>e.href)'))
            if i<5:p.click('#boost-next')
        assert len(urls)==30 and p.is_disabled('#boost-next')
        p.click('#boost-prev')
        assert p.locator('#boost-page').inner_text()=='5 / 6'
        p.click('#theme-toggle')
        for w in [980,820,791,768,430,390,360,320]:
            p.set_viewport_size({'width':w,'height':900})
            assert p.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),(path,w)
            if out and w==390:panel.screenshot(path=str(out/'mobile.png'))
        p.click('#boost-toggle')
        assert not p.is_visible('#boost-panel')
        p.set_viewport_size({'width':1440,'height':1050})
        if not path:
            p.wait_for_selector('#trace svg')
            print('BOOST price markers',p.locator('[data-boost-proof]').count())
        p.click('#theme-toggle')
    assert not errors,errors
    browser.close()
server.shutdown()
