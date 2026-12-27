"""Exercise theme persistence, first paint, responsive headers and chart colors."""
from functools import partial
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from playwright.sync_api import sync_playwright
import sys
site=Path(__file__).resolve().parents[1]/'site'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(site)))
Thread(target=server.serve_forever,daemon=True).start()
base=sys.argv[1] if len(sys.argv)>1 and sys.argv[1]!='local' else f'http://127.0.0.1:{server.server_port}/'
out=Path(sys.argv[2]) if len(sys.argv)>2 else None
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True)
    ctx=b.new_context(viewport={'width':1440,'height':910},color_scheme='light',reduced_motion='reduce')
    p=ctx.new_page()
    errors=[]
    p.set_default_timeout(18000)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text[:120]) if 'violates' in m.text and 'script-src' in m.text else None)
    p.add_init_script("requestAnimationFrame(()=>{window.firstTheme=document.documentElement.dataset.theme})")
    def snap(name):
        if out:p.screenshot(path=str(out/(name+'.png')))
    def check(t):
        assert p.locator('html').get_attribute('data-theme')==t
        assert p.locator('#theme-toggle').get_attribute('aria-pressed')==str(t=='dark').lower()
        assert p.locator('body').evaluate('e=>getComputedStyle(e).backgroundColor')==('rgb(16, 17, 18)' if t=='dark' else 'rgb(255, 255, 255)')
    def visit(path):
        p.goto(base+path,wait_until='domcontentloaded')
        p.evaluate('document.fonts.ready')
        p.wait_for_timeout(120)
    def resize(w):
        p.set_viewport_size({'width':w,'height':910})
        p.wait_for_timeout(60)
    visit('')
    check('light')
    p.emulate_media(color_scheme='dark')
    p.wait_for_timeout(100)
    check('light')
    visit('')
    check('light')
    assert p.evaluate('window.firstTheme') != 'dark'
    p.emulate_media(color_scheme='light')
    p.locator('#theme-toggle').click()
    p.reload(wait_until='domcontentloaded')
    check('dark')
    p.wait_for_selector('#gauge path[data-cap="actual"]',state='attached')
    p.wait_for_selector('#trace svg')
    p.wait_for_timeout(700)
    snap('home')
    print('Actual line',p.locator('#gauge path[data-cap="actual"]').first.evaluate('e=>getComputedStyle(e).stroke'),flush=True)
    for w in [1440,1201,1150,1121,1060,1001,1000,981,960,936,880,851,850,768,601,600,540,521,520,460,446,445,430,414,411,410,401,400,390,380,375,366,365,360,345,320]:
        resize(w)
        sizes=p.evaluate("""()=>{let h=document.querySelector('.top'),a=h.querySelector('.actions');return [document.documentElement.scrollWidth-innerWidth,h.scrollWidth-h.clientWidth,Math.ceil(a.getBoundingClientRect().right-innerWidth),Math.round(h.querySelector('.logo').getBoundingClientRect().height)]}""")
        if max(sizes[:3])>1 or sizes[3]>40:errors.append(('header',w,sizes))
        if w in [390,851,320]:snap('home-'+str(w))
    resize(390)
    p.click('#menu')
    p.wait_for_selector('#nav.open')
    snap('menu')
    p.locator('#nav a',has_text='Analytics').click()
    p.wait_for_selector('#an-bars button')
    check('dark')
    snap('analytics-mobile')
    resize(1440)
    p.locator('#replay').scroll_into_view_if_needed()
    if out:p.locator('#replay').screenshot(path=str(out/'replay.png'))
    for path in ['rules/','coins/','history/','proof/','coin/','rewards/','launch/']:
        visit(path)
        check('dark')
        if p.evaluate("window.firstTheme")== 'light':errors.append(('wrong first render',path))
        snap(path.strip('/'))
        resize(360)
        if p.evaluate('document.documentElement.scrollWidth>innerWidth+1'):errors.append(('overflow',path))
        resize(1440)
    p.locator('#wallet-picker').evaluate('d=>d.showModal()')
    snap('dialog')
    p.keyboard.press('Escape')
    p.focus('#theme-toggle')
    p.keyboard.press('Space')
    check('light')
    q=ctx.new_page()
    q.goto(base+'rules/',wait_until='domcontentloaded')
    q.locator('#theme-toggle').click()
    p.wait_for_selector('html[data-theme="dark"]')
    check('dark')
    q.close()
    standalone=b.new_page(color_scheme='dark')
    standalone.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw new Error('blocked')}})")
    standalone.goto(base+'proof/',wait_until='domcontentloaded')
    assert standalone.locator('html').get_attribute('data-theme')=='light'
    standalone.locator('#theme-toggle').click()
    assert standalone.locator('html').get_attribute('data-theme')=='dark'
    print('9 pages, light default on both OS themes, override, refresh, keyboard, blocked storage, cross-tab sync, 36 widths',errors,flush=True)
    b.close()
    assert not errors
server.shutdown()
