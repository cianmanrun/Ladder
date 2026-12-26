from html.parser import HTMLParser
from pathlib import Path
import json
from urllib.parse import urlsplit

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
official=json.loads((root.parent/'tools/asset.json').read_bytes()).get('officialMint','')
pages=list(root.rglob("*.html"))
assert len(pages)==7
for page in pages:
    s=page.read_text(encoding="utf8")
    Links().feed(s)
    assert ('<title>BurnOne · The $1 Experiment</title>' if page==root/'index.html' else ' · BurnOne</title>') in s and 'One Dollar' not in s
    assert 'BurnOne</a>' in s and 'BurnOne · $BURNONE</span>' in s
    pump='https://pump.fun/' + ('coin/'+official if official else '')
    assert 'Check a coin' not in s and f'class="pump-buy" href="{pump}"' in s and 'Buy $BURNONE</a>' in s
    assert (f'data-copy-mint="{official}"' if official else 'disabled>CA TBA</button>') in s
    assert s.count('<h1')==1
    assert not any(0x4e00<=ord(c)<=0x9fff for c in s)

assert all(not (root/d).exists() for d in ('records.js','transactions','data','c','u'))
home=(root/'index.html').read_text(encoding='utf8')
assert '<title>BurnOne · The $1 Experiment</title>' in home and 'Two curves. One experiment. Can buybacks and burns bring them together at one dollar?' in home
assert 'id="trading"' in home and 'id="gauge"' in home
assert 'id="plot"' not in home and 'id="note"' not in home
assert 'id="plot"' in (root/'rules/index.html').read_text(encoding='utf8')
print('7 independent routes verified')
