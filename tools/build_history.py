"""Build a lower-bound supply history from finalized creation and burn signatures.

Run with a JSON list of signatures, or rerun the published history to audit it.
An optional directory can contain finalized getTransaction jsonParsed results.
"""
import argparse
import json
from pathlib import Path
from sample import ROOT, rpc

TOKEN = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
SITE = ROOT/'site'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--signatures', type=Path)
parser.add_argument('--cache', type=Path)
args = parser.parse_args()
path = SITE/'burn-history.json'
feed = json.loads((SITE/'observations.json').read_bytes())
MINT=feed['mint']
assert MINT and feed['rows'], 'Provide a verified market snapshot first'
anchor = feed['rows'][0][:4]
if args.signatures:
    signatures = json.loads(args.signatures.read_bytes())
else:
    history = json.loads(path.read_bytes())
    assert history['mint'] == MINT and history['anchor'] == anchor
    signatures = [history['creation']['sig']] + [b['sig'] for b in history['burns']]

def load(sig):
    if not (sig.isalnum() and 80 <= len(sig) <= 88):
        raise ValueError('Invalid signature')
    cache = args.cache / (sig+'.json') if args.cache else None
    if cache and cache.exists():
        tx = json.loads(cache.read_bytes())
    else:
        tx = rpc('getTransaction', [sig, dict(encoding='jsonParsed', commitment='finalized', maxSupportedTransactionVersion=1)])
    assert tx['transaction']['signatures'][0] == sig and tx['meta']['err'] is None
    assert 0 < tx['slot'] <= anchor[1] and 0 < tx['blockTime'] <= anchor[0]
    return tx

burns = []
creation = None
for sig in dict.fromkeys(signatures):
    tx = load(sig)
    item = dict(t=tx['blockTime'], slot=tx['slot'], sig=sig)
    instructions = tx['transaction']['message']['instructions'] + [
        i for group in tx['meta']['innerInstructions'] or [] for i in group['instructions']]
    amount = minted = 0
    init = locked = False
    for ix in instructions:
        if ix.get('programId') != TOKEN:
            continue
        body = ix.get('parsed', {})
        info = body.get('info', {})
        if info.get('mint') != MINT:
            continue
        kind = body.get('type')
        if kind in ('initializeMint', 'initializeMint2') and info['decimals'] == anchor[3]:
            init = True
        if kind == 'setAuthority' and info.get('authorityType') == 'mintTokens' and info['newAuthority'] is None:
            locked = True
        if kind in ('mintTo','mintToChecked'):
            minted += int(info.get('amount') or info['tokenAmount']['amount'])
        if kind in ('burn','burnChecked'):
            amount += int(info.get('amount') or info['tokenAmount']['amount'])
    if init and locked and minted > 0:
        assert creation is None
        creation = dict(**item, raw=str(minted))
    elif amount > 0:
        burns.append(dict(**item, raw=str(amount)))
    else:
        raise ValueError('No matching burn or creation in '+sig)
assert creation and all(b['slot'] >= creation['slot'] for b in burns)
unmatched = int(creation['raw'])-int(anchor[2])-sum(int(b['raw']) for b in burns)
assert unmatched >= 0
result = dict(mint=MINT, anchor=anchor, creation=creation, burns=sorted(burns,key=lambda b:b['slot']), unmatchedRaw=str(unmatched))
path.write_bytes((json.dumps(result,indent=2)+'\n').encode())
print(len(burns),'confirmed burns. Supply reduction outside these signatures:',unmatched/10**anchor[3])
