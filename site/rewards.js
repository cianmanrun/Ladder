import { $, rpc, abbr, esc, link, valid } from './common.js?v=bo7'
import { session } from './session.js?v=bo17'
import {formatUnits} from './ledger.mjs?v=bo16'
const sdk=()=>import('./wallet.js?v=bo17')
const known=JSON.parse($('examples').dataset.records)
const sol=n=>formatUnits(BigInt(n),9)+' SOL'
const address=(key,kind='account')=>link('https://solscan.io/'+kind+'/'+key,key)
const href=sig=>'./?launch='+sig
let plan,request=0,report,paymentSig
const status=$('r-status'), log=$('r-log')
const state=(r,p)=>r.payment?'Paid on Solana':r.selected?(p.open?'Selected · Awaiting payment':'Selected · Payments paused'):p.open?'Not selected':'Launch verified'
session(async (api,w,ui)=>{
  if(!paymentSig)throw Error('Select a verified launch first.')
  await api.payCreator(w,paymentSig,ui)
  refresh()
})
async function lookup(value){
  if(valid(value,64))return value
  if(!valid(value))throw Error('Enter a Solana mint or the signature of the launch transaction.')
  const found=known.find(r=>r.mint===value)
  if(found)return found.signature
  const [entry]=await rpc('getSignaturesForAddress',[value,{limit:1,commitment:'finalized'}])
  if(!entry)throw Error('No transaction found. Check the mint or paste the launch signature.')
  // Hot mints have thousands of unrelated swaps. Search via Pump's fee configuration instead.
  const api=await sdk()
  const key=api.shareAccount(value)
  let before
  for(let n=0;n<6;n++){
    const list=await rpc('getSignaturesForAddress',[key,{limit:1000,commitment:'finalized',before}])
    if(!list.length)break
    before=list.at(-1).signature
    if(list.length<1000){
      const tx=list.reverse().find(x=>!x.err)
      if(tx)return tx.signature
      break
    }
  }
  throw Error('Could not locate the creation record. Paste its transaction signature instead.')
}
function draw(r){
  $('r-name').textContent=r.name+' · $'+r.symbol
  $('r-outcome').textContent=state(r,plan)
  const fields=[
    ['Launch',link('https://solscan.io/tx/'+r.sig,'Finalized · Slot '+r.slot.toLocaleString('en-US'))],
    ['Token mint',address(r.mint,'token')],['Creator wallet',address(r.creator)],['Coin reserve',address(r.reserve)],
    ['Initial funding','0.01 SOL deposited at launch'],
    ['Creator fees',link('https://solscan.io/account/'+r.config,'80% coin reserve / 20% BurnOne · Locked')],
    ['Reward',r.payment?link('https://solscan.io/tx/'+r.payment.sig,sol(plan.amountLamports)+' · View payment'):r.selected?sol(plan.amountLamports)+' · Payment not confirmed':plan.open?'This launch is not on the published list.':'No award recorded. Verification does not guarantee payment.']]
  $('r-detail').innerHTML='<dl>'+fields.map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+b+'</dd></div>').join('')+'</dl>'
  $('r-project').href='../coin/?mint='+r.mint+'&launch='+r.sig
  $('r-tx').href='https://solscan.io/tx/'+r.sig
  $('r-result').hidden=false
  status.textContent='Fee account checked at finalized slot '+r.verifiedSlot.toLocaleString('en-US')+'.'
  report={network:'solana-mainnet',...r,splitBps:[8000,2000],depositLamports:10000000,amountLamports:r.selected?plan.amountLamports:null}
}
async function check(raw){
  const id=++request
  $('r-result').hidden=true;report=null
  status.textContent='Reading the finalized launch and checking the current fee account…'
  try{
    const match=raw.match(/^https:\/\/(?:solscan.io|explorer.solana.com)\/(?:tx|token|address)\/([A-Za-z0-9]+)(?:\?.*)?$/)
    const value=match?match[1]:raw
    const sig=await lookup(value)
    const r=await (await sdk()).inspectLaunch(sig,plan)
    if(id!==request)return
    if(valid(value)&&value!==r.mint)throw Error('The launch mint did not match.')
    const url=new URL(href(r.sig),location.href)
    if(new URLSearchParams(location.search).get('operator')==='1')url.searchParams.set('operator','1')
    history.replaceState(null,'',url)
    draw(r)
  }catch(e){
    if(id!==request)return
    status.textContent=(e.message||'Unable to check this receipt.').slice(0,160)+' Try again with the original launch transaction.'
  }
}
$('lookup-reward').onsubmit=e=>{e.preventDefault();if(plan)check($('r-input').value.trim())}
$('r-file').onclick=()=>{
  if(!report)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}))
  a.download='BurnOne-'+report.mint+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('r-share').onclick=async()=>{
  if(!report)return
  const url=new URL(href(report.sig),location.href).href
  try{await navigator.clipboard.writeText(url);$('r-share').textContent='Copied';setTimeout(()=>$('r-share').textContent='Copy report link',1600)}
  catch{window.prompt('Copy report link',url)}
}
async function list(p){
  log.replaceChildren()
  if(!p.selected.length){
    log.innerHTML='<p>No awards have been published. Each confirmed payment will show the project, amount, recipient and Solana transaction.</p>'
    return
  }
  const count=document.createElement('p')
  log.append(count)
  let paid=0,unread=0
  for(const sig of p.selected){
    count.textContent='Checking payments…'
    const row=document.createElement('div');row.className='r-pay'
    log.append(row)
    try{
      const r=await (await sdk()).inspectLaunch(sig,p)
      if(r.payment)paid++
      row.innerHTML='<a href="'+href(sig)+'">'+esc(r.symbol)+'</a> '+link('https://solscan.io/account/'+r.creator,abbr(r.creator))+'<b>'+sol(p.amountLamports)+'</b>'+
        (r.payment?link('https://solscan.io/tx/'+r.payment.sig,'Paid · '+abbr(r.payment.sig)):esc(state(r,p)))
      if(!r.payment&&p.open&&new URLSearchParams(location.search).get('operator')==='1'){
        const b=document.createElement('button')
        b.textContent='Review payout'
        b.onclick=()=>{
          paymentSig=sig
          $('r-review').textContent='Pay '+sol(p.amountLamports)+' to '+r.creator+' for '+r.mint+'. The sponsor also funds a receipt account and pays network fees.'
          $('review').showModal()
        }
        row.append(b)
      }
    }catch{
      unread++;row.innerHTML='<a href="'+href(sig)+'">'+esc(abbr(sig))+'</a> Payment could not be verified. Retry shortly.'
    }
  }
  count.textContent=paid+' of '+p.selected.length+' paid · '+sol(paid*p.amountLamports)+' verified'+(unread?' · '+unread+' unavailable':'')
}
async function refresh(){
  $('r-refresh').disabled=true
  $('lookup-reward').querySelector('button').disabled=true
  request++;report=plan=null
  $('r-result').hidden=true;log.replaceChildren();$('sponsor').replaceChildren()
  try{
    const res=await fetch('../rewards.json',{cache:'no-store'})
    if(!res.ok)throw Error()
    const p=await res.json()
    const api=await sdk()
    api.validatePlan(p)
    plan=p
    $('round-status').textContent=p.open?'Open':p.selected.length?'Payments paused':'Not open yet'
    $('reward-terms').textContent=p.selected.length||p.open?
      sol(p.amountLamports)+' per selected launch · Slots '+p.fromSlot+'–'+p.toSlot:
      'Amounts and selection rules will be published here. You can verify a launch now.'
    if(p.sponsor)$('sponsor').innerHTML=link('https://solscan.io/account/'+p.sponsor,'Sponsor · '+abbr(p.sponsor))
    $('lookup-reward').querySelector('button').disabled=false
    const arg=new URLSearchParams(location.search).get('launch')
    if(arg){$('r-input').value=arg;void check(arg)}
    await list(p)
  }catch{
    $('round-status').textContent='Unavailable'
    $('reward-terms').textContent='Could not load reward rules. Refresh to retry.'
    log.textContent='Payment records unavailable.'
  }finally{$('r-refresh').disabled=false}
}
$('examples').textContent='Check a launch'
for(const row of known.slice().reverse().slice(0,3)){
  const b=document.createElement('button')
  b.type='button';b.className='text';b.textContent='$'+row.symbol
  b.onclick=()=>{if(plan){$('r-input').value=row.mint;check(row.mint)}}
  $('examples').append(b)
}
$('r-refresh').onclick=refresh
refresh()
