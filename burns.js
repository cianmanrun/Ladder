import { $, link, root, supplyInfo, table } from './common.js?v=bo7'
import { formatUnits } from './ledger.mjs?v=bo16'
import { ORIGINAL } from './analytics.mjs'
import boost from './boost-data.js'

const tokens=n=>formatUnits(n,6)
const pct=n=>Number(n)*100/Number(ORIGINAL)
const total=key=>boost.rows.reduce((sum,r)=>sum+BigInt(r[key]),0n)
const burned=total('units'), spent=total('paid')
const size=5, pages=Math.ceil(boost.rows.length/size)
let page=0, state=null, timer

function list(){
  const rows=boost.rows.slice(page*size,page*size+size).map(r=>[
    new Date(r.t*1000).toISOString().slice(11,19),
    formatUnits(BigInt(r.paid),9),tokens(BigInt(r.units)),tokens(BigInt(r.units)),
    '<a href="'+root+'proof/?sig='+r.sig+'">Verify</a> · '+link('https://solscan.io/tx/'+r.sig,'Solscan')
  ])
  $('boost-list').innerHTML=table(['Time (UTC)','SOL spent','Bought','Burned','Receipt'],rows)
  $('boost-prev').disabled=page===0
  $('boost-next').disabled=page===pages-1
  $('boost-page').textContent=(page+1)+' / '+pages
}
function toggle(open){
  $('boost-panel').hidden=!open
  $('boost-toggle').setAttribute('aria-expanded',String(open))
  $('boost-toggle').textContent='pump.fun BOOST ('+boost.rows.length+') '+(open?'−':'+')
  if(open)list()
}
function show(s){
  if(state!==s)return
  const supply=s.supply
  const own=s.own
  for(const [name,amount,extra,decimals] of [['paid',s.paid,spent,9],['bought',s.bought,burned,6],['burn',own,burned,6]]){
    $('own-'+name).textContent=own===null?'Checking…':formatUnits(amount,decimals)
    $('sum-'+name).textContent=own===null?'Checking…':formatUnits(amount+extra,decimals)
    $('boost-'+name).textContent=formatUnits(extra,decimals)
  }
  $('bar-own').style.width=(own===null?0:pct(own))+'%'
  $('bar-boost').style.width=pct(burned)+'%'
  if(!supply){
    $('burn-share').textContent='…'
    $('burn-all').textContent='Reading finalized supply…'
    $('burn-reconcile').textContent=s.failed?'Solana unavailable. Retrying…':''
    return
  }
  const removed=ORIGINAL-supply.units
  $('burn-share').textContent=pct(removed).toFixed(3)+'%'
  $('burn-all').textContent=tokens(removed)+' of 1B $BURNONE burned'
  const diff=own===null?null:removed-burned-own
  const status=diff===null||diff<0n||s.slot>supply.slot?'Checking wallet receipts and supply…':
    diff>0n?tokens(diff)+' outside the indexed totals.':'All burns accounted for.'
  $('burn-reconcile').textContent='Supply at slot '+supply.slot.toLocaleString('en-US')+' · '+status+
    (s.failed?' Last available reading. Retrying…':'')
}
async function poll(){
  const s=state
  if(document.hidden||!s||s.busy)return
  s.busy=true
  try{
    const {slot,raw,decimals}=await supplyInfo(boost.mint)
    if(!Number.isSafeInteger(slot)||decimals!==6||raw<0n||
       raw>ORIGINAL||slot<Math.max(s.supply?.slot||0,boost.rows[0].slot))throw Error('Stale supply')
    s.supply={units:raw,slot}
    s.failed=false
  }catch{s.failed=true}
  finally{
    s.busy=false
    if(s===state){
      show(s)
      clearTimeout(timer)
      timer=setTimeout(poll,12000)
    }
  }
}
if($('supply-burns')){
  $('boost-toggle').onclick=()=>toggle($('boost-panel').hidden)
  $('boost-prev').onclick=()=>{if(page>0){page--;list()}}
  $('boost-next').onclick=()=>{if(page<pages-1){page++;list()}}
  $('burn-mint').href='https://solscan.io/token/'+boost.mint
  $('boost-pool').href='https://solscan.io/account/'+boost.pool
  const stamp=r=>new Date(r.t*1000).toISOString()
  $('boost-note').textContent=stamp(boost.rows[0]).slice(0,10)+' · '+stamp(boost.rows.at(-1)).slice(11,19)+' – '+stamp(boost.rows[0]).slice(11,19)+
    ' UTC. PumpSwap used '+formatUnits(spent,9)+' SOL from migration liquidity. Each BOOST purchase burns the tokens in the same transaction.'
  window.addEventListener('burnone:ledger',({detail})=>{
    const active=detail.mint===boost.mint
    $('supply-burns').hidden=!active
    if(!active){state=null;clearTimeout(timer);return}
    if(!state){
      page=0
      toggle(false)
      state={supply:null}
      poll()
    }
    const prior=detail.supply
    if(prior && Number.isSafeInteger(prior.slot) && prior.slot>=boost.rows[0].slot &&
       prior.slot>(state.supply?.slot||0) && /^\d{1,16}$/.test(prior.amount) && BigInt(prior.amount)<=ORIGINAL){
      state.supply={slot:prior.slot,units:BigInt(prior.amount)}
    }
    const rows=detail.rows.filter(r=>r.kind==='Burn')
    state.own=rows.length?rows.reduce((sum,r)=>sum+r.units,0n):null
    state.slot=rows[0]?.slot||0
    const buys=detail.rows.filter(r=>r.kind==='Buyback')
    state.bought=buys.reduce((sum,r)=>sum+r.units,0n)
    state.paid=buys.reduce((sum,r)=>sum+r.paid,0n)
    show(state)
  })
  document.addEventListener('visibilitychange',poll)
  window.addEventListener('online',poll)
}
