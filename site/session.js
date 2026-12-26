import { $, abbr, link, valid } from './common.js?v=bo7'
let w, busy=false, rejectRequest
const msg=x=>$('send-status').textContent=x
const module=()=>import('./wallet.js?v=bo9')
let storageKey='burnone.pending.v1'
const pending=()=>JSON.parse(localStorage.getItem(storageKey)||'null')
const txlink=sig=>link('https://solscan.io/tx/'+sig,'Check on Solscan')
function result(record){
  $('receipt').innerHTML=txlink(record.sig)+(record.mint ?
    ' · '+link('https://pump.fun/coin/'+record.mint,'Open on Pump.fun') : '')
}
function update(){
  const p=pending()
  $('connect').disabled=busy
  $('connect').textContent=w?'Disconnect '+abbr(String(w.user)):'Connect wallet'
  $('execute').disabled=busy || (!w && !p)
  $('execute').textContent=p?'Check pending transaction':$('plan')?'Publish & prepare launch':'Review distribution'
  if(p && valid(p.sig,64) && (!p.mint || valid(p.mint))) result(p)
}
function accept(kind) {
  return new Promise((resolve,reject)=>{
    msg(kind)
    $('approve').hidden=false
    $('cancel').hidden=false
    function finish(){
      rejectRequest=null
      $('approve').hidden=$('cancel').hidden=true
      $('approve').onclick=$('cancel').onclick=null
    }
    rejectRequest=()=>{finish();reject(Error('Stopped before signing this step.'))}
    $('approve').onclick=()=>{finish();resolve()}
    $('cancel').onclick=rejectRequest
  })
}
function settled(record){
  localStorage.removeItem(storageKey)
  $('release').hidden=true
  if(record.table && valid(record.table) && valid(record.owner))
    localStorage.setItem('burnone.table.'+record.owner,record.table)
  result(record)
  msg(record.kind+' finalized on Solana.')
  if(record.mint){
    $('receipt').insertAdjacentHTML('beforeend',' · <a href="../coin/?mint='+record.mint+'&launch='+record.sig+'">View coin</a>')
    $('execute').hidden=true
    $('plan').querySelector('button[type=submit]').disabled=true
    $('back').textContent='Close'
  }
}
const ui={approve:accept,status:msg,settled,pending:record=>{
  localStorage.setItem(storageKey,JSON.stringify(record))
  result(record)
}}
function error(e){
  const info=(e?.message||String(e)).slice(0,200)
  msg(/reject|declin|cancel/i.test(info)?'Wallet request canceled. Review before retrying.':info)
}
export function session(action){
  try {update()} catch {msg('Enable local storage for transaction recovery.');return}
  const dialog=$('review')
  $('release').onclick=()=>{
    if(!confirm('Clear only after checking Solscan. This does not cancel any transaction. Retrying a successful launch may create a second coin.'))return
    localStorage.removeItem(storageKey)
    $('release').hidden=true
    msg('Local receipt cleared. Recheck the form before continuing.')
    update()
  }
  dialog.oncancel=e=>{if(busy){e.preventDefault(); rejectRequest?.()}}
  $('connect').onclick=async()=>{
    $('connect').disabled=true
    try{
      if(w){await w.close(); w=null;msg('Wallet disconnected.');return}
      msg('Looking for Solana wallets…')
      const all=(await module()).wallets()
      $('wallets').replaceChildren()
      if(!all.size) {msg('No compatible wallet detected. Enable a Solana extension or open this page in its browser.');return}
      msg('Choose a Solana wallet.')
      for(const [name,connect] of all){
        const b=document.createElement('button')
        b.textContent=name
        b.className='plain'
        b.onclick=async()=>{
          $('wallets').replaceChildren()
          busy=true; update()
          try { w=await connect(); msg('Connected · '+String(w.user)) }
          catch(e){ error(e) }
          finally{busy=false;update()}
        }
        $('wallets').append(b)
      }
    } catch(e){error(e)} finally{update()}
  }
  $('execute').onclick=async()=>{
    busy=true;update();$('back').disabled=true
    try{
      const sdk=await module()
      const record=pending()
      if(record){
        if(!valid(record.sig,64) || (record.mint && !valid(record.mint)))throw Error('Invalid saved signature.')
        msg('Checking the existing transaction…')
        await sdk.recheck(record)
        settled(record)
      } else await action(sdk,w,ui)
    } catch(e){
      if(e.expired)$('release').hidden=false
      if(e.definitive) localStorage.removeItem(storageKey)
      error(e)
    } finally {
      busy=false;update();$('back').disabled=false
    }
  }
  $('back').onclick=()=>dialog.close()
  if(pending()){msg('Check your previous signature before submitting again.');dialog.showModal()}
}
