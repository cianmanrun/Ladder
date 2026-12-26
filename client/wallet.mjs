import { NATIVE_MINT } from '@solana/spl-token'
import { getWallets } from '@wallet-standard/app'
import { PublicKey, VersionedTransaction } from '@solana/web3.js'
import nacl from 'tweetnacl'
import bs58 from 'bs58'
import { protocol, connect, launchInstructions, setupTable, pack } from './chain.mjs'
import { Keypair } from '@solana/web3.js'
import { bondingCurvePda, PUMP_SDK, PUMP_FEE_PROGRAM_ID, feeSharingConfigPda, OnlinePumpSdk } from '@pump-fun/pump-sdk'

export function wallets() {
  const list=new Map()
  for(const w of getWallets().get()){
    const sign=w.features['solana:signTransaction']
    if(!sign || !w.features['standard:connect'] || !w.chains.includes('solana:mainnet') ||
       !sign.supportedTransactionVersions?.includes(0)) continue
    list.set(w.name, async()=>{
      const {accounts}=await w.features['standard:connect'].connect()
      const account=accounts.find(a=>a.chains.includes('solana:mainnet') && a.features.includes('solana:signTransaction'))
      if(!account) throw Error('Select a Solana mainnet account in your wallet.')
      return {user:new PublicKey(account.publicKey), sign:async tx=>{
        const [result]=await sign.signTransaction({transaction:tx.serialize(),account,chain:'solana:mainnet'})
        return VersionedTransaction.deserialize(result.signedTransaction)
      }, current:()=>w.accounts.some(a=>a.address===account.address),
        listen:fn=>w.features['standard:events']?.on('change',change=>{
          if(change.accounts && change.accounts[0]?.address!==account.address)fn()
        }), close:()=>w.features['standard:disconnect']?.disconnect()}
    })
    list.get(w.name).icon=w.icon
  }
  for(const [name,w] of [['Phantom',window.phantom?.solana],['Solflare',window.solflare],
    ['Backpack',window.backpack],['OKX Wallet',window.okxwallet?.solana],['Injected wallet',window.solana]]) {
    if(!w?.connect || !w.signTransaction || list.has(name) || (name==='Injected wallet' && list.size)) continue
    list.set(name,async()=>{
      const a=await w.connect()
      const user=new PublicKey(a?.publicKey || w.publicKey)
      return {user,sign:tx=>w.signTransaction(tx),close:()=>w.disconnect?.(),
        current:()=>w.publicKey==null||String(w.publicKey)===String(user),
        listen:fn=>{
          const changed=key=>{if(String(key)!==String(user))fn()}
          w.on?.('accountChanged',changed)
          w.on?.('disconnect',fn)
          return ()=>{const remove=w.off||w.removeListener;remove?.call(w,'accountChanged',changed);remove?.call(w,'disconnect',fn)}
        }}

    })
  }
  return list
}

const sleep=ms=>new Promise(r=>setTimeout(r,ms))
const equal=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i])
const sol=n=>(Number(n)/1e9).toFixed(9).replace(/0+$/,'').replace(/\.$/,'')+' SOL'
export async function confirm(c,sig,limit) {
  for(let i=0;i<65;i++) {
    const st=(await c.getSignatureStatuses([sig],{searchTransactionHistory:true})).value[0]
    if(st?.err && st.confirmationStatus==='finalized')
      throw Object.assign(Error('Transaction failed on Solana. Check the receipt before retrying.'),{definitive:true})
    if(st?.confirmationStatus==='finalized') return
    if(!st && await c.getBlockHeight('finalized')>limit){
      const tx=await c.getTransaction(sig,{commitment:'finalized',maxSupportedTransactionVersion:0})
      if(tx?.meta?.err===null)return
      throw Object.assign(Error('Expired or not indexed. Check Solscan before clearing the pending record.'),{expired:true})
    }
    await sleep(1300)
  }
  throw Error('Finality unknown. Check the transaction link before retrying.')
}
async function submit(c,w,ix,table,mint,ui,kind,verify) {
  const {blockhash,lastValidBlockHeight}=await c.getLatestBlockhash()
  const tx=pack(w.user,ix,blockhash,table?[table]:[])
  if(tx.serialize().length>1232) throw Error('Transaction exceeds Solana limits. Reduce the name or remove the first buy.')
  const addresses=[String(w.user)]
  if(mint) addresses.push(String(feeSharingConfigPda(mint.publicKey)))
  const [sim,fee,balance]=await Promise.all([
    c.simulateTransaction(tx,{sigVerify:false,commitment:'confirmed',accounts:{encoding:'base64',addresses}}),
    c.getFeeForMessage(tx.message),c.getBalance(w.user)])
  if(sim.value.err || !sim.value.accounts?.[0] || fee.value==null)
    throw Error('Simulation failed. No signature requested. '+JSON.stringify(sim.value.err).slice(0,140))
  if(verify) verify(sim.value.accounts[1])
  const delta=balance-sim.value.accounts[0].lamports
  if((delta<=0 && kind!=='Distribute accrued fees') || delta>balance) throw Error('Balance changed. Review the transaction again.')
  const message=tx.message.serialize().slice()
  if(mint) tx.sign([mint])
  await ui.approve(kind+(delta<0?' · Estimated credit ':' · Estimated debit ')+sol(Math.abs(delta))+' including '+sol(fee.value)+' network fee.')
  if(await c.getBlockHeight()>lastValidBlockHeight-10) throw Error('Quote expired. Review again.')
  ui.status('Approve in your wallet. Check the recipient and SOL cost.')
  const signed=await w.sign(tx)
  if(!equal(message,signed.message.serialize()) || signed.signatures.length!==tx.message.header.numRequiredSignatures ||
    !signed.signatures.every((s,i)=>nacl.sign.detached.verify(message,s,signed.message.staticAccountKeys[i].toBytes())))
    throw Error('Signature or account mismatch. Nothing sent.')
  const sig=bs58.encode(signed.signatures[0])
  const record={sig,lastValidBlockHeight,kind,mint:mint?String(mint.publicKey):null}
  if(!mint && kind.startsWith('1 / 2')){
    record.table=String(ix[0].keys[0].pubkey)
    record.owner=String(w.user)
  }
  ui.pending(record)
  const raw=signed.serialize()
  const result=await c.sendRawTransaction(raw,{skipPreflight:false,preflightCommitment:'confirmed',maxRetries:4})
  if(sig!==result) throw Error('Unexpected transaction signature.')
  ui.status('Waiting for finality. Keep this tab open.')
  await confirm(c,sig,lastValidBlockHeight)
  ui.settled(record)
  return sig
}

export function verifySplit(acc,mint,reserve) {
  if(!acc || String(acc.owner)!==String(PUMP_FEE_PROGRAM_ID)) throw Error('Fee config missing.')
  const data=Array.isArray(acc.data)?Buffer.from(acc.data[0],'base64'):acc.data
  const cfg=PUMP_SDK.decodeSharingConfig({data})
  if(data[10]!==1 || !cfg.mint.equals(mint) || !cfg.adminRevoked || cfg.shareholders.length!==2 ||
    !cfg.shareholders.some(s=>s.address.equals(reserve) && s.shareBps===8000) ||
    !cfg.shareholders.some(s=>s.address.equals(protocol) && s.shareBps===2000))
    throw Error('The locked reserve split could not be verified.')
}
export async function launch(w,draft,ui,state) {
  const c=await connect(), reserve=new PublicKey(draft.reserve)
  if(!PublicKey.isOnCurve(reserve.toBytes()) || [w.user,protocol,PublicKey.default].some(x=>reserve.equals(x)))
    throw Error('Enter a separate Solana reserve wallet you control.')
  const bal=await c.getBalance(w.user)
  if(bal<draft.firstBuyLamports+10000000) throw Error('Insufficient SOL for the reserve, first buy and fees.')
  const mint=state.key ||=Keypair.generate()
  if(await c.getAccountInfo(mint.publicKey)) throw Error('This mint already exists. Check your launch receipt.')
  const build=uri=>launchInstructions(c,w.user,mint.publicKey,reserve,draft,uri)
  const preview=await build('https://arweave.net/'+'x'.repeat(43))
  const slot=await c.getSlot('finalized')
  const setup=setupTable(w.user,preview,slot)
  const rent=await c.getMinimumBalanceForRentExemption(56+setup.count*32)
  const launchRent=await c.getMinimumBalanceForRentExemption(1)
  if(bal < (state.table ? 0 : rent)+draft.firstBuyLamports+10000000+launchRent*20+20000)
    throw Error('Insufficient balance for launch deposits and fees. Allow at least 0.04 SOL plus the first buy.')
  if(!state.uri) {
    ui.status('Publishing public artwork and metadata to Arweave…')
    state.uri=await publish(draft)
  }
  const ix=await build(state.uri)
  ui.status('Checking the address table…')
  if(!state.table) {
    const existing=localStorage.getItem('burnone.table.'+w.user)
    if(existing){
      const cached=(await c.getAddressLookupTable(new PublicKey(existing))).value
      if(cached?.isActive() && cached.state.authority?.equals(w.user)){
        try { if(pack(w.user,ix,PublicKey.default.toString(),[cached]).serialize().length<=1232) state.table=cached.key } catch {}
      }
    }
  }
  if(!state.table){
    await submit(c,w,setup.instructions,null,null,ui,'1 / 2 · Create address table')
    state.table=setup.address
    localStorage.setItem('burnone.table.'+w.user,String(setup.address))
  }
  const table=(await c.getAddressLookupTable(state.table)).value
  if(!table?.isActive() || !table.state.authority?.equals(w.user)) throw Error('Address table unavailable. Check again shortly.')
  ui.status('Simulating creation, fee lock and reserve funding…')
  const sig=await submit(c,w,ix,table,mint,ui,'Launch '+draft.symbol,acc=>verifySplit(acc,mint.publicKey,reserve))
  return {sig,mint:String(mint.publicKey)}
}
export async function distribute(w,mint,reserve,ui) {
  const c=await connect(), sdk=new OnlinePumpSdk(c)
  mint=new PublicKey(mint)
  verifySplit(await c.getAccountInfo(feeSharingConfigPda(mint)),mint,new PublicKey(reserve))
  ui.status('Checking accrued fees…')
  const {instructions}=await sdk.buildDistributeCreatorFeesInstructions(mint,{payer:w.user})
  const check=await c.simulateTransaction(pack(w.user,instructions,(await c.getLatestBlockhash()).blockhash),
    {sigVerify:false,commitment:'confirmed',accounts:{encoding:'base64',addresses:[String(reserve),String(protocol)]}})
  const [a,b]=await c.getMultipleAccountsInfo([new PublicKey(reserve),protocol])
  if(check.value.err || !check.value.accounts?.[0] || !check.value.accounts?.[1] ||
    (check.value.accounts[0].lamports<=(a?.lamports||0) && check.value.accounts[1].lamports<=(b?.lamports||0)))
    throw Error('No distributable fees yet, or the amount cannot cover account costs. Check again later.')
  return submit(c,w,instructions,null,null,ui,'Distribute accrued fees')
}
export async function recheck(record){return confirm(await connect(),record.sig,record.lastValidBlockHeight)}

import {itemFactory} from './item.mjs'
export {itemFactory}
async function publish(draft){
  const item=await itemFactory()
  const base='https://turbo.ardrive.io'
  const info=await (await fetch(base+'/',{signal:AbortSignal.timeout(9000)})).json()
  async function upload(bytes,type) {
    const data=await item(bytes,type)
    const raw=data.getRaw()
    if(!info.freeUploadLimitBytes || raw.length>info.freeUploadLimitBytes)
      throw Error('Free storage unavailable. Choose a smaller image or try again.')
    const res=await fetch(base+'/tx',{method:'POST',headers:{'Content-Type':'application/octet-stream'},
      body:new Uint8Array(raw),signal:AbortSignal.timeout(45000)})
    if(!res.ok || (await res.json()).id!==data.id) throw Error('Arweave upload unavailable. No wallet transaction submitted.')
    return 'https://arweave.net/'+data.id
  }
  const image=await upload(Buffer.from(draft.image.split(',')[1],'base64'),'image/jpeg')
  const meta={name:draft.name,symbol:draft.symbol,description:draft.description,image,showName:true}
  if(draft.social) meta.twitter=draft.social
  return upload(Buffer.from(JSON.stringify(meta)),'application/json')
}

export const curveAddress=mint=>String(bondingCurvePda(new PublicKey(mint)))
export function curveRatio(account){
  if(account?.owner!=='6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P'||account.data?.[1]!=='base64')return null
  const curve=PUMP_SDK.decodeBondingCurve({data:Buffer.from(account.data[0],'base64')})
  if(curve.complete||![PublicKey.default,NATIVE_MINT].some(key=>key.equals(curve.quoteMint)))return null
  const ratio=Number(curve.virtualQuoteReserves.toString())/Number(curve.virtualTokenReserves.toString())/1000
  return Number.isFinite(ratio)&&ratio>0?ratio:null
}

import { auditLaunch, award, payment, paymentInstructions, validatePlan } from './rewards.mjs'
export {validatePlan}
async function audit(c,sig,p){
  const r=await auditLaunch(c,sig,verifySplit)
  const a=await award(p,r)
  return {...r,selected:!!a,payment:a?await payment(c,a):null}
}
export async function inspectLaunch(sig,p){return audit(await connect(),sig,p)}
export async function payCreator(w,sig,ui){
  const refresh=async()=>{
    const response=await fetch(new URL('./rewards.json',import.meta.url),{cache:'no-store'})
    if(!response.ok)throw Error('Cannot read the published reward rules.')
    return response.json()
  }
  const policy=await refresh()
  validatePlan(policy)
  if(!policy.open||String(w.user)!==policy.sponsor)throw Error('Only the published sponsor can pay an open round.')
  const c=await connect(),r=await audit(c,sig,policy),a=await award(policy,r)
  if(!a||r.payment)throw Error('Launch was not selected or has already been paid.')
  const rent=await c.getMinimumBalanceForRentExemption(0)
  const guarded={...ui,approve:async text=>{
    await ui.approve(text)
    if(JSON.stringify(await refresh())!==JSON.stringify(policy))throw Error('Policy changed. Review the round again.')
  }}
  return submit(c,w,paymentInstructions(a,rent),null,null,guarded,
    'Pay '+sol(a.lamports)+' to '+r.creator+' · Receipt account '+sol(rent))
}
export function shareAccount(mint){return String(feeSharingConfigPda(new PublicKey(mint)))}
