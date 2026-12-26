"""Collect a finalized mint supply and the last USD close at or before its block time."""
from pathlib import Path
from datetime import datetime, timezone
import json, math, subprocess, sys, time

ROOT = Path(__file__).resolve().parents[1]
MINT = json.loads((ROOT / 'tools/asset.json').read_bytes())['mint']
RPC = ('https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com')

def fetch(url, data=None):
    args = ['curl', '-fsS', '--max-time', '12', '--retry', '1']
    if data:
        args.extend(['-H', 'Content-Type: application/json', '--data-binary', '@-'])
    return json.loads(subprocess.check_output(args + [url], input=json.dumps(data).encode() if data else None))

def rpc(method, params):
    for endpoint in RPC:
        try:
            r = fetch(endpoint, dict(jsonrpc='2.0', id=1, method=method, params=params))
            if r.get('result') is not None:
                return r['result']
        except (subprocess.CalledProcessError, ValueError):
            pass
    raise RuntimeError('No result for ' + method)

def supply():
    data = rpc('getMultipleAccounts', [[MINT], dict(encoding='jsonParsed', commitment='finalized')])
    slot = data['context']['slot']
    account = data['value'][0]['data']
    if account['program'] not in ('spl-token', 'spl-token-2022') or account['parsed']['type'] != 'mint':
        raise ValueError('Not a mint')
    info = account['parsed']['info']
    t = rpc('getBlockTime', [slot])
    if abs(time.time() - t) > 240:
        raise ValueError('Stale block time')
    return [t, slot, info['supply'], info['decimals']]

def priced(row, candles):
    t, slot, raw, decimals = row[:4]
    # A one-second bucket labelled t closes at t+1.
    past = [c for c in candles if t - 180 <= c['time'] < t and math.isfinite(c['close']) and c['close'] > 0]
    if not past or int(raw) <= 0:
        return None
    last = max(past, key=lambda c: c['time'])
    return [t, slot, raw, decimals, last['time'], last['close']]

def collect(rows):
    stamp = datetime.fromtimestamp(max(r[0] for r in rows), timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    n = 1000 if len(rows)>1 else 10
    data = fetch(f'https://datapi.jup.ag/v2/charts/{MINT}?interval=1_SECOND&baseAsset=USD&candles={n}&to={stamp}')
    return [x for r in rows if (x:=priced(r, data['candles']))]

if __name__ == '__main__':
    path = Path(sys.argv[1])
    existing = json.loads(path.read_bytes()) if path.exists() else {}
    before = existing.get('rows', []) if existing.get('mint') == MINT else []
    last = collect([supply()])
    if not last:
        raise RuntimeError('No recent price available')
    now = last[0][0]
    records = {row[1]:row for row in before+last if now-8*86400 <= row[0] <= now}
    output = dict(mint=MINT, rows=sorted(records.values()))
    path.write_bytes((json.dumps(output,separators=(',',':'))+'\n').encode())
    print('Collected', len(records), 'observations. Latest finalized slot', last[0][1])

