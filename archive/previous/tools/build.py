"""Build the read-only Pages copy from the archived public responses. No network needed."""
from pathlib import Path
import hashlib, json, re, zipfile
from datetime import datetime, timezone

ROOT=Path(__file__).resolve().parents[1]
SITE=ROOT/'site'
source=zipfile.ZipFile(ROOT/'archive/ladderx-public.zip')
hashes=json.loads((ROOT/'archive/manifest.json').read_bytes())
assert set(hashes)==set(source.namelist())
def put(path,data):
    dest=SITE/path
    dest.parent.mkdir(parents=True,exist_ok=True)
    dest.write_bytes(data if isinstance(data,bytes) else data.encode('utf-8'))

def text(path):
    return source.read(path).decode('utf-8')

def embedded(html):
    return json.loads(re.search(r'<script id="d0" type="application/json">(.*?)</script>',html)[1])

def page(name):
    s=text(name)
    prefix='../'*name.count('/') or './'
    d=embedded(s)
    date=datetime.fromtimestamp(d.get('now',listing['now'])/1000,timezone.utc).strftime('%Y-%m-%d %H:%M UTC')
    public_path=name.removesuffix('index.html').rstrip('/')
    url='https://ladderx.lol/'+public_path
    s=re.sub(r'(src|href)="/([^"]*)"',lambda m:m[1]+'="'+prefix+m[2]+('/' if m[2] in ['launch','coins'] else '')+'"',s)
    s=s.replace('content="https://ladderx.lol/', 'content="https://cianmanrun.github.io/Ladder/')
    notice=f'<aside class="snapshot wrap">Unofficial archive · {date} · <a href="{url}" target="_blank" rel="noopener noreferrer">Source</a></aside>'
    s=s.replace('</header>', '</header>\n'+notice)
    s=s.replace('<head>', '''<head>
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' https://solana-rpc.publicnode.com https://api.dexscreener.com; object-src 'none'; base-uri 'none'; form-action 'none'">''')
    s=s.replace('</head>',f'<link rel="stylesheet" href="{prefix}archive.css">\n</head>')
    s=s.replace('<span>This page</span><span>Solana</span>', '<span>Archive</span><span>Solana now</span>')
    if 'moves' in d:
        s=s.replace('>Show more</button>',f'>Show more</button>\n    <p class="history"><a href="{prefix}transactions/{d["mint"]}.csv" download>Download on-chain history (CSV)</a></p>')
    if name=='index.html':
        s=s.replace('<form id="bf">','<p class="snapshot">Live wallet balance compared with the archived supply. No signatures.</p><form id="bf">')
    if name=='launch/index.html':
        s=s.replace('<button id="go" disabled>Connect a wallet</button>', '''<button id="go" type="submit">Review launch</button>''')
        s=s.replace('<form id="form" novalidate>', '''<p class="snapshot">Local preview only. Nothing you enter is uploaded. Connect a wallet and submit on the original site.</p>
      <form id="form" novalidate>''')
        s=s.replace('<dialog id="wl"><h2>Choose a wallet</h2><div id="wls"></div>', '''<dialog id="wl"><h2>Launch preview</h2><div id="wls"></div><p>Choose a wallet on ladderx.lol and re-enter your details there. No data is sent from this preview.</p><a class="btn" href="https://ladderx.lol/launch" target="_blank" rel="noopener noreferrer">Open ladderx.lol/launch</a>''')
        s=s.replace('This page needs JavaScript to talk to your wallet.', 'Enable JavaScript for the local preview.')
    return s

def chart_js(is_home):
    path='"./api/line/" + want + ".json"' if is_home else '"../../api/pad/line/" + M + "/" + want + ".json"'
    return '''
async function line() {
  const want = range;
  try {
    const r = await fetch('''+path+''');
    if (!r.ok) throw Error("Snapshot unavailable");
    const data = await r.json();
    if (want === range) { chart = data; show(); }
  } catch {
    if (want === range) put($("#where"), "Chart unavailable. Select a range to retry.");
  }
}
show();
line();
'''

def script(name):
    s=text(name).replace('from "/pad/ladder.js"', 'from "./ladder.js"').replace('from "/ladder.js"', 'from "./ladder.js"')
    if name=='pad/launch.js':
        return (SITE.parent/'tools/preview.js').read_text(encoding='utf-8')
    if name=='pad/coins.js':
        s=s.split('show(); (async () =>')[0]+'show();\n'
        return s.replace('href="/c/${c.mint}"','href="../c/${c.mint}/"').replace('src="${esc(c.pic)}"', 'src="..${esc(c.pic)}"')
    if name not in ('app.js','pad/coin.js'):return s
    s=s.split('async function poll()')[0].replace('await poll();','').replace('Date.now() + skew - t', 'd.now - t')
    s=s.replace('Not the same yet. Something moved in the last few seconds, so ask again.', 'Current on-chain balances differ from this snapshot.')
    s=s.replace('if (d.cx) a(d.cx, "X");',r'if (d.cx && /^https:\/\//i.test(d.cx)) a(d.cx, "X");')
    s=s.replace('p.src = d.pic;', 'p.src = "../.." + d.pic;')
    if name=='app.js':
        s=s.replace('fetch("/api/pad/list", { cache: "no-store" })','fetch("./api/pad/list.json")').replace('href="/c/${safe(c.mint)}"', 'href="./c/${safe(c.mint)}/"').replace('src="${safe(c.pic)}"', 'src=".${safe(c.pic)}"')
        s=s.split('made(); setInterval')[0]+'made();\n'
        s=s.replace('const r = await fetch("/api/find?m=" + m), c = await r.json(); if (!r.ok) put(out, c.error); else if (!(c.cap > 0)) put(out, "That coin has no price in SOL right now.");', '''const r = await fetch("https://api.dexscreener.com/tokens/v1/solana/" + m, {signal: AbortSignal.timeout(12000)});
    if (!r.ok) throw Error("Lookup failed");
    const pairs = (await r.json()).filter(p => p.chainId === "solana" && p.baseToken?.address === m && Number.isFinite(p.marketCap) && p.marketCap > 0);
    const pair = pairs.sort((a,b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
    const c = {cap: pair?.marketCap, name: pair?.baseToken?.name || short(m)};
    if (!pair) put(out, "No market cap available on DEX Screener.");''').replace('${c.name} is at','DEX Screener · ${c.name} is at')
    return s+chart_js(name=='app.js')

listing=json.loads(text('api/pad/list.json'))
assert len(listing['list'])==listing['coins']
for name,checksum in hashes.items():
    assert hashlib.sha256(source.read(name)).hexdigest()==checksum
    if name in ('pad/wallet.js','robots.txt'):continue
    if name.endswith('.html'):put(name,page(name))
    elif name.endswith('.js'):put(name,script(name))
    elif name.endswith('.css'):put(name,text(name).replace('url(/pad/','url(./').replace('url(/fonts/','url(./fonts/'))
    else:put(name,source.read(name))
put('.nojekyll','')
put('archive.css','''.snapshot,.history{font-size:13px;color:#626262;line-height:1.55;margin-top:14px}
.snapshot a,.history a{color:inherit;text-decoration:underline}
@media(max-width:480px){.snapshot{font-size:12px}.snapshot a{white-space:nowrap}}
#wl[open] p,#wl[open] #wls{margin:16px 0;overflow-wrap:anywhere}
#wl[open] #wx{display:block;margin-top:20px}
#wl[open] .btn{white-space:normal}
#wl[open]{max-width:min(430px,92vw)}
''')

