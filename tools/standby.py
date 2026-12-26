"""Local one-shot rendezvous. No keys, no credentials, no remote activation."""
import json
import os
import secrets
from pathlib import Path

OWNER = json.loads(Path(__file__).with_name('asset.json').read_bytes())['reserveWallet']

def directory():
    return Path(os.environ['LOCALAPPDATA'])/'BurnOneSession'

def atomic(path, content):
    tmp=path.with_suffix('.'+secrets.token_hex(8))
    try:
        tmp.write_text(json.dumps(content),encoding='ascii')
        os.replace(tmp,path)
    finally:
        tmp.unlink(missing_ok=True)

def begin(config,root):
    if config.get('officialMint','') is not None or type(config.get('revision')) is not int:
        raise ValueError('Expected an unpublished official mint.')
    root.mkdir(parents=True,exist_ok=True)
    session=dict(id=secrets.token_hex(24),owner=OWNER,revision=config['revision']+1)
    atomic(root/'waiting.json',session)
    return session

def waiting(root):
    try:
        return json.loads((root/'waiting.json').read_bytes())
    except FileNotFoundError:
        return None

def cancel(session,root):
    if waiting(root)==session:
        (root/'waiting.json').unlink(missing_ok=True)
    (root/(session['id']+'.json')).unlink(missing_ok=True)

def validate_target(session,config,mint):
    if (not session or session.get('owner')!=OWNER or not mint or mint in ('TBA',OWNER)
            or config!={'revision':session['revision'],'officialMint':mint}):
        raise ValueError('No matching local authorization for this revision.')

def check_symbol(info):
    symbols=[e.get('state',{}).get('symbol','').strip('\0 ').upper()
             for e in info.get('extensions',[]) if e.get('extension')=='tokenMetadata']
    if symbols!=['BURNONE']:
        raise ValueError('Expected verified on-chain BURNONE token metadata.')

def deliver(root,session,config,mint):
    validate_target(session,config,mint)
    if waiting(root)!=session:
        raise ValueError('Local authorization changed.')
    # Exclusive create prevents a later request from replacing this selection.
    path=root/(session['id']+'.json')
    with path.open('x',encoding='ascii') as f:
        json.dump(dict(session=session,mint=mint),f)

def receive(root,session):
    if waiting(root)!=session:
        raise ValueError('This session was superseded.')
    path=root/(session['id']+'.json')
    if not path.exists():return None
    try:
        data=json.loads(path.read_bytes())
    except json.JSONDecodeError:
        return None
    if data.get('session')!=session:
        raise ValueError('Stale or mismatched request.')
    return data['mint']
