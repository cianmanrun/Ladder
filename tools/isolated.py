"""Replay signed throwaway transactions in LiteSVM. Only reads public mainnet accounts."""
import sys, json, base64, time
from pathlib import Path
from solders.litesvm import LiteSVM
from solders.pubkey import Pubkey
from solders.account import Account
from solders.transaction import VersionedTransaction
from solders.transaction_metadata import FailedTransactionMetadata
from sample import rpc

p=Path(sys.argv[1])
d=json.loads(p.read_bytes())
slot=d['slot']
key=Pubkey.from_string
vm=LiteSVM().with_blockhash_check(False)
vm.warp_to_slot(slot+1)
vm.set_slot_hashes([(slot,vm.latest_blockhash())])
clock=vm.get_clock()
clock.unix_timestamp=int(time.time())
vm.set_clock(clock)
decode=lambda a:base64.b64decode(a['data'][0])
from solders.rent import Rent
vm.set_rent(Rent.from_bytes(decode(rpc('getAccountInfo',['SysvarRent111111111111111111111111111111111',dict(encoding='base64')])['value'])))
accounts=rpc('getMultipleAccounts',[d['all'],dict(encoding='base64')])['value']
for k,a in zip(d['all'],accounts):
    if not a: continue
    if a['executable']:
        if k.startswith(('6EF8r','pfeeU','pAMMB','MAyhS')):
            programdata=str(Pubkey.from_bytes(decode(a)[4:36]))
            cache=p.parent/(programdata+'.so')
            if not cache.exists() or time.time()-cache.stat().st_mtime>1800:
                cache.write_bytes(decode(rpc('getAccountInfo',[programdata,dict(encoding='base64')])['value'])[45:])
            vm.add_program(key(k),cache.read_bytes())
    else:
        vm.set_account(key(k),Account(a['lamports'],decode(a),key(a['owner'])))
user=key(d['user'])
vm.airdrop(user,40000000000)
for name in (['tx'] if 'burn' in d else ['setup','tx']):
    tx=VersionedTransaction.from_bytes(base64.b64decode(d[name]))
    before=vm.get_balance(user)
    meta=vm.send_transaction(tx)
    if isinstance(meta,FailedTransactionMetadata):
        print(*[line[:170] for line in meta.meta().logs()[-14:]],sep='\n')
        raise RuntimeError(str(meta.err()))
    print(name,meta.compute_units_consumed(),'CU, cost',before-vm.get_balance(user),'lamports')
    vm.warp_to_slot(slot+2)
if 'burn' in d:
    units=lambda:int.from_bytes(vm.get_account(key(d['ata'])).data[64:72],'little')
    supply=lambda:int.from_bytes(vm.get_account(key(d['mint'])).data[36:44],'little')
    acquired=units()
    total=supply()
    assert acquired>300
    for raw in d['burn']:
        meta=vm.send_transaction(VersionedTransaction.from_bytes(base64.b64decode(raw)))
        assert not isinstance(meta,FailedTransactionMetadata),str(meta)
    assert units()==0 and supply()==total-acquired
    print('isolated buy and two SPL burns verified',acquired)
    sys.exit(0)
assert vm.get_balance(key(d['reserve']))==10000000
assert vm.get_account(key(d['mint']))
data=vm.get_account(key(d['sharing'])).data
print('sharing config version',data[9],'status',data[10],'revoked',data[75])
assert data[75]==1 and data[10]==1 and data[11:43]==bytes(key(d['mint']))
assert data[76:80]==(2).to_bytes(4,'little')
protocol=json.loads(Path(__file__).with_name('asset.json').read_bytes())['reserveWallet']
for i,(address,bps) in enumerate([(d['reserve'],8000),(protocol,2000)]):
    offset=80+34*i
    assert data[offset:offset+34]==bytes(key(address))+bps.to_bytes(2,'little')
print('isolated launch and 80/20 passed')

if d.get('fees'):
    prev=[vm.get_balance(key(addr)) or 0 for addr in [d['reserve'],protocol]]
    meta=vm.send_transaction(VersionedTransaction.from_bytes(base64.b64decode(d['fees'])))
    if isinstance(meta,FailedTransactionMetadata):
        print(meta.meta().logs()[-5:])
        raise RuntimeError(str(meta.err()))
    delta=[(vm.get_balance(key(addr)) or 0)-old for old,addr in zip(prev,[d['reserve'],protocol])]
    print('Fee credits',delta)
    assert delta[1]>0 and abs(delta[0]-4*delta[1])<=5
