"""Run a duplicate payout attempt using ephemeral accounts and an in-memory ledger."""
import json,subprocess,base64
from solders.litesvm import LiteSVM
from solders.pubkey import Pubkey
from solders.transaction import VersionedTransaction
from solders.transaction_metadata import FailedTransactionMetadata
data=subprocess.check_output(['node','tools/rewards.test.mjs','--local-vm'],encoding='utf8')
case=json.loads(next(line[3:] for line in data.splitlines() if line.startswith('VM ')))
vm=LiteSVM().with_blockhash_check(False)
payer,recipient=map(Pubkey.from_string,[case['payer'],case['recipient']])
vm.airdrop(payer,100000000)
for i,raw in enumerate(case['txs']):
    receipt=vm.send_transaction(VersionedTransaction.from_bytes(base64.b64decode(raw)))
    assert isinstance(receipt,FailedTransactionMetadata)==bool(i),receipt
    assert vm.get_balance(recipient)==1000000,receipt
print('Isolated SOL payout accepted once. Duplicate with a different blockhash rejected.')
