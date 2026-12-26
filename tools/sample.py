"""Collect a finalized mint supply and the last USD close at or before its block time."""
from pathlib import Path
from datetime import datetime, timezone
import json, math, subprocess, sys, time

ROOT = Path(__file__).resolve().parents[1]
MINT = None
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
    if info.get('mintAuthority','unknown') is not None:
        raise ValueError('Historical reconstruction requires revoked mint authority')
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

def minute_closes(end,previous):
    # Only completed USD candles. Keep the original bucket time and close.
    start=end-8*86400
    values={t:p for t,p in previous if start<=t and t+60<=end}
    stamp=datetime.fromtimestamp(end,timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    try:
        data=fetch(f'https://datapi.jup.ag/v2/charts/{MINT}?interval=1_MINUTE&baseAsset=USD&candles=720&to={stamp}')
        for bar in data['candles']:
            t,p=int(bar['time']),float(bar['close'])
            if start<=t and t+60<=end and t%60==0 and p>0 and math.isfinite(p):
                values[t]=p
    except (ValueError, KeyError, TypeError, subprocess.CalledProcessError):
        print('Minute history unavailable. Keeping prior closes.')
    return sorted(values.items())

def main_pair():
    pairs = fetch('https://api.dexscreener.com/tokens/v1/solana/' + MINT)
    eligible = [p for p in pairs if p.get('baseToken', {}).get('address') == MINT and p.get('chainId')=='solana']
    return max(eligible, key=lambda p:(p.get('liquidity') or {}).get('usd', 0))

def snapshot():
    row=supply()
    try:
        last=collect([row])
        if last:
            return last[0]
    except (ValueError, KeyError, subprocess.CalledProcessError):
        pass
    # A quote observation has its own fetch time and is never a reported swap.
    price=float(main_pair()['priceUsd'])
    observed=int(time.time())
    if abs(observed-row[0])>90 or not math.isfinite(price) or price<=0:
        raise RuntimeError('No recent matched quote')
    return row+[observed,price,'dex']

def pool_swaps():
    pool=main_pair()['pairAddress']
    if not pool.isalnum() or len(pool)>44:
        raise ValueError('Unexpected pool address')
    swaps={}
    for cutoff in [50,1000]:
        url=f'https://api.geckoterminal.com/api/v2/networks/solana/pools/{pool}/trades?trade_volume_in_usd_greater_than={cutoff}'
        try:
            data=json.loads(subprocess.check_output(['curl','-fsS','--max-time','10',url]))['data']
        except (ValueError, KeyError, subprocess.CalledProcessError):
            continue
        for entry in data:
            a=entry['attributes']
            buy=a['to_token_address']==MINT
            if not buy and a['from_token_address']!=MINT:
                continue
            price=float(a['price_to_in_usd' if buy else 'price_from_in_usd'])
            amount=float(a['volume_in_usd'])
            t=int(datetime.fromisoformat(a['block_timestamp'].replace('Z','+00:00')).timestamp())
            if math.isfinite(price) and math.isfinite(amount) and amount>0 and price>0:
                swaps[entry['id']]=[t,buy,price,amount,a['tx_hash']]
    if not swaps:
        raise ValueError('No trades available')
    return {'pool':pool,'asOf':int(time.time()),'swaps':sorted(swaps.values(), reverse=True)}

if __name__ == '__main__':
    if len(sys.argv)>2:
        from re import fullmatch
        official=json.loads(Path(sys.argv[2]).read_bytes())['officialMint']
        if official is not None:
            if not fullmatch(r'[1-9A-HJ-NP-Za-km-z]{32,44}',official):
                raise ValueError('Bad official mint')
            MINT=official
    path = Path(sys.argv[1])
    if not MINT:
        path.write_bytes(b'{"mint":null,"rows":[]}\n')
        print('No official mint. Skipping market sampling.')
        raise SystemExit(0)
    existing = json.loads(path.read_bytes()) if path.exists() else {}
    before = existing.get('rows', []) if existing.get('mint') == MINT else []
    last = [snapshot()]
    now = last[0][0]
    records = {row[1]:row for row in before+last if now-8*86400 <= row[0] <= now}
    output = dict(mint=MINT, rows=sorted(records.values()), fixedMint=True,
                  closes=minute_closes(now,existing.get('closes',[]) if before else []))
    try:
        output['market']=pool_swaps()
        print('Saved',len(output['market']['swaps']),'public swaps')
    except Exception as e:
        print('Trade snapshot unavailable',type(e).__name__)
        if before and 'market' in existing:
            output['market']=existing['market']
    path.write_bytes((json.dumps(output,separators=(',',':'))+'\n').encode())
    print('Collected', len(records), 'observations. Latest finalized slot', last[0][1])
