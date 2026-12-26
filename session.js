import { $, abbr, link, valid } from './common.js?v=bo7'
let w, busy=false, rejectRequest
const msg=x=>$('send-status').textContent=x
const module=()=>import('./wallet.js?v=bo17')
let storageKey=$('reward-console')?'burnone.reward.pending.v1':'burnone.pending.v1'
const pending=()=>JSON.parse(localStorage.getItem(storageKey)||'null')
const txlink=sig=>link('https://solscan.io/tx/'+sig,'Check on Solscan')
function result(record){
  $('receipt').innerHTML=txlink(record.sig)+(record.mint ?
    ' · '+link('https://pump.fun/coin/'+record.mint,'Open on Pump.fun') : '')
}
let off, version=0, providerName='', selecting=false
function detach(note){
  const prev=w
  w=null
  version++
  off?.()
  off=null
  rejectRequest?.()
  if($('plan')){
    $('plan-msg').textContent=note
    if(!busy&&!pending())$('review').close()
  }
  msg(note)
  update()
  return prev
}
function chooseWallet(){
  if(selecting||busy||w)return
  const picker=$('wallet-picker'), buttons=$('wallet-options'), status=$('picker-status')
  const guard=++version
  selecting=true
  buttons.replaceChildren()
  status.textContent='Looking for installed wallets…'
  picker.onclose=()=>{selecting=false;if(guard===version&&!w)version++}
  $('dismiss-picker').onclick=()=>picker.close()
  picker.showModal()
  module().then(sdk=>{
    if(guard!==version||!picker.open)return
    const all=sdk.wallets()
    status.textContent=all.size?'Connecting only shares your public address. No transaction or payment.':'No compatible wallet detected. Enable a Solana extension or open this page in your wallet browser.'
    for(const [name,connect] of all){
      const b=document.createElement('button')
      b.type='button'
      b.className='plain'
      b.textContent=name
      if(/^data:image\/(png|webp|jpeg|svg\+xml);/i.test(connect.icon||'')){
        const img=new Image(25,25)
        img.alt=''
        img.src=connect.icon
        img.onerror=()=>img.remove()
        b.prepend(img)
      }
      b.onclick=async()=>{
        const attempt=++version
        picker.onclose=()=>{selecting=false;if(attempt===version&&!w)version++}
        for(const el of buttons.children)el.disabled=true
        status.textContent='Approve the connection in '+name+'.'
        try{
          const connected=await connect()
          if(version!==attempt||!picker.open)return
          const user=connected.user
          const assertCurrent=()=>{
            if(attempt!==version||!w||connected.current?.()===false)
              throw Error('Wallet account changed. Reconnect before signing.')
          }
          w={...connected,sign:async tx=>{
            assertCurrent()
            const signed=await connected.sign(tx)
            assertCurrent()
            return signed
          }}
          providerName=name
          off=connected.listen?.(()=>{if(attempt===version)detach('Wallet changed or disconnected. Connect again.')})
          picker.close()
          if($('plan'))$('plan-msg').textContent=''
          msg('Connected · '+String(user))
          update()
        }catch(e){
          if(version!==attempt)return
          if(w)detach('Connection failed.')
          status.textContent=/reject|denied|declin|cancel/i.test(e.message)?'Connection canceled. Choose a wallet to retry.':(e.message||'Could not connect. Try again.').slice(0,180)
        }finally{for(const el of buttons.children)el.disabled=false}
      }
      buttons.append(b)
    }
  }).catch(()=>{status.textContent='Could not load wallet support. Close and try again.'})
}
function toggleWallet(){
  if(busy)return
  if(!w)return chooseWallet()
  const prev=detach('Wallet disconnected.')
  Promise.resolve().then(()=>prev.close()).catch(()=>msg('Disconnected locally. Check your wallet’s site permissions.'))
}
function update(){
  const p=pending()
  if($('plan')){
    $('active-wallet').hidden=!w
    $('wallet-address').textContent=w?String(w.user):''
    $('wallet-provider').textContent=w?providerName+' · Solana mainnet':''
    $('launch-primary').textContent=p?'Check pending transaction':w?'Review launch':'Connect wallet'
    $('disconnect').disabled=busy
  }
  $('connect').disabled=busy
  $('connect').textContent=w?'Disconnect '+abbr(String(w.user)):'Connect wallet'
  $('execute').disabled=busy || (!w && !p)
  $('execute').textContent=p?'Check pending transaction':$('plan')?'Publish & prepare launch':$('reward-console')?'Review SOL reward':'Review distribution'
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
    $('receipt').insertAdjacentHTML('beforeend',' · <a href="../coin/?mint='+record.mint+'&launch='+record.sig+'">View coin</a> · <a href="../rewards/?launch='+record.sig+'">Check creator reward</a>')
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
  $('connect').onclick=toggleWallet
  if($('plan'))$('disconnect').onclick=toggleWallet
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

  return {ready(){
    if(pending()){$('review').showModal();return false}
    if(!w){chooseWallet();return false}
    return !busy
  },address:()=>String(w?.user||'')}
}
