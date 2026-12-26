// Only count successful transactions signed by the configured reserve.
// Pump account positions and discriminators follow pump-public-docs/main/idl.
const amm = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA'
const pump = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
const sol = 'So11111111111111111111111111111111111111112'
const token = ix => ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
  'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'].includes(ix.programId)
const amount = info => BigInt(info.tokenAmount?.amount ?? info.amount ?? 0)

function tag(data) {
  let n = 0n
  for (const c of data || '') {
    const d = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'.indexOf(c)
    if (d < 0) return ''
    n = n * 58n + BigInt(d)
  }
  return data?.startsWith('1') ? '' : n.toString(16).padStart(Math.ceil(n.toString(16).length/2)*2,'0').slice(0,16)
}

function route(ix, wallet, mint) {
  if (![pump,amm].includes(ix.programId)) return
  const id = tag(ix.data), a = ix.accounts
  if (ix.programId === amm) {
    if (['66063d1201daebea','c62e1552b4d9e870','c2ab1c46684d5b2f','b817ee6167c5d33d'].includes(id)
        && a[1] === wallet && a[3] === mint && a[4] === sol)
      return { from:a[7], to:a[5], quote:a[6], pool:a[8] }
  } else if (['66063d1201daebea','38fc74089edfcd5f'].includes(id)) {
    if (a[2] === mint && a[6] === wallet) return { from:a[4], to:a[5], curve:a[3] }
  } else if (a[1] === mint && a[2] === sol) {
    if (['c2ab1c46684d5b2f','b817ee6167c5d33d'].includes(id) && a[13] === wallet)
      return { from:a[11], to:a[14], quote:a[15], pool:a[12], curve:a[10] }
    if (['e1f7501ed5b38488','07051dc4f5176550'].includes(id) && a[8] === wallet)
      return { from:a[6], to:a[9], quote:a[10], pool:a[7], curve:a[5] }
  }
}

// GMGN wraps Pump instructions. Inspect each CPI only with its own deeper children.
// A sibling router tip or an unrelated transfer must not affect the SOL cost.
function* swapScopes(ix, children, wallet, mint) {
  const direct=route(ix,wallet,mint)
  if(direct) {
    yield [direct,children]
    return
  }
  for(const [i,call] of children.entries()){
    const nested=route(call,wallet,mint)
    if(!nested || !Number.isInteger(call.stackHeight))continue
    let end=i+1
    while(end<children.length && children[end].stackHeight>call.stackHeight)end++
    yield [nested,children.slice(i+1,end)]
  }
}

export function trackedReceipts(tx,sig,wallets,mint){
  return [...new Set(wallets)].flatMap(wallet=>receipts(tx,sig,wallet,mint).map(r=>({...r,wallet})))
}

export function receipts(tx, sig, wallet, mint) {
  const meta = tx?.meta, msg = tx?.transaction?.message
  if (!wallet || !mint || meta?.err !== null || tx.transaction.signatures[0] !== sig ||
      !msg.accountKeys.some(k => k.signer && k.pubkey === wallet)) return []
  // The creator's buy inside mint creation is launch funding, never a buyback.
  const launch=msg.instructions.some(i=>i.programId===pump && i.accounts?.[0]===mint &&
    tag(i.data)==='d6904cec5f8b31b4')
  const accounts = [...(meta.preTokenBalances || []), ...(meta.postTokenBalances || [])]
    .filter(b => b.owner === wallet && b.mint === mint)
  const owned = key => accounts.some(b => msg.accountKeys[b.accountIndex]?.pubkey === key)
  if (!accounts.length) return []
  const event = {sig, t:tx.blockTime, slot:tx.slot, decimals:accounts[0].uiTokenAmount.decimals}
  let paid = 0n, bought = 0n, burned = 0n
  const inner = new Map((meta.innerInstructions || []).map(g => [g.index,g.instructions]))
  for (const [index, ix] of msg.instructions.entries()) {
    const children = inner.get(index) || []
    for (const x of [ix,...children]) {
      const info = x.parsed?.info
      if (token(x) && ['burn','burnChecked'].includes(x.parsed?.type) && info.mint === mint &&
          info.authority === wallet && owned(info.account)) burned += amount(info)
    }
    if(launch) continue
    for(const [r,legs] of swapScopes(ix,children,wallet,mint)) {
      if (!owned(r.to)) continue
      let received = 0n, spent = 0n, poolPaid = false
      for (const x of legs) {
        const info = x.parsed?.info
        if (!info || !['transfer','transferChecked'].includes(x.parsed.type)) continue
        if (token(x)) {
          if (info.source === r.from && info.destination === r.to && (!info.mint || info.mint === mint))
            received += amount(info)
          if (r.quote && info.source === r.quote && info.authority === wallet && (!info.mint || info.mint === sol)) {
            spent += amount(info)
            if (info.destination === r.pool) poolPaid = true
          }
        } else if (r.curve && x.programId === '11111111111111111111111111111111' && info.source === wallet) {
          spent += BigInt(info.lamports)
          if (info.destination === r.curve) poolPaid = true
        }
      }
      if (poolPaid && spent > 0n && received > 0n) {
        bought += received
        paid += spent
      }
    }
  }
  const rows = []
  if (bought) rows.push({...event, kind:'Buyback', units:bought, paid})
  if (burned) rows.push({...event, kind:'Burn', units:burned, paid:0n})
  return rows
}

export function formatUnits(n, decimals) {
  const base = 10n ** BigInt(decimals)
  const remainder = (n%base).toString().padStart(decimals,'0').replace(/0+$/,'')
  return (n/base).toLocaleString('en-US') + (remainder ? '.' + remainder : '')
}
