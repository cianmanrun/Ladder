import {award,paymentInstructions,paid,validatePlan} from '../client/rewards.mjs'
import {Keypair,SystemInstruction,PublicKey} from '@solana/web3.js'
import {pack} from '../client/chain.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import rows from './launches.json' with {type:'json'}
const payer=Keypair.generate()
const r={...rows[0],sig:rows[0].signature,creator:String(Keypair.generate().publicKey)}
const p={open:true,sponsor:String(payer.publicKey),amountLamports:1000000,selected:[r.sig],fromSlot:r.slot,toSlot:r.slot}
const a=await award(p,r)
const ix=paymentInstructions(a,890880)
test('Only selected launches in the slot window, no self-payments',async()=>{
  assert.equal(await award({...p,selected:[]},r),null)
  assert.throws(()=>validatePlan({...p,amountLamports:0}))
  assert.throws(()=>validatePlan({...p,selected:[r.sig,r.sig]}))
  await assert.rejects(award(p,{...r,slot:r.slot+1}))
  await assert.rejects(award(p,{...r,creator:p.sponsor}))
})
test('The on-chain marker and recipient are tied to the mint and actual creator',()=>{
  assert.equal(String(SystemInstruction.decodeCreateWithSeed(ix[0]).newAccountPubkey),String(a.marker))
  assert.equal(String(SystemInstruction.decodeTransfer(ix[1]).toPubkey),r.creator)
  const msg={accountKeys:[{pubkey:p.sponsor,signer:true},{pubkey:r.creator}],instructions:[
    {programId:String(ix[0].programId),parsed:{type:'createAccountWithSeed',info:{source:p.sponsor,newAccount:String(a.marker),seed:a.seed,base:p.sponsor}}},
    {programId:String(ix[1].programId),parsed:{type:'transfer',info:{source:p.sponsor,destination:r.creator,lamports:p.amountLamports}}},
    {programId:String(ix[2].programId),parsed:a.note}
  ]}
  const t={transaction:{message:msg,signatures:['payment']},meta:{err:null,preBalances:[2000000,0],postBalances:[104120,p.amountLamports]}}
  assert.ok(paid(t,'payment',a))
  assert.ok(!paid(t,'other',a))
  assert.ok(!paid(t,'payment',{...a,note:'wrong'}))
  assert.ok(!paid(t,'payment',{...a,lamports:1}))
  t.meta.err={}
  assert.ok(!paid(t,'payment',a))
})
if(process.argv.includes('--local-vm')){
  const txs=[1,2].map(()=>{const tx=pack(payer.publicKey,ix,String(Keypair.generate().publicKey))
    tx.sign([payer]);return Buffer.from(tx.serialize()).toString('base64')})
  console.log('VM '+JSON.stringify({payer:p.sponsor,recipient:r.creator,txs}))
}
