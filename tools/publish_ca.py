"""Set the official mint on the standalone token-config branch. Uses the gh login."""
import argparse
import base64
import json
import re
import subprocess
import time
from concurrent.futures import ThreadPoolExecutor
from sample import rpc

repo = 'cianmanrun/Ladder'
branch = 'token-config'
path = f'repos/{repo}/contents/token.json'

def gh(url, payload=None):
    cmd = ['gh','api', url]
    if payload is not None:
        cmd += ['--method','PUT','--input','-']
    return json.loads(subprocess.check_output(cmd, input=json.dumps(payload).encode() if payload else None))

def check(mint):
    if not re.fullmatch('[1-9A-HJ-NP-Za-km-z]{32,44}',mint):
        raise ValueError('Invalid mint format')
    result = rpc('getAccountInfo',[mint,dict(commitment='confirmed',encoding='jsonParsed')])
    data = (result.get('value') or {}).get('data') or {}
    parsed = data.get('parsed',{})
    if data.get('program') not in ('spl-token','spl-token-2022') or parsed.get('type')!='mint' or not parsed['info'].get('isInitialized'):
        raise ValueError('No initialized Solana mint found')
    print('Confirmed mint',mint,'at slot',result['context']['slot'])

def read():
    document=gh(path+'?ref='+branch)
    return document['sha'],json.loads(base64.b64decode(document['content']))

def wake():
    # This signal contains no address, repository credential or configuration values.
    cmd=['curl','-fsS','--max-time','6','-H','X-Cache: no','-H','X-Firebase: no',
         '--data-binary','refresh','https://ntfy.sh/b1-85fc31696b83f50d26b7e110322dbd2d']
    result=subprocess.run(cmd,stdout=subprocess.DEVNULL)
    if result.returncode: print('Signal unavailable. Polling remains active.')

if __name__=='__main__':
    args=argparse.ArgumentParser(description=__doc__)
    args.add_argument('address',help='Solana mint, or TBA to reset')
    args.add_argument('--check',action='store_true',help='Validate without publishing')
    args.add_argument('--republish',action='store_true',help='Advance revision even if address is unchanged')
    choice=args.parse_args()
    mint=None if choice.address=='TBA' else choice.address
    with ThreadPoolExecutor(max_workers=1) as pool:
        current=pool.submit(read)
        if mint: check(mint)
        sha,old=current.result()
    print('Previous revision',old)
    if choice.check or (old['officialMint']==mint and not choice.republish):raise SystemExit()
    data={'revision':old['revision']+1,'officialMint':mint}
    started=time.time()
    result=gh(path,dict(branch=branch,sha=sha,message=f"Update BurnOne address revision {data['revision']}",
        content=base64.b64encode((json.dumps(data)+'\n').encode()).decode()))
    print('Published',data,result['commit']['html_url'],flush=True)
    with ThreadPoolExecutor(max_workers=1) as pool:
        signal=pool.submit(wake)
        if read()[1]!=data: raise RuntimeError('Remote configuration changed during verification')
        signal.result()
    print('Remote verified in',round(time.time()-started,2),'s')
    if old['officialMint']!=mint:
        subprocess.run(['gh','workflow','run','observations.yml','-R',repo,'--ref','main'],check=True)
