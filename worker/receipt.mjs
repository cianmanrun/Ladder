import {receipts} from '../site/ledger.mjs'

// web3.js wraps account and program addresses as PublicKey, including CPI
// accounts. Its JSON representation matches the browser RPC wire format.
export function workerReceipts(tx, sig, wallet, asset) {
  return receipts(tx && JSON.parse(JSON.stringify(tx)), sig, wallet, asset)
}
