from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlsplit
import json
root=Path(__file__).resolve().parents[1]/'site'
class Links(HTMLParser):
    def handle_starttag(self,tag,attrs):
        for k,v in attrs:
            if k in ['href','src'] and v:
                url=urlsplit(v)
                if url.scheme or url.netloc:
                    assert url.scheme=='https'
                else:
                    target=page if not url.path else (page.parent/url.path).resolve()
                    assert target.is_relative_to(root)
                    if target.is_dir(): target=target/'index.html'
                    assert target.is_file(),(page,target)
                    if url.fragment:
                        assert 'id="'+url.fragment+'"' in target.read_text(encoding='utf8')
pages=list(root.rglob("*.html"))
assert len(pages)==12
for page in pages:
    s=page.read_text(encoding="utf8")
    Links().feed(s)
    assert s.count('<h1')==1
    assert not any(0x4e00<=ord(c)<=0x9fff for c in s)
refs=json.loads((root/'data/coins.json').read_bytes())
for d in refs:
    folder=root/'data'/d['mint']
    assert (root/'c'/d['mint']/'index.html').is_file()
    assert (root/'transactions'/(d['mint']+'.csv')).is_file()
    events=json.loads((folder/'events.json').read_bytes())
    assert sum(r[3]=='buy' for r in events)==d['buys']
    assert sum(r[3]=='burn' for r in events)==d['burns']
    assert abs(-sum(int(r[4]) for r in events if r[3]=='burn')/1e6-d['burned'])<1
print('12 routes and 5 historical datasets verified')
