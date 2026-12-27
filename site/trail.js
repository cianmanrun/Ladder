import boost from './boost-data.js'
import { $, link, abbr, root, table, rpc } from './common.js?v=bo7'
import { coinAccount } from './ata.js'
import { ORIGINAL } from './analytics.mjs'
import { matchLots, readBalances, PROGRAM } from './trail.mjs'

const key=e=>[e.r.sig,e.r.kind,e.r.wallet].join('.')
const size=5
const brief=n=>n.toLocaleString('en-US')
const stat=(name,value)=>'<div><small>'+name+'</small><b>'+value+'</b></div>'
const delta=(n,format)=>(n<0n?'−':'')+format(n<0n?-n:n)
const solscan=address=>'https://solscan.io/account/'+address

export function startTrail({tokens,sol,tx,stamp,duration,seek}) {
  let report,mint,wallets,accounts,balances,selected,requestId=0,timer,reading=false
  let synced=false,page=0,pinned=false,pendingLink=new URLSearchParams(location.search).get('receipt')
  const filter=$('tr-wallet'), type=$('tr-type'), search=$('tr-search')
  const walletLabel=w=>'Wallet '+(wallets.indexOf(w)+1)
  function clear() {
    requestId++
    clearTimeout(timer)
    mint=report=balances=selected=accounts=null
    page=0
    pinned=reading=false
    type.value='all'
    filter.length=1
    filter.value=search.value=''
    for(const id of ['stats','wallets','status','supply','list','detail','feedback'])$('tr-'+id).replaceChildren()
  }
  function sync(value){
    const next=Boolean(value)
    if(synced===next)return
    synced=next
    if(!report)return
    if(synced)queueMicrotask(refresh)
    else {
      requestId++
      clearTimeout(timer)
      reading=false
      balances=null
      balancesView()
      $('tr-status').textContent='Waiting for both wallet histories to sync…'
      $('tr-refresh').disabled=true
    }
  }
  function balancesView(){
    const boostUnits=mint===boost.mint?boost.rows.reduce((n,r)=>n+BigInt(r.units),0n):0n
    const target=report.wallets.reduce((v,w)=>v-w.burned,ORIGINAL)
    $('tr-wallets').innerHTML=table(['Tracked wallet','SOL spent','Bought','Burned','Gap','Account balance'],
      report.wallets.map((w,i)=>{
        const amount=balances?.balances[i]
        const value=amount===null?'No account':amount===undefined?'Unavailable':tokens(amount)
        return [walletLabel(w.address)+'<small>'+link(solscan(w.address),abbr(w.address))+'</small>',
          sol(w.paid),tokens(w.bought),tokens(w.burned),delta(w.bought-w.burned,tokens),
          accounts?link(solscan(accounts[i]),value):value]
      }))
    $('tr-supply').innerHTML=stat('Mint supply',balances?link('https://solscan.io/token/'+mint,tokens(balances.supply)):'Unavailable')+
      stat('Supply reduction',balances?tokens(ORIGINAL-balances.supply):'Unavailable')+
      stat('Wallet burns',tokens(ORIGINAL-target))+
      (boostUnits?stat('pump.fun BOOST',tokens(boostUnits)):'')+
      stat('Unattributed difference',balances?delta(target-boostUnits-balances.supply,tokens):'Unavailable')
  }
  async function refresh() {
    if(!report||reading||document.hidden)return
    if(!synced){
      $('tr-status').textContent='Waiting for both wallet histories to sync…'
      $('tr-refresh').disabled=true
      return
    }
    clearTimeout(timer)
    reading=true
    const id=++requestId
    $('tr-refresh').disabled=true
    $('tr-status').textContent='Checking finalized balances…'
    try{
      const addrs=accounts||await Promise.all(wallets.map(w=>coinAccount(w,PROGRAM,mint)))
      if(id!==requestId)return
      accounts=addrs
      const minContextSlot=Math.max(report.events.at(-1).r.slot,balances?.slot||0)
      const response=await rpc('getMultipleAccounts',[[mint,...accounts],{encoding:'jsonParsed',commitment:'finalized',minContextSlot}])
      if(id!==requestId)return
      balances=readBalances(response,mint,wallets,Math.max(minContextSlot,report.events.at(-1).r.slot))
      $('tr-status').textContent='Balances and supply · Finalized slot '+brief(balances.slot)
    }catch{
      if(id!==requestId)return
      if(balances?.slot<report.events.at(-1).r.slot)balances=null
      $('tr-status').textContent=balances?'Refresh failed · Last read at slot '+brief(balances.slot):'Balance check unavailable. Retrying automatically.'
    }finally{
      if(id===requestId){
        reading=false
        balancesView()
        $('tr-refresh').disabled=false
        timer=setTimeout(refresh,45000)
      }
    }
  }
  function eventLink(e) {
    const url=new URL(location.pathname,location.origin)
    url.searchParams.set('receipt',key(e))
    url.hash='receipt-trail'
    return url.href
  }
  function detail(e){
    if(!e){$('tr-detail').replaceChildren();return}
    const r=e.r,buy=r.kind==='Buyback'
    const associated=e.parts.map(p=>{
      const other=report.events[buy?p.burn:p.buy]
      return '<li><button class="text" data-related="'+other.index+'">'+other.r.kind+' · '+abbr(other.r.sig)+'</button>'+
        '<span>'+tokens(p.units)+'<small>'+duration(p.lag)+'</small></span></li>'
    })
    $('tr-detail').innerHTML='<div class="an-key"><b>'+r.kind+' · '+walletLabel(r.wallet)+'</b><span>'+stamp(r.t)+'</span></div>'+
      '<strong>'+tokens(r.units)+' <small>$BURNONE</small></strong>'+
      '<p>'+ (buy?sol(r.paid)+' SOL spent · ':'')+'Slot '+brief(r.slot)+' · '+tx(r)+'</p>'+
      '<div class="linkbar"><button class="text" data-seek="'+e.index+'">Replay event</button>'+
      (buy?'':'<a href="'+root+'proof/?sig='+r.sig+'">Verify burn</a>')+
      '<a id="tr-copy" href="'+eventLink(e)+'">Copy link</a></div>'+
      '<div class="tr-match">FIFO estimate · '+tokens(r.units-e.left)+' matched</div>'+
      (associated.length?'<ul>'+associated.join('')+'</ul>':'')+
      (e.left?'<p>'+tokens(e.left)+(buy?' without a later burn.':' without an earlier purchase.')+'</p>':'')
    $('tr-copy').onclick=async ev=>{
      ev.preventDefault()
      const url=eventLink(e)
      try{
        await navigator.clipboard.writeText(url)
        $('tr-feedback').textContent='Receipt link copied.'
      }catch{window.prompt('Copy the receipt link',url)}
    }
  }
  function list(locate=false){
    if(!report)return
    const q=search.value.trim()
    const rows=report.events.filter(e=>(!filter.value||e.r.wallet===filter.value)&&e.r.sig.includes(q)&&
      (type.value==='all'||type.value===e.r.kind||((type.value==='open'||type.value==='excess')&&e.left>0n&&e.r.kind===(type.value==='open'?'Buyback':'Burn')))).reverse()
    const index=rows.findIndex(e=>key(e)===selected)
    if(locate&&index>=0)page=Math.floor(index/size)
    const pages=Math.max(1,Math.ceil(rows.length/size))
    page=Math.max(0,Math.min(page,pages-1))
    const batch=rows.slice(page*size,(page+1)*size)
    const active=batch.find(e=>key(e)===selected)||batch[0]
    selected=active&&key(active)
    $('tr-list').innerHTML=batch.map(e=>'<button data-pick="'+e.index+'" aria-pressed="'+(e===active)+'">'+
      '<span>'+e.r.kind+'<small>'+walletLabel(e.r.wallet)+'</small></span>'+
      '<span>'+tokens(e.r.units)+'<small>'+abbr(e.r.sig)+'</small></span></button>').join('')||'<p>No receipts match these filters.</p>'
    $('tr-prev').disabled=!page
    $('tr-next').disabled=page+1>=pages
    $('tr-pages').textContent=rows.length?(page+1)+' / '+pages+' · '+rows.length+' receipts':'0 receipts'
    detail(active)
  }
  function pick(index,reset=false){
    if(reset){filter.value=search.value='';type.value='all'}
    pendingLink=null
    selected=key(report.events[index])
    pinned=true
    $('tr-feedback').textContent=''
    list(true)
  }
  const resetPage=()=>{
    selected=pendingLink=null
    page=0;pinned=false
    $('tr-feedback').textContent=''
    list()
  }
  $('tr-clear').onclick=()=>{filter.value=search.value='';type.value='all';resetPage()}
  filter.onchange=type.onchange=search.oninput=resetPage
  $('tr-prev').onclick=()=>{page--;pendingLink=null;pinned=true;$('tr-feedback').textContent='';list()}
  $('tr-next').onclick=()=>{page++;pendingLink=null;pinned=true;$('tr-feedback').textContent='';list()}
  $('tr-list').onclick=ev=>{
    const b=ev.target.closest('[data-pick]')
    if(!b)return
    pick(Number(b.dataset.pick))
    $('tr-list').querySelector('[aria-pressed="true"]').focus({preventScroll:true})
    if(innerWidth<=760)$('tr-detail').scrollIntoView({block:'nearest'})
  }
  $('tr-detail').onclick=ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    if(b.dataset.seek)seek(Number(b.dataset.seek))
    if(b.dataset.related)pick(Number(b.dataset.related),true)
  }
  $('tr-refresh').onclick=refresh
  document.addEventListener('visibilitychange',refresh)
  window.addEventListener('online',refresh)
  $('tr-export').onclick=()=>{
    if(!report)return
    const rows=['mint,wallet,buy_signature,burn_signature,base_units,elapsed_seconds,method']
    const add=(a,b,n,t)=>rows.push([mint,(a||b).r.wallet,a?.r.sig,b?.r.sig,n,t,'FIFO'].join(','))
    for(const p of report.pairs)add(report.events[p.buy],report.events[p.burn],p.units,p.lag)
    for(const e of report.events)if(e.left)e.r.kind==='Buyback'?add(e,null,e.left):add(null,e,e.left)
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([rows.join('\r\n')],{type:'text/csv'}))
    a.download='BurnOne-wallet-matches.csv'
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  function update(token,addresses,frames){
    if(token!==mint){
      clear()
      mint=token
      wallets=addresses
      for(const w of wallets)filter.add(new Option(walletLabel(w)+' · '+abbr(w),w))
    }
    report=matchLots(frames,addresses)
    $('tr-stats').innerHTML=stat('Matched tokens',tokens(report.matched))+
      stat('Unmatched buys',tokens(report.open))+stat('Unmatched burns',tokens(report.excess))+
      stat('Median wait by token',duration(report.median))
    if(balances?.slot<frames.at(-1).r.slot)balances=null
    balancesView()
    refresh()
    if(pendingLink){
      const found=report.events.find(e=>key(e)===pendingLink)
      if(found){pick(found.index,true);return}
      $('tr-feedback').textContent='Receipt not in the loaded ledger. Waiting for new records. Reset to browse all receipts.'
      list()
      $('tr-detail').replaceChildren()
      for(const b of $('tr-list').children)b.setAttribute('aria-pressed','false')
      return
    }
    if(!pinned)selected=null
    list(pinned)
  }
  return {clear,update,sync}
}
