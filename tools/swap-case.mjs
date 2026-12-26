import {Keypair, PublicKey} from '@solana/web3.js'
import {connect,pack} from '../client/chain.mjs'
import {market,plan} from '../worker/adapter.mjs'
import {createBurnCheckedInstruction} from '@solana/spl-token'
import {writeFileSync} from 'node:fs'
if (!process.argv[3]) throw Error('Pass the public mint of a graduated SOL-paired Pump market for the isolated test')
const c=await connect(), signer=Keypair.generate(), user=signer.publicKey, mint=new PublicKey(process.argv[3])
const m=await market(c,user,mint)
const {ix}=await plan(c,user,mint,m,{kind:'Buyback',amount:'1000000'})
const tx=pack(user,ix,(await c.getLatestBlockhash()).blockhash)
tx.sign([signer])
const all=tx.message.staticAccountKeys.map(String)
const output=ix.find(i=>String(i.programId).startsWith('pAMM')).data.readBigUInt64LE(8)
const burn=[output/2n,output-output/2n].map((qty,i)=>{
  const t=pack(user,[createBurnCheckedInstruction(m.ata,mint,user,qty,6,[],m.program)],(i===1?mint:user).toString())
  t.sign([signer])
  return Buffer.from(t.serialize()).toString('base64')
})
writeFileSync(process.argv[2],JSON.stringify({all,slot:m.slot,user:String(user),mint:String(mint),ata:String(m.ata),burn,
  tx:Buffer.from(tx.serialize()).toString('base64')}))
