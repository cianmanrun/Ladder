import { ORIGINAL } from './analytics.mjs'

// FIFO is a reporting convention within each wallet. Never pair a burn
// with a later purchase, or move lots between wallets to fill a deficit.
export function matchLots(frames, addresses) {
  const wallets = new Map(addresses.map(address => [address, {
    address, bought:0n, paid:0n, burned:0n, matched:0n, excess:0n, lots:[], head:0
  }]))
  const events = frames.map(({r}, index) => ({r,index,left:r.units,parts:[]}))
  const pairs = []
  let matched=0n, open=0n, excess=0n
  for (const e of events) {
    const r=e.r, w=wallets.get(r.wallet)
    if (!w) throw Error('Unexpected wallet')
    if (r.kind==='Buyback') {
      w.bought+=r.units
      w.paid+=r.paid
      open+=r.units
      w.lots.push(e)
      continue
    }
    w.burned+=r.units
    while (e.left && w.head<w.lots.length) {
      const buy=w.lots[w.head]
      const units=e.left<buy.left?e.left:buy.left
      const lag=Number.isSafeInteger(r.t)&&Number.isSafeInteger(buy.r.t)&&r.t>=buy.r.t ? r.t-buy.r.t : null
      const part={buy:buy.index,burn:e.index,units,lag}
      pairs.push(part)
      buy.parts.push(part)
      e.parts.push(part)
      w.matched+=units
      matched+=units
      open-=units
      e.left-=units
      buy.left-=units
      if (!buy.left)w.head++
    }
    w.excess+=e.left
    excess+=e.left
  }
  let measured=0n,median=null
  const timed=pairs.filter(p=>p.lag!==null).sort((a,b)=>a.lag-b.lag)
  const weight=timed.reduce((n,p)=>n+p.units,0n)
  for(const p of timed){
    measured+=p.units
    if(measured*2n>=weight){median=p.lag;break}
  }
  return {events,wallets:[...wallets.values()],pairs,matched,open,excess,median,weight}
}

export const PROGRAM='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
export function readBalances(reply,mint,wallets,minSlot) {
  const slot=reply?.context?.slot
  if(!Number.isSafeInteger(slot)||slot<minSlot||reply.value?.length!==wallets.length+1)
    throw Error('Incomplete or stale account response')
  function parse(entry,type){
    if(entry?.owner!==PROGRAM||entry.data?.parsed?.type!==type)throw Error('Unexpected account')
    return entry.data.parsed.info
  }
  const raw=s=>{
    if(typeof s!=='string'||!/^\d{1,20}$/.test(s))throw Error('Invalid quantity')
    return BigInt(s)
  }
  const info=parse(reply.value[0],'mint')
  const supply=raw(info.supply)
  if(info.decimals!==6||supply>ORIGINAL||info.mintAuthority!==null)throw Error('Unexpected mint configuration')
  const balances=wallets.map((w,i)=>{
    const entry=reply.value[i+1]
    if(entry===null)return null
    const a=parse(entry,'account')
    if(a.owner!==w||a.mint!==mint||a.tokenAmount?.decimals!==6)throw Error('Wrong asset or wallet')
    return raw(a.tokenAmount.amount)
  })
  return {slot,supply,balances}
}
