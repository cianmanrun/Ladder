import { $, valid, rpc, esc, root, link, table, abbr } from './common.js?v=bo7'
import bs58 from './base58.js'
import { session } from './session.js?v=bo9'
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
  const name=decode(raw.slice(12,12+raw[8])), symbol=decode(raw.slice(16+raw[8],16+raw[8]+raw[12+raw[8]]))
  return {name,symbol,mint,reserve,sig,slot:tx.slot}
}
if ($('launches')) {
  const list=$('launch-records'), seen=new Set(), rows=[], pending=new Set()
  let head, before, busy=false
  async function refresh(){
    if (busy || document.hidden) return
    busy=true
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
      if(rows.length) list.innerHTML=table(['Project','Ticker','Reserve','Launch slot'],rows.slice(0,root==='./'?6:rows.length).map(r=>[
        '<a href="'+root+'coin/?mint='+r.mint+'&launch='+r.sig+'">'+esc(r.name)+'</a>',esc('$'+r.symbol),
        link('https://solscan.io/account/'+r.reserve,abbr(r.reserve)),link('https://solscan.io/tx/'+r.sig,r.slot.toLocaleString('en-US'))]))
      else list.textContent=before||pending.size?'Checking launch receipts…':'No coins have launched through BurnOne yet.'
      $('registry-status').textContent=errors?'Some receipts are unavailable. Retrying…':before||pending.size?'Reading earlier transactions…':''
    }catch{$('registry-status').textContent='Launch history unavailable. Retrying…'}
    finally {busy=false;clearTimeout(refresh.timer);refresh.timer=setTimeout(refresh,pending.size||before?3500:15000)}
  }
  document.addEventListener('visibilitychange',refresh)
  refresh()
} else {
  const q=new URLSearchParams(location.search)
  if(q.has('launch')) receipt(q.get('launch')).then(r=>{
    if(!r || r.mint!==q.get('mint')) throw Error()
    $('distribution').hidden=false
    $('reserve-link').innerHTML=link('https://solscan.io/account/'+r.reserve,abbr(r.reserve))+' · '+
      link('https://solscan.io/tx/'+r.sig,'Launch transaction')+' · '+link('https://pump.fun/coin/'+r.mint,'Trade on Pump.fun')
    $('distribute').onclick=()=>$('review').showModal()
    session((sdk,w,ui)=>sdk.distribute(w,r.mint,r.reserve,ui))
  }).catch(()=>{$('distribution').hidden=false;$('distribution').textContent='Unable to verify this launch. Reload to retry.'})
}
