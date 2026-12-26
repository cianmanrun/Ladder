// Prices are integer ratios of lamports to token base units, scaled by 10^12.
// Only settled transactions move a tier, an inventory or the expenditure ledger.
export const keep = 10000000n
export const minTrade = 100000n
export const initial = () => ({cycle:1, high:'0',low:'0',tiers:[],half:false,units:'0',spent:'0',burned:'0'})
export function observe(s, price, budget) {
  if(typeof price!=='bigint' || price<=0n || budget<0n) throw Error('Bad observation')
  let high=BigInt(s.high),low=BigInt(s.low)
  if(!high || (!s.tiers.length && price>=high)){
    s.high=s.low=String(price)
    return null
  }
  if(price<low) s.low=String(low=price)
  const held=BigInt(s.units)
  if(s.tiers.length && price>=high && held>0n) return {kind:'Burn',level:100,amount:String(held)}
  if(s.tiers.length && !s.half && price>low && 2n*price>=high+low && held>=2n)
    return {kind:'Burn',level:50,amount:String(held/2n)}
  for(const level of [10,20,30,40]){
    if(s.tiers.includes(level) || price*100n>high*BigInt(100-level)) continue
    const amount=budget*BigInt(level)/100n
    if(amount>=minTrade) return {kind:'Buyback',level,amount:String(amount)}
    break
  }
  return null
}
export function settle(s,order,receipt) {
  const qty=BigInt(receipt.units), paid=BigInt(receipt.paid), held=BigInt(s.units)
  if(order.kind!==receipt.kind || qty<=0n) throw Error('Unexpected receipt')
  if(order.kind==='Buyback'){
    if(s.tiers.includes(order.level) || paid<=0n || paid>BigInt(order.amount)) throw Error('Buy mismatch')
    s.tiers.push(order.level)
    s.units=String(held+qty)
    s.spent=String(BigInt(s.spent)+paid)
  }else{
    if(qty>held || qty!==BigInt(order.amount) || paid!==0n)throw Error('Burn mismatch')
    s.units=String(held-qty)
    s.burned=String(BigInt(s.burned)+qty)
    if(s.units==='0') {
      s.half=false;s.tiers=[];s.high=s.low='0';s.cycle++
    } else s.half=true
  }
}

// A rolling mandate is explicit and scoped to the official reserve.
export function sessionCap(limit,official){
  if(limit==='rolling' && official) return null
  if(typeof limit!=='string' || !/^[1-9][0-9]{0,15}$/.test(limit) ||
     BigInt(limit)>BigInt(Number.MAX_SAFE_INTEGER)) throw Error('Invalid approved SOL budget')
  return BigInt(limit)
}
export function availableBudget(balance,spent,ceiling){
  const free=balance>keep?balance-keep:0n
  if(ceiling===null)return free
  const left=ceiling>spent?ceiling-spent:0n
  return left<free?left:free
}
