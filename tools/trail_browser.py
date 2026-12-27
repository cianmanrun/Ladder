"""Check the live wallet trail and its shareable links. Read-only."""
from playwright.sync_api import sync_playwright
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
from threading import Thread
import csv,sys
site=Path(__file__).resolve().parents[1]/'site'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 and sys.argv[1]!='local' else f'http://127.0.0.1:{server.server_port}/'
shots=Path(sys.argv[2]) if len(sys.argv)>2 else None
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    p=b.new_page(viewport={'width':1420,'height':1050},permissions=['clipboard-read','clipboard-write'],reduced_motion='reduce')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.set_default_timeout(20000)
    p.goto(base+'analytics/#trail',wait_until='domcontentloaded')
    p.locator('#tr-status',has_text='Finalized slot').wait_for()
    print(p.locator('#tr-stats').inner_text(),p.locator('#tr-supply').inner_text(),flush=True)
    if shots:p.screenshot(path=str(shots/'wallets.png'))
    p.locator('#an-compare summary').click()
    p.select_option('#an-first','3')
    p.select_option('#an-second','7')
    assert '3.85×' in p.inner_text('#an-result')
    p.click('#an-swap')
    assert '0.26×' in p.inner_text('#an-result')
    p.select_option('#tr-type','open')
    p.select_option('#tr-wallet',index=1)
    if p.locator('#tr-list button').count():
        assert all('Buyback' in text and 'Wallet 1' in text for text in p.locator('#tr-list button').all_inner_texts())
        assert 'without a later burn' in p.inner_text('#tr-detail')
    else:
        assert 'No receipts' in p.inner_text('#tr-list')
    p.click('#tr-clear')
    p.click('#tr-next')
    p.click('#tr-prev')
    p.select_option('#tr-type','Burn')
    p.locator('[data-related]').first.click()
    assert 'Buyback' in p.inner_text('#tr-detail')
    p.click('#tr-copy')
    url=p.evaluate('navigator.clipboard.readText()')
    assert 'receipt=' in url
    p.fill('#tr-search','this-does-not-exist')
    assert 'No receipts' in p.inner_text('#tr-list')
    p.click('#tr-clear')
    with p.expect_download() as event:p.click('#tr-export')
    with event.value.path().open() as f:
        data=list(csv.DictReader(f))
    assert sum(int(r['base_units']) for r in data if r['buy_signature'] and r['burn_signature'])>0
    p.goto(base+'history/',wait_until='domcontentloaded')
    p.locator('#entries a',has_text='Trace').first.click()
    p.wait_for_selector('#tr-copy')
    assert p.locator('#tr-copy').get_attribute('href')==p.url
    p.goto(base+'analytics/',wait_until='domcontentloaded')
    p.goto(url,wait_until='domcontentloaded')
    p.wait_for_selector('#tr-copy')
    assert p.locator('#tr-copy').get_attribute('href')==url
    p.click('#tr-detail [data-seek]')
    assert url.split('receipt=')[1].split('.')[0] in p.locator('#an-event a[href*="/tx/"]').get_attribute('href')
    p.locator('#receipt-trail').scroll_into_view_if_needed()
    if shots:p.locator('#receipt-trail').screenshot(path=str(shots/'trace.png'))
    for w in [1440,1120,960,851,820,768,760,690,681,650,414,390,360,320]:
        p.set_viewport_size({'width':w,'height':960})
        p.wait_for_timeout(70)
        if w==390 and shots:
            p.evaluate("document.querySelector('#trail').scrollIntoView({behavior:'instant'})")
            p.screenshot(path=str(shots/'mobile.png'))
        if p.evaluate('document.documentElement.scrollWidth>innerWidth+1'):errors.append(('overflow',w))
    print('Filters, compare, export, share, trace, replay and layout checks',errors)
    assert not errors
    b.close()
server.shutdown()
