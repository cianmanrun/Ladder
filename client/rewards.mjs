import {decodeLaunch} from '../site/receipt.mjs'
import {SystemProgram, PublicKey, TransactionInstruction} from '@solana/web3.js'
import {feeSharingConfigPda} from '@pump-fun/pump-sdk'
import {protocol} from './chain.mjs'
import bs58 from 'bs58'
import tracking from '../tools/tracking.json' with {type:'json'}
const memo=new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr')
const finalized={commitment:'finalized',maxSupportedTransactionVersion:1}
const publicTx=async(c,sig)=>JSON.parse(JSON.stringify(await c.getParsedTransaction(sig,finalized)))
const pub=s=>new PublicKey(s)
export async function auditLaunch(c,sig,verify){
  const tx=await publicTx(c,sig)
  if(!tx)throw Error('No finalized receipt available. Check the signature or retry after finality.')
  const r=decodeLaunch(tx,sig,String(protocol))
  if(!r)throw Error('This transaction does not match the BurnOne launch instructions.')
  const mint=pub(r.mint), reserve=pub(r.reserve), config=feeSharingConfigPda(mint)
  if(String(config)!==r.config||!PublicKey.isOnCurve(reserve.toBytes()))throw Error('Reserve or fee account mismatch.')
  const result=await c.getAccountInfoAndContext(config,{commitment:'finalized',minContextSlot:r.slot})
  verify(result.value,mint,reserve)
  return {...r,verifiedSlot:result.context.slot}
}
export function validatePlan(p){
  if(!p||!Array.isArray(p.selected)||typeof p.open!=='boolean')throw Error('Reward policy unavailable.')
  if(!p.selected.length&&!p.open)return
  if(!Number.isSafeInteger(p.amountLamports)||p.amountLamports<1||!Number.isSafeInteger(p.selected.length*p.amountLamports)||
    !p.sponsor||tracking.additionalWallets.includes(p.sponsor)||!PublicKey.isOnCurve(pub(p.sponsor).toBytes())||pub(p.sponsor).equals(protocol)||pub(p.sponsor).equals(PublicKey.default)||
    !Number.isSafeInteger(p.fromSlot)||p.fromSlot<1||!Number.isSafeInteger(p.toSlot)||p.toSlot<p.fromSlot||
    p.selected.length!==new Set(p.selected).size||p.selected.some(s=>bs58.decode(s).length!==64))throw Error('Invalid reward round. Payouts disabled.')
}
export async function award(p,r){
  validatePlan(p)
  if(!p.selected.includes(r.sig))return null
  if(r.slot<p.fromSlot||r.slot>p.toSlot||[r.creator,r.reserve,r.mint].includes(p.sponsor))
    throw Error('Launch outside the round or conflicting sponsor.')
  const payer=pub(p.sponsor),recipient=pub(r.creator)
  const seed='burnone:'+r.mint.slice(0,24)
  const marker=await PublicKey.createWithSeed(payer,seed,SystemProgram.programId)
  const note='BurnOne:reward:v1:'+r.sig
  return {payer,recipient,marker,seed,note,lamports:p.amountLamports}
}
export function paymentInstructions(a,rent){
  return [
    SystemProgram.createAccountWithSeed({fromPubkey:a.payer,basePubkey:a.payer,newAccountPubkey:a.marker,
      programId:SystemProgram.programId,seed:a.seed,space:0,lamports:rent}),
    SystemProgram.transfer({fromPubkey:a.payer,toPubkey:a.recipient,lamports:a.lamports}),
    new TransactionInstruction({keys:[],programId:memo,data:Buffer.from(a.note)})]
}
export function paid(tx,sig,a){
  const msg=tx?.transaction?.message
  if(!msg||tx.meta?.err!==null||tx.transaction.signatures[0]!==sig||!msg.accountKeys[0]?.signer||
    msg.accountKeys[0].pubkey!==String(a.payer))return false
  const key=msg.accountKeys.findIndex(k=>k.pubkey===String(a.recipient))
  if(key<0||tx.meta.postBalances[key]-tx.meta.preBalances[key]!==a.lamports)return false
  const ins=msg.instructions
  const system=(type,fn)=>ins.some(i=>i.programId===String(SystemProgram.programId)&&i.parsed?.type===type&&fn(i.parsed.info))
  return system('createAccountWithSeed',i=>i.source===String(a.payer)&&i.newAccount===String(a.marker)&&i.seed===a.seed&&i.base===String(a.payer))&&
    system('transfer',i=>i.source===String(a.payer)&&i.destination===String(a.recipient)&&i.lamports===a.lamports)&&
    ins.some(i=>i.programId===String(memo)&&i.parsed===a.note)
}
export async function payment(c,a){
  const results=await c.getSignaturesForAddress(a.marker,{limit:20},'finalized')
  for(const item of results){
    if(item.err)continue
    const t=await publicTx(c,item.signature)
    if(!t)throw Error('Incomplete payout history. Check again.')
    if(paid(t,item.signature,a))return {sig:item.signature,slot:item.slot,time:t.blockTime}
  }
  if(results.length===20||await c.getAccountInfo(a.marker,'confirmed'))throw Error('Reward marker exists or history is incomplete. Review before retrying.')
  return null
}
