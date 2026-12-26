import { ComputeBudgetProgram, Connection, PublicKey, SystemProgram, TransactionMessage,
  VersionedTransaction, AddressLookupTableProgram } from '@solana/web3.js'
import { PUMP_SDK, OnlinePumpSdk, feeSharingConfigPda, getBuyTokenAmountFromSolAmount } from '@pump-fun/pump-sdk'
import { NATIVE_MINT, TOKEN_2022_PROGRAM_ID, createAssociatedTokenAccountIdempotentInstruction,
  getAssociatedTokenAddressSync } from '@solana/spl-token'
import BN from 'bn.js'
import asset from '../tools/asset.json' with {type:'json'}
export const protocol = new PublicKey(asset.reserveWallet)
export const mainnet = '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d'
export const endpoints = ['https://solana-rpc.publicnode.com','https://api.mainnet-beta.solana.com']
export async function connect(urls = endpoints) {
  for (const url of urls) {
    try {
      const c = new Connection(url,{commitment:'confirmed',disableRetryOnRateLimit:true,
        fetch:(url,options) => fetch(url,{...options,signal:AbortSignal.timeout(15000)})})
      if (await c.getGenesisHash() === mainnet) return c
    } catch {}
  }
  throw Error('Solana mainnet is unavailable. Try again shortly.')
}
export function pack(user,instructions,blockhash,tables=[]) {
  return new VersionedTransaction(new TransactionMessage({payerKey:user,
    recentBlockhash:blockhash,instructions}).compileToV0Message(tables))
}
export async function launchInstructions(connection,user,mint,reserve,draft,uri) {
  if (!PublicKey.isOnCurve(reserve.toBytes()) || [user,protocol,mint,PublicKey.default].some(k=>reserve.equals(k)))
    throw Error('Use a separate Solana wallet you control for the coin reserve.')
  const buy=draft.firstBuyLamports
  if (!Number.isSafeInteger(buy) || buy<0 || buy>20e9) throw Error('Invalid first buy')
  const ix=[ComputeBudgetProgram.setComputeUnitLimit({units:650000}),
    await PUMP_SDK.createV2Instruction({mint,user,creator:user,name:draft.name,symbol:draft.symbol,uri,mayhemMode:false}),
    await PUMP_SDK.createFeeSharingConfig({mint,creator:user,pool:null}),
    await PUMP_SDK.updateFeeShares({mint,authority:user,currentShareholders:[user],
      newShareholders:[{address:reserve,shareBps:8000},{address:protocol,shareBps:2000}],bondingCurveComplete:false})]
  // A read-only address reference lets anyone find the signed launches without a central database.
  const deposit=SystemProgram.transfer({fromPubkey:user,toPubkey:reserve,lamports:10000000})
  deposit.keys.push({pubkey:protocol,isSigner:false,isWritable:false})
  ix.push(deposit)
  if (buy) {
    const sdk = new OnlinePumpSdk(connection)
    const [global,feeConfig] = await Promise.all([sdk.fetchGlobal(),sdk.fetchFeeConfig()])
    const budget = new BN(buy)
    const amount = getBuyTokenAmountFromSolAmount({global,feeConfig,bondingCurve:null,mintSupply:null,
      quoteMint:NATIVE_MINT,amount:budget}).muln(9999).divn(10000)
    if (amount.isZero()) throw Error('First buy is too small.')
    ix.push(createAssociatedTokenAccountIdempotentInstruction(user,
      getAssociatedTokenAddressSync(mint,user,false,TOKEN_2022_PROGRAM_ID),user,mint,TOKEN_2022_PROGRAM_ID),
      await PUMP_SDK.getBuyInstructionRaw({mint,user,creator:feeSharingConfigPda(mint),amount,solAmount:budget,
        feeRecipient:global.feeRecipient,buybackFeeRecipient:global.buybackFeeRecipients[0],
        tokenProgram:TOKEN_2022_PROGRAM_ID}))
  }
  return ix
}
export function setupTable(user,ix,slot) {
  const [create,address]=AddressLookupTableProgram.createLookupTable({authority:user,payer:user,recentSlot:slot})
  const used=new Set(ix.map(i=>String(i.programId)))
  const keys=[]
  for (const i of ix) for (const {pubkey,isSigner} of i.keys) {
    if (isSigner || used.has(String(pubkey))) continue
    used.add(String(pubkey))
    keys.push(pubkey)
  }
  const instructions=[create,AddressLookupTableProgram.extendLookupTable({
    authority:user,payer:user,lookupTable:address,addresses:keys.slice(0,24)
  })]
  return {address,instructions,count:Math.min(24,keys.length)}
}
