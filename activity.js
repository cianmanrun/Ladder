import './burns.js?v=bo22'
import boost from './boost-data.js'
import { $, rpc, valid, esc, root, link, abbr } from './common.js?v=bo7'
import { onToken } from './official.js?v=bo13'
import { trackedReceipts, formatUnits } from './ledger.mjs?v=bo16'

const wallet = $('ledger').dataset.wallet, size = Number($('ledger').dataset.size)
const wallets=[...new Set([wallet,...$('ledger').dataset.extra.split(',').filter(x=>valid(x))])]
const startSlot=Number($('ledger').dataset.startSlot || 0)
const commitment = 'finalized'
const boostRows=boost.rows.map(r=>({...r,kind:'BOOST',wallet:boost.vault,decimals:6,units:BigInt(r.units),paid:BigInt(r.paid)}))
const combined=s=>Boolean($('supply-burns') && s.mint===boost.mint)
function allRows(s){
  return combined(s)?[...s.rows,...boostRows].sort((a,b)=>b.slot-a.slot||a.sig.localeCompare(b.sig)):s.rows
}
let walletIndex=-1
function notify(s){
  s.rows.sort((a,b)=>b.slot-a.slot || a.sig.localeCompare(b.sig))
  window.dispatchEvent(new CustomEvent('burnone:ledger',{detail:{mint:s.mint,rows:s.rows,supply:s.supply}}))
}
async function preload(s){
  const load=async url=>{
    const r=await fetch(url,{signal:AbortSignal.timeout(4000),cache:'no-store'})
    if(!r.ok)return
    const data=await r.json()
    if(s!==run || data.mint!==s.mint || JSON.stringify(data.wallets)!==JSON.stringify(wallets) ||
        !Number.isSafeInteger(data.through)||data.through<=s.floor||data.accounts?.length!==wallets.length||
        !data.accounts.every(a=>valid(a)))return
    const rows=data.rows.map(r=>{
      if(typeof r.sig!=='string'||!valid(r.sig,64)||!Number.isSafeInteger(r.t)||Math.abs(r.t)>8640000000000||!wallets.includes(r.wallet)||!['Burn','Buyback'].includes(r.kind)||
         !Number.isSafeInteger(r.slot)||r.slot>data.through||r.decimals!==6||!/^\d+$/.test(r.paid)||!/^\d+$/.test(r.units)||BigInt(r.units)<=0n||BigInt(r.units)>1000000000000000n||(r.kind==='Buyback')!==(BigInt(r.paid)>0n))throw Error('Bad index')
      return {...r,units:BigInt(r.units),paid:BigInt(r.paid)}
    })
    for(const r of rows)if(!s.rows.some(x=>x.sig===r.sig&&x.kind===r.kind&&x.wallet===r.wallet)){
      s.rows.push(r);s.seen.add(r.sig);s.fresh.delete(r.sig);s.pending.delete(r.sig)
    }
    if(data.supply)s.supply=data.supply
    s.floor=data.through
    s.ready=true
    s.time=new Date().toISOString().slice(11,19)
    s.streams=data.accounts.map(address=>({address}))
    notify(s);render(s)
  }
  const cached=load(root+'ledger-seed.json?v=bo22')
  const remote=load('https://raw.githubusercontent.com/cianmanrun/Ladder/ledger-data/ledger.json?v='+Math.floor(Date.now()/60000))
  await Promise.allSettled([cached,remote])
}
$('wallet-filter')?.addEventListener('change',e=>{walletIndex=Number(e.target.value);page=0;render(run)})
$('ledger-csv')?.addEventListener('click',()=>{
  if(!run)return
  const data=['slot,signature,wallet,mint,action,token_base_units,paid_lamports',...allRows(run).map(r=>
    [r.slot,r.sig,r.wallet,run.mint,r.kind,r.units,r.paid].join(','))]
  const url=URL.createObjectURL(new Blob([data.join('\n')],{type:'text/csv'}))
  const a=document.createElement('a');a.href=url;a.download='BurnOne-activity.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000)
})
let generation=0, run, page = 0, filter = 'All', socket, reconnect, timer, busy = false, again = false
let lastSlot = -1, lastBalance = ''

function entry(r) {
  const date = Number.isSafeInteger(r.t) ? new Date(r.t*1000).toISOString().slice(0,19).replace('T',' ') + ' UTC' : 'Slot ' + r.slot
  const source='<span class="source">'+link('https://solscan.io/account/'+r.wallet,abbr(r.wallet))+'</span>'
  const proof = r.kind !== 'Buyback' ? '<a href="' + root + 'proof/?sig=' + r.sig + '">Verify</a>' : ''
  const trace = r.kind==='BOOST' ? '' : '<a href="' + root + 'analytics/?receipt='+[r.sig,r.kind,r.wallet].join('.')+'#receipt-trail">Trace</a>'
  const cost = r.paid ? '<small>' + formatUnits(r.paid,9) + ' SOL</small>' : ''
  return '<div class="entry"><b class="' + r.kind.toLowerCase() + '">' + r.kind + source +
    '</b><div>' + formatUnits(r.units,r.decimals) + ' $BURNONE' + cost + '</div><time>' + esc(date) +
    '</time><div>' + trace + proof + link('https://solscan.io/tx/'+r.sig,abbr(r.sig)) + '</div></div>'
}

function render(s) {
  if (!s || s !== run) return
  const scope=allRows(s).filter(r=>walletIndex===-1 || (walletIndex===-2 && r.kind!=='BOOST') ||
    (walletIndex===-3 && r.kind==='BOOST') || r.wallet===wallets[walletIndex])
  if($('ledger-csv'))$('ledger-csv').disabled=!s.rows.length
  const rows = scope.filter(r => filter === 'All' || r.kind === 'BOOST' || r.kind === filter)
  const pages = Math.max(1,Math.ceil(rows.length/size))
  page = Math.max(0,Math.min(page,pages-1))
  const pager = $('pager')
  pager.hidden = !$('filters') || pages <= 1
  pager.firstElementChild.disabled = !page
  pager.lastElementChild.disabled = page >= pages-1
  pager.children[1].textContent = (page+1) + ' / ' + pages
  if ($('filters')) {
    $('filters').hidden = !s.rows.length
    for (const b of $('filters').children) b.setAttribute('aria-pressed',String(b.textContent === filter))
  }
  const partial = s.streams.some(x=>x.older) || s.pending.size
  const totals = $('totals')
  if(combined(s))$('ledger').querySelector('h2').textContent=walletIndex===-1?'Activity including BOOST':
    walletIndex===-3?'pump.fun BOOST activity':'BurnOne wallet activity'
  totals.hidden = !s.ready || Boolean(partial && !s.rows.length)
  if (!totals.hidden) {
    const decimals = scope[0]?.decimals ?? 6
    const sum = kind => scope.reduce((n,r) => n+(kind === 'SOL' ? r.paid : (r.kind === kind || r.kind==='BOOST') ? r.units : 0n),0n)
    totals.innerHTML = [['SOL spent',formatUnits(sum('SOL'),9)],
      ['$BURNONE bought',formatUnits(sum('Buyback'),decimals)],
      ['$BURNONE burned',formatUnits(sum('Burn'),decimals)]].map(([label,value])=>'<div><small>'+label+'</small><b>'+value+'</b></div>').join('')
  }
  const list = $('entries')
  const content = rows.slice(page*size,(page+1)*size).map(entry).join('')
  if (content !== s.html) { list.innerHTML = content; s.html = content }
  $('sync').textContent = s.floor && s.streams.some(x=>!x.ready) ? 'Indexed through slot '+s.floor.toLocaleString('en-US')+' · Checking newer receipts…' : s.failed ? 'Connection interrupted. Retrying… Figures may be incomplete.' :
    !s.ready ? 'Reading finalized transactions…' :
    partial ? 'Verifying history · partial totals' :
    (rows.length ? 'Finalized on Solana' : filter === 'All' ? 'No verified buybacks or burns yet' : 'No matching entries') +
    ' · Checked ' + s.time + ' UTC'
  if ($('an-state')) {
    const ready = Boolean(s.ready && !partial)
    const indexed = s.streams.some(x=>!x.ready)
    const buys = s.rows.filter(r=>r.kind==='Buyback').length
    const count = buys+' buybacks · '+(s.rows.length-buys)+' burns · Both wallets'
    const state = s.failed ? 'Connection interrupted. Retrying…' :
      indexed ? 'Index through slot '+s.floor.toLocaleString('en-US')+' · Checking newer receipts…' :
      'Checked '+s.time+' UTC'
    const message = !ready ? (s.failed ? 'Retrying receipt checks. Figures may be incomplete.' : 'Checking finalized history…') :
      !s.rows.length ? 'No finalized activity yet. '+state : count+' · '+state
    window.dispatchEvent(new CustomEvent('burnone:analysis',{detail:{mint:s.mint,rows:s.rows,ready,message,wallets,synced:ready&&!indexed&&!s.failed}}))
  }
}
$('pager').firstElementChild.onclick = () => { page--; render(run) }
$('pager').lastElementChild.onclick = () => { page++; render(run) }
$('filters')?.addEventListener('click', e => {
  if (e.target.tagName !== 'BUTTON') return
  filter = e.target.textContent
  page = 0
  render(run)
})

async function balance() {
  try {
    const {context,value} = await rpc('getBalance',[wallet,{commitment}])
    if (context.slot < lastSlot) return
    lastSlot = context.slot
    lastBalance = formatUnits(BigInt(value),9) + ' SOL'
    $('balance').textContent = lastBalance
    $('balance').title = 'Finalized · Slot ' + lastSlot
  } catch { $('balance').textContent = lastBalance ? lastBalance + ' (last read)' : 'Retrying…' }
}

// Each wallet has its own high-water mark. The shared receipt queue is keyed by signature.
async function scanAddress(s,stream) {
  const batch=100
  const read=opts=>rpc('getSignaturesForAddress',[stream.address,{commitment,limit:batch,...opts}])
  function collect(items,live) {
    for(const {signature,slot,err} of items){
      if(slot<=s.floor || slot<startSlot || err!==null || !valid(signature,64) || s.seen.has(signature))continue
      s.seen.add(signature)
      s.pending.add(signature)
      if(live)s.fresh.add(signature)
    }
  }
  let items=await read(stream.head?{until:stream.head}:{})
  if(s!==run)return
  const head=items[0]?.signature
  collect(items,true)
  if(stream.head){
    while(items.length===batch && items.at(-1).slot>s.floor){
      const cursor=items.at(-1).signature
      items=await read({before:cursor,until:stream.head})
      if(s!==run)return
      if(items.at(-1)?.signature===cursor)throw Error('Non-advancing RPC cursor')
      collect(items,true)
    }
  }else if(items.length===batch && items.at(-1).slot>s.floor)stream.older=items.at(-1).signature
  if(head)stream.head=head
  stream.ready=true
  if(stream.older && s.pending.size<8){
    items=await read({before:stream.older})
    if(s!==run)return
    collect(items,false)
    stream.older=items.length===batch && items.at(-1).slot>s.floor ? items.at(-1).signature : null
  }
}
// Push notifications and cursor recovery can race. Claim each signature only once.
async function readReceipt(s,sig){
  if(s!==run || !s.pending.has(sig) || s.inflight.has(sig))return
  s.inflight.add(sig)
  try{
    const tx=await rpc('getTransaction',[sig,{commitment,encoding:'jsonParsed',maxSupportedTransactionVersion:1}])
    if(s!==run||!s.pending.has(sig))return
    if(tx?.transaction?.signatures[0]!==sig || !tx.meta || !Number.isSafeInteger(tx.slot))throw Error('Missing receipt')
    const events=tx.slot>=startSlot?trackedReceipts(tx,sig,wallets,s.mint):[]
    s.pending.delete(sig)
    s.fresh.delete(sig)
    if(events.length){
      s.rows.push(...events)
      notify(s)
      render(s)
    }
  }catch{
    s.pending.delete(sig)
    s.pending.add(sig)
    s.failed=true
  }finally{s.inflight.delete(sig)}
}
async function scan(s) {
  try {
    await s.loading
    if(s!==run)return
    const scans=await Promise.allSettled(s.streams.map(stream=>scanAddress(s,stream)))
    if(s!==run)return
    s.failed=scans.some(x=>x.status==='rejected')
    s.ready=s.ready || s.streams.every(x=>x.ready)
    s.time=new Date().toISOString().slice(11,19)
    const queue=[...new Set([...s.fresh,...s.pending])].slice(0,6)
    for(const sig of queue)s.fresh.delete(sig)
    async function worker() {
      while (queue.length && s===run) await readReceipt(s,queue.shift())
    }
    await Promise.all([worker(),worker()])
  } catch { s.failed = true }
  render(s)
}

async function refresh() {
  clearTimeout(timer)
  if (document.hidden) return
  if (busy) { again = true; return }
  busy = true
  const ticket=generation
  try { await Promise.all([balance(),run && scan(run)]) }
  finally {
    if(ticket!==generation)return
    busy = false
    const delay = again ? 150 : run && !run.failed && (run.pending.size || run.streams.some(x=>x.older)) ? 1200 : run ? 3500 : 12000
    again = false
    if (!document.hidden) timer = setTimeout(refresh,delay)
  }
}
function subscribe() {
  if (socket || document.hidden || !navigator.onLine) return
  try {
    socket = new WebSocket('wss://api.mainnet-beta.solana.com')
    socket.onopen = () => wallets.forEach((address,i)=>socket.send(JSON.stringify({
      jsonrpc:'2.0', id:i+1, method:'logsSubscribe',params:[{mentions:[address]},{commitment}]
    })))
    socket.onmessage = e => {
      const msg = JSON.parse(e.data)
      if (msg.method === 'logsNotification') {
        const item=msg.params?.result?.value
        if(run && item?.err===null && valid(item.signature,64) && !run.seen.has(item.signature)){
          run.seen.add(item.signature)
          run.pending.add(item.signature)
          run.fresh.add(item.signature)
          if(run.inflight.size<4)void readReceipt(run,item.signature)
        }
        refresh()
      }
      if (msg.error) socket.close()
    }
    socket.onclose = () => {
      socket=null
      clearTimeout(reconnect)
      if(!document.hidden)reconnect=setTimeout(subscribe,3000)
    }
  } catch { /* Public HTTPS polling stays active without WebSockets. */ }
}
function resume() {
  clearTimeout(timer)
  clearTimeout(reconnect)
  if (document.hidden) { socket?.close(); return }
  subscribe()
  refresh()
}
document.addEventListener('visibilitychange',resume)
window.addEventListener('online',resume)
window.addEventListener('pageshow',e=>{ if (e.persisted) resume() })
onToken(mint => {
  generation++
  busy=again=false
  page = 0
  filter = 'All'
  run = mint ? {mint,floor:startSlot-1,rows:[],streams:wallets.map(address=>({address})),seen:new Set(),pending:new Set(),fresh:new Set(),inflight:new Set()} : null
  walletIndex=-1
  const include=run && combined(run)
  const selector=$('wallet-filter')
  if(selector){
    selector.querySelectorAll('[data-boost-source]').forEach(x=>x.remove())
    selector.options[0].textContent=include?'All incl. BOOST':'Both wallets'
    if(include)for(const [id,label] of [[-2,'Both wallets'],[-3,'pump.fun BOOST']]){
      const option=new Option(label,String(id))
      option.dataset.boostSource=''
      selector.add(option)
    }
    selector.value='-1'
  }
  $('ledger').querySelector('h2').textContent=include?'Activity including BOOST':'BurnOne wallet activity'
  if(run)run.loading=preload(run)
  if($('ledger-csv'))$('ledger-csv').disabled=true
  for (const id of ['totals','pager','filters']) if ($(id)) $(id).hidden = true
  $('entries').replaceChildren()
  $('totals').replaceChildren()
  $('sync').textContent = mint ? 'Reading finalized transactions…' :
    'Waiting for the official $BURNONE mint. Only finalized reserve buybacks and burns will appear here.'
  window.dispatchEvent(new CustomEvent('burnone:ledger',{detail:{mint,rows:[]}}))
  window.dispatchEvent(new CustomEvent('burnone:analysis',{detail:{mint,ready:false,message:$('sync').textContent}}))
  refresh()
})
resume()
