import { Keypair,PublicKey,AddressLookupTableAccount } from '@solana/web3.js'
import {PUMP_SDK,feeSharingConfigPda} from '@pump-fun/pump-sdk'
import {connect,launchInstructions,setupTable,pack} from '../client/chain.mjs'
import {writeFileSync} from 'node:fs'
const c=await connect()
const user=Keypair.generate(), mint=Keypair.generate(), reserve=Keypair.generate().publicKey
const slot=await c.getSlot('finalized')
const draft={name:'Local validation',symbol:'UNIT',firstBuyLamports:Number(process.argv[2]||0)}
const ix=await launchInstructions(c,user.publicKey,mint.publicKey,reserve,draft,'https://arweave.net/'+'a'.repeat(43))
const {address,instructions}=setupTable(user.publicKey,ix,slot)
const blockhash=(await c.getLatestBlockhash()).blockhash
const setup=pack(user.publicKey,instructions,blockhash)
const keys=instructions[1].data.subarray(12)
const addresses=[]
for(let i=0;i<keys.length;i+=32) addresses.push(new PublicKey(keys.subarray(i,i+32)))
const table=new AddressLookupTableAccount({key:address,state:{deactivationSlot:2n**64n-1n,lastExtendedSlot:slot,lastExtendedSlotStartIndex:0,authority:user.publicKey,addresses}})
const tx=pack(user.publicKey,ix,blockhash,[table])
setup.sign([user])
tx.sign([user,mint])
const feeIx=await PUMP_SDK.distributeCreatorFees({mint:mint.publicKey,sharingConfigAddress:feeSharingConfigPda(mint.publicKey),sharingConfig:{shareholders:[{address:reserve},{address:new PublicKey((await import('./asset.json',{with:{type:'json'}})).default.reserveWallet)}]}})
const fees=pack(user.publicKey,[feeIx],blockhash)
fees.sign([user])
const all=[...new Set([...tx.message.staticAccountKeys,...addresses,...fees.message.staticAccountKeys].map(String))]
const b64=t=>Buffer.from(t.serialize()).toString('base64')
console.log('Setup',setup.serialize().length,'Launch',tx.serialize().length,'bytes',addresses.length,'table entries')
writeFileSync(process.argv[3],JSON.stringify({sharing:String(feeSharingConfigPda(mint.publicKey)),slot,user:String(user.publicKey),mint:String(mint.publicKey),reserve:String(reserve),all,fees:draft.firstBuyLamports>=5000000000?b64(fees):null,setup:b64(setup),tx:b64(tx)}))
