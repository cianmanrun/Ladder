"""Verify all captured routes, relative navigation, chart files and transaction exports."""
from pathlib import Path
from html.parser import HTMLParser
from collections import Counter
from urllib.parse import urlsplit
import csv, json, hashlib, re, zipfile

root=Path(__file__).resolve().parents[1]
site=root/'site'
def load(p):
    return json.loads(p.read_bytes())
hashes=load(root/'archive/manifest.json')
class Links(HTMLParser):
    def handle_starttag(self,tag,attrs):
        for key,url in attrs:
            if key not in ('src','href') or not url:continue
            path=urlsplit(url)
            if path.scheme:
                assert path.scheme=='https',url
                continue
            assert not path.netloc and not path.path.startswith('/'),url
            dest=(page.parent/path.path).resolve()
            assert dest.is_relative_to(site) and dest.exists(),dest
            if dest.is_dir():assert (dest/'index.html').exists()
            if path.fragment:assert 'id="'+path.fragment+'"' in content

listing=load(site/'api/pad/list.json')
assert len(listing['list'])==listing['coins']
pages=list(site.rglob('*.html'))
assert len(pages)==listing['coins']+3
with zipfile.ZipFile(root/'archive/ladderx-public.zip') as source:
    for name,h in hashes.items():assert hashlib.sha256(source.read(name)).hexdigest()==h
    for page in pages:
        content=page.read_text(encoding='utf-8')
        Links().feed(content)
        original=source.read(page.relative_to(site).as_posix()).decode()
        for s in re.findall(r'<(?:h1|h2|li|p)\b[^>]*>(.*?)</(?:h1|h2|li|p)>',original):
            if s and 'href=' not in s and '<a ' not in s:assert s in content,(page,s)
def embedded(page):
    return json.loads(re.search(r'<script id="d0" type="application/json">(.*?)</script>',page.read_text(encoding='utf8'))[1])
main=embedded(site/'index.html')
records=[main]
for c in listing['list']:
    d=embedded(site/'c'/c['mint']/'index.html')
    assert d['mint']==c['mint'] and (site/c['pic'].lstrip('/')).is_file()
    records.append(d)
paid=0
for d in records:
    mint=d['mint']
    folder=site/'api/line' if d is main else site/'api/pad/line'/mint
    ranges=['15m','1h','all']+(['6h','24h'] if d is main else [])
    for r in ranges:
        assert isinstance(load(folder/(r+'.json'))['line'],list)
    with (site/'transactions'/(mint+'.csv')).open(encoding='utf8',newline='') as f:rows=list(csv.DictReader(f))
    events=Counter(r['event'] for r in rows)
    assert events['buy']==d['buys'] and events['burn']==d['burns']
    sigs={r['signature'] for r in rows}
    assert len(sigs)==len(rows) and all(m['sig'] in sigs for m in d['moves'])
    assert all(re.fullmatch('[1-9A-HJ-NP-Za-km-z]{80,90}',s) for s in sigs)
    burned=-sum(int(r['token_delta_millionths']) for r in rows if r['event']=='burn')/1e6
    assert abs(burned-d['burned'])<1
    if d is not main:
        assert d['sig'] in sigs
        transfers=sum(int(r['sent_to_ladder_lamports']) for r in rows if r['event']=='fee collection')
        assert transfers==round(d['toLadder']*1e9)
        paid+=transfers
    print(d.get('symbol','Ladder'),events)
assert paid==round(listing['totals']['ladder']*1e9)
print(len(hashes),'source files,',len(pages),'pages,',paid,'lamports to Ladder')
