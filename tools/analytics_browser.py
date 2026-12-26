"""Read-only UX checks. Optional positional argument is the public site root."""
import sys, json, csv, io
from pathlib import Path
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright
site=Path(__file__).resolve().parents[1]/'site'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass
server=ThreadingHTTPServer(('127.0.0.1',0), partial(Quiet,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 and sys.argv[1]!='local' else f'http://127.0.0.1:{server.server_port}/'
shots=Path(sys.argv[2]) if len(sys.argv)>2 else None
feed=json.loads((site/'ledger-seed.json').read_bytes())
errors=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    p=b.new_page(viewport={'width':1440,'height':950},reduced_motion='reduce')
    p.set_default_timeout(14000)
    p.on('pageerror',lambda exc:errors.append(str(exc)))
    p.on('response',lambda r:errors.append(r.url) if r.status>=400 and r.url.startswith(base) else None)
    p.goto(base,wait_until='domcontentloaded')
    p.locator('nav a',has_text='Analytics').click()
    p.wait_for_selector('#an-bars button')
    p.evaluate('document.fonts.ready')
    print(p.title(),p.locator('#an-state').inner_text(),flush=True)
    assert p.locator('#an-bars button').count()>=8
    if shots: p.screenshot(path=str(shots/'analysis.png'))
    for i,expected in [(0,'0.989'),(3,'0.535'),(7,'2.058')]:
        bar=p.locator('#an-bars button').nth(i)
        bar.click()
        assert bar.locator('.wide').inner_text()==expected
    p.locator('#an-summary').click()
    p.wait_for_selector('#an-parts a[href*="solscan.io/tx/"]')
    p.locator('[data-frame]').first.click()
    assert 'Buyback' in p.locator('#an-event').inner_text()
    p.locator('#an-range').press('Home')
    p.wait_for_function("document.querySelector('#an-step').textContent.startsWith('Event 1 /')")
    assert '$1,000,000,000' in p.locator('#an-event').inner_text()
    p.locator('#an-skip').click()
    assert p.locator('#an-event a[href*="proof/?sig="]').count()==1
    p.locator('#an-forward').click()
    p.locator('#an-back').click()
    p.locator('#an-speed').select_option('5')
    start=p.locator('#an-step').inner_text()
    p.locator('#an-play').click()
    p.wait_for_timeout(500)
    p.locator('#an-play').click()
    assert p.locator('#an-step').inner_text()!=start
    p.locator('#an-range').press('End')
    assert p.locator('#an-play').inner_text()=='Replay'
    assert p.locator('#an-range').evaluate("e=>e.style.getPropertyValue('--pc')")=='100%'
    if shots:p.locator('#replay').screenshot(path=str(shots/'replay.png'))
    with p.expect_download() as event: p.locator('#an-export').click()
    rows=list(csv.DictReader(io.StringIO(event.value.path().read_text())))
    signatures={r['signature'] for r in rows}
    assert {r['sig'] for r in feed['rows'] if r['kind']=='Buyback'}<=signatures
    for sig in signatures:
        alloc=[r for r in rows if r['signature']==sig]
        assert sum(int(r['allocated_lamports']) for r in alloc)==int(alloc[0]['full_swap_lamports'])
    p.evaluate("window.scrollTo(0,0)")
    for w in [1440,1121,1024,971,960,865,851,850,801,768,690,650,430,390,360,320]:
        p.set_viewport_size({'width':w,'height':920})
        p.wait_for_timeout(55)
        overflow=p.evaluate("document.documentElement.scrollWidth-innerWidth")
        if overflow>1: errors.append((w,overflow))
        if w>850 and p.evaluate("document.querySelector('.top').scrollWidth>document.querySelector('.top').clientWidth+1"):
            errors.append(('header',w))
        if w==390 and shots:p.screenshot(path=str(shots/'mobile.png'))
    p.locator('#menu').click()
    assert p.locator('nav a[aria-current]').inner_text()=='Analytics'
    print('Allocation CSV, interval details, receipt links, timeline, keyboard, 16 widths:',len(signatures),'purchases',errors)
    b.close()
server.shutdown()
assert not errors,errors
