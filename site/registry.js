import { $, valid, rpc, esc, root, link, table, abbr } from './common.js?v=bo7'
import bs58 from './base58.js'
import { session } from './session.js?v=bo13'
const wallet=($('launches') || $('distribution')).dataset.protocol
const fees='pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ'
const pump='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'
const decode=bytes=>new TextDecoder().decode(bytes)
const tagged=(a,tag)=>a && tag.every((v,i)=>a[i]===v)
const address=(bytes,start)=>bs58.encode(bytes.slice(start,start+32))
async function receipt(sig) {
  if(!valid(sig,64))return
  const tx=await rpc('getTransaction',[sig,{encoding:'jsonParsed',commitment:'finalized',maxSupportedTransactionVersion:0}])
  if(tx.meta?.err!==null || tx.transaction.signatures[0]!==sig)return
  const ix=tx.transaction.message.instructions
  const create=ix.find(i=>i.programId===pump && tagged(bs58.decode(i.data),[214,144,76,236,95,139,49,180]))
  if(!create)return
  const mint=create.accounts[0], user=create.accounts[5]
  const shares=ix.find(i=>i.programId===fees && i.accounts[4]===mint && i.accounts[2]===user &&
    tagged(bs58.decode(i.data),[189,13,136,99,187,164,237,35]))
  if(!shares || !ix.some(i=>i.programId===fees && i.accounts[4]===mint && i.accounts[2]===user &&
      i.accounts[5]===shares.accounts[5] && tagged(bs58.decode(i.data),[195,78,86,76,111,52,251,213])))return
  const data=bs58.decode(shares.data)
  const reserve=address(data,12)
  if(data.length!==80 || address(data,46)!==wallet || data[44]!==64 || data[45]!==31 ||
    data[78]!==208 || data[79]!==7 || user===reserve || reserve===wallet)return
  if(!ix.some(i=>i.program==='system' && i.parsed?.type==='transfer' && i.parsed.info.source===user &&
     i.parsed.info.destination===reserve && i.parsed.info.lamports===10000000))return
  const raw=bs58.decode(create.data)
  const input=new DataView(raw.buffer,raw.byteOffset,raw.byteLength)
  let cursor=8
  function field() {
    const len=input.getUint32(cursor,true)
    cursor+=4
    if(len>256||cursor+len>raw.length)throw Error('Invalid launch fields')
    const text=decode(raw.slice(cursor,cursor+len))
    cursor+=len
    return text
  }
  const name=field(),symbol=field(),uri=field()
  if(!valid(mint)||!valid(reserve))return
  return {name,symbol,uri,mint,reserve,sig,slot:tx.slot,time:tx.blockTime}
}
const bundled = JSON.parse($('launches')?.dataset.records || '[]')
const localArt = new Set(bundled.map(r => r.mint))
const artCache = new Map()
const gateway = /^https:\/\/arweave\.net\/[a-zA-Z0-9_-]{43}$/
async function art(row) {
  if(localArt.has(row.mint)) return root+'img/launches/'+row.mint+'.jpg'
  if(!gateway.test(row.uri)) return
  if(artCache.has(row.uri)) return artCache.get(row.uri)
  const res=await fetch(row.uri,{referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7500)})
  if(!res.ok || Number(res.headers.get('content-length'))>16000)return
  const meta=await res.json()
  if(meta.name!==row.name||meta.symbol!==row.symbol||!gateway.test(meta.image))return
  artCache.set(row.uri,meta.image)
  return meta.image
}
function portrait(r) {
  return '<span class="launch-art" data-art="'+r.mint+'">'+esc(Array.from(r.symbol)[0])+'</span>'
}
async function showPortrait(r) {
  const target=document.querySelector('[data-art="'+r.mint+'"]')
  if(!target||target.firstElementChild||target.dataset.loading)return
  target.dataset.loading='1'
  try {
    const src=await art(r)
    if(!src)return
    const img=new Image(46,46)
    img.alt=''
    img.referrerPolicy='no-referrer'
    img.src=src
    await img.decode()
    target.replaceChildren(img)
  } catch {} finally {delete target.dataset.loading}
}
function launchRow(r) {
  const when=r.time?new Date(1000*r.time).toISOString().slice(0,19).replace('T',' '):''
  const href=root+'coin/?mint='+r.mint+'&amp;launch='+r.sig
  const ca='<a href="https://solscan.io/token/'+r.mint+'" target="_blank" rel="noopener noreferrer">'+r.mint.slice(0,22)+'<wbr>'+r.mint.slice(22)+'</a>'
  return [
    '<a class="launch-name" href="'+href+'">'+portrait(r)+'<span><bdi>'+esc(r.name)+'</bdi><small>$'+esc(r.symbol)+'</small></span></a>',
    '<div class="launch-ca">'+ca+'<button type="button" class="copy-mint" data-mint="'+r.mint+'" aria-label="Copy '+esc(r.symbol)+' contract address" title="Copy CA"><svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5"/><path d="M4.5 13H3V3h10v1.5"/></svg></button></div>',
    '<span class="reserve-info"><span data-funds="'+r.reserve+'"></span>'+link('https://solscan.io/account/'+r.reserve,abbr(r.reserve))+'</span>',
    '<span class="launch-date">'+when+'<small>'+link('https://solscan.io/tx/'+r.sig,'Slot '+r.slot.toLocaleString('en-US'))+'</small></span>',
    link('https://pump.fun/coin/'+r.mint,'Pump.fun')
  ]
}
async function readBalances(rows){
  let complete=true
  const addrs=[...new Set(rows.map(r=>r.reserve))]
  for(let n=0;n<addrs.length;n+=75){
    const group=addrs.slice(n,n+75)
    let values
    try {
      values=(await rpc('getMultipleAccounts',[group,{commitment:'finalized',dataSlice:{offset:0,length:0},encoding:'base64'}])).value
    }catch{complete=false}
    group.forEach((addr,i)=>{
      const value=values?.[i]
      const amount=value===null?0:value?.lamports
      if(!Number.isSafeInteger(amount)){complete=false;return}
      for(const el of document.querySelectorAll('[data-funds="'+addr+'"]'))
        el.textContent=(amount/1e9).toLocaleString('en-US',{maximumFractionDigits:9})+' SOL'
    })
  }
  return complete
}
if ($('launches')) {
  const rows=bundled.map(r=>({...r,sig:r.signature})).sort((a,b)=>b.slot-a.slot)
  const list=$('launch-records'),seen=new Set(rows.map(r=>r.sig)),pending=new Set()
  const manual=$('launch-refresh'),checked=$('launch-checked')
  if(manual) manual.parentElement.hidden=false
  let visible=''
  function displayed(){return root==='./'?rows.slice(0,6):rows}
  function render() {
    const shown=displayed()
    if(manual)$('launch-count').textContent=rows.length+' '+(rows.length===1?'project':'projects')
    const key=shown.map(x=>x.sig).join(',')
    if(shown.length && key!==visible) {
      visible=key
      list.innerHTML=table(['Project','Contract address','Reserve','Launched (UTC)','Trade'],shown.map(launchRow))
    }
    if(shown.length){
      shown.forEach(showPortrait)

    }
  }
  list.addEventListener('click',async e=>{
    const button=e.target.closest('.copy-mint')
    if(!button)return
    try{
      await navigator.clipboard.writeText(button.dataset.mint)
      button.dataset.status='Copied'
    }catch{
      const range=document.createRange()
      range.selectNodeContents(button.previousElementSibling)
      const sel=getSelection()
      sel.removeAllRanges()
      sel.addRange(range)
      button.dataset.status='Selected'
    }
    clearTimeout(button.revert)
    button.revert=setTimeout(()=>delete button.dataset.status,1750)
  })
  render()
  let head, before, busy=false
  async function refresh(){
    if (busy || document.hidden) return
    busy=true
    clearTimeout(refresh.timer)
    if(manual){manual.disabled=true;manual.textContent='Checking…'}
    const balances=readBalances(displayed())
    const previous=visible
    try {
      const load=options=>rpc('getSignaturesForAddress',[wallet,{commitment:'finalized',limit:50,...options}])
      let group=await load(head?{until:head}:{})
      const newest=group[0]?.signature
      const enqueue=batch=>batch.forEach(x=>{if(x.err===null && !seen.has(x.signature)) pending.add(x.signature)})
      enqueue(group)
      if (!head) before=group.length===50?group.at(-1).signature:null
      else while(group.length===50) {group=await load({until:head,before:group.at(-1).signature});enqueue(group)}
      if(newest)head=newest
      if(before && pending.size<5){
        const batch=await load({before})
        enqueue(batch)
        before=batch.length===50?batch.at(-1).signature:null
      }
      let errors=false
      for(const sig of [...pending].slice(0,6)){
        pending.delete(sig)
        try {
          const entry=await receipt(sig)
          if(entry && !rows.some(r=>r.mint===entry.mint)) rows.push(entry)
          seen.add(sig)
        }catch{pending.add(sig);errors=true}
      }
      rows.sort((a,b)=>b.slot-a.slot)
      if(rows.length) render()
      else list.textContent=before||pending.size?'Checking launch receipts…':'No coins have launched through BurnOne yet.'
      const current=previous===visible?await balances:await readBalances(displayed())
      const notices=[]
      if(errors) notices.push('Some receipts are unavailable. Retrying…')
      else if(before||pending.size) notices.push('Reading earlier transactions…')
      if(!current) notices.push('Reserve balances could not be refreshed. Last known values are shown where available.')
      $('registry-status').textContent=notices.join(' ')
      if(checked) checked.textContent='Checked '+new Date().toISOString().slice(11,19)+' UTC'
    }catch{
      await balances
      if(checked)checked.textContent='Sync paused'
      $('registry-status').textContent='Launch history unavailable. Retrying…'
    }finally {
      busy=false
      if(manual){manual.disabled=false;manual.textContent='Refresh'}
      refresh.timer=setTimeout(refresh,pending.size||before?3500:15000)
    }
  }
  if(manual) manual.onclick=refresh
  window.addEventListener('online',refresh)
  window.addEventListener('pageshow',e=>{if(e.persisted)refresh()})
  document.addEventListener('visibilitychange',refresh)
  refresh()
} else {
  const q=new URLSearchParams(location.search)
  if(q.has('launch')) receipt(q.get('launch')).then(r=>{
    if(!r || r.mint!==q.get('mint')) throw Error()
    const title=$('title')
    if(title) {
      title.dataset.verifiedName=r.name+' · $'+r.symbol
      title.textContent=title.dataset.verifiedName
      document.title=r.symbol+' · BurnOne'
      const id=document.createElement('div')
      id.className='launch-heading'
      title.before(id)
      id.innerHTML=portrait(r)
      id.append(title)
      showPortrait(r)
    }
    $('distribution').hidden=false
    $('reserve-link').innerHTML=link('https://solscan.io/account/'+r.reserve,abbr(r.reserve))+' · '+
      link('https://solscan.io/tx/'+r.sig,'Launch transaction')+' · '+link('https://pump.fun/coin/'+r.mint,'Trade on Pump.fun')
    $('distribute').onclick=()=>$('review').showModal()
    session((sdk,w,ui)=>sdk.distribute(w,r.mint,r.reserve,ui))
  }).catch(()=>{$('distribution').hidden=false;$('distribution').textContent='Unable to verify this launch. Reload to retry.'})
}
