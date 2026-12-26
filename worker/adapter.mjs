import {PublicKey,ComputeBudgetProgram} from '@solana/web3.js'
import {NATIVE_MINT,TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID,getAssociatedTokenAddressSync,
  createAssociatedTokenAccountIdempotentInstruction,createBurnCheckedInstruction,unpackMint,unpackAccount} from '@solana/spl-token'
import {feeSharingConfigPda,PUMP_FEE_PROGRAM_ID,PUMP_SDK,OnlinePumpSdk,canonicalPumpPoolPda,getBuyTokenAmountFromSolAmount} from '@pump-fun/pump-sdk'
import {OnlinePumpAmmSdk,PUMP_AMM_SDK} from '@pump-fun/pump-swap-sdk'
import BN from 'bn.js'
import {pack,protocol} from '../client/chain.mjs'
import {keep} from './policy.mjs'

export async function market(c,user,mint){
  const pump=new OnlinePumpSdk(c)
  const [info,curve,balance,slot]=await Promise.all([c.getAccountInfo(mint),pump.fetchBondingCurve(mint),
    c.getBalance(user),c.getSlot()])
  if(!info || ![TOKEN_PROGRAM_ID,TOKEN_2022_PROGRAM_ID].some(k=>k.equals(info.owner)) ||
     ![PublicKey.default,NATIVE_MINT].some(k=>k.equals(curve.quoteMint)))throw Error('Expected SOL-paired Pump mint')
  const program=info.owner, supply=unpackMint(mint,info,program),ata=getAssociatedTokenAddressSync(mint,user,false,program)
  if(supply.freezeAuthority || supply.mintAuthority || supply.decimals!==6)throw Error('Unexpected mint authority or decimals')
  let base=curve.virtualTokenReserves, quote=curve.virtualQuoteReserves, pool
  if(curve.complete){
    pool=await new OnlinePumpAmmSdk(c).swapSolanaState(canonicalPumpPoolPda(mint),user)
    if(!pool.pool.baseMint.equals(mint)||!pool.pool.quoteMint.equals(NATIVE_MINT))throw Error('Unexpected pool')
    base=pool.poolBaseAmount
    quote=pool.poolQuoteAmount.add(pool.pool.virtualQuoteReserves || new BN(0))
  }
  const price=BigInt(quote.toString())*1000000000000n/BigInt(base.toString())
  const t=await c.getBlockTime(slot)
  if(!t || Math.abs(t*1000-Date.now())>60000)throw Error('Stale RPC or local clock')
  return {price,slot,curve,program,ata,pool,pump,balance:BigInt(balance),supply,depth:BigInt(quote.toString())}
}
export async function plan(c,user,mint,m,order){
  const n=BigInt(order.amount)
  const ix=[ComputeBudgetProgram.setComputeUnitLimit({units:420000})]
  const {program,curve,ata,pool,pump,supply}=m
  const account=await c.getAccountInfo(ata)
  const before=account?unpackAccount(ata,account,program).amount:0n
  if(order.kind==='Burn'){
    if(n>before)throw Error('Inventory not present. Reconcile the reserve.')
    ix.push(createBurnCheckedInstruction(ata,mint,user,n,supply.decimals,[],program))
  }else{
    if(n*100n>m.depth) throw Error('Quote exceeds 1% of pool depth')
    // The SDK may wrap SOL. Never close a pre-existing wrapped SOL account.
    if(pool){
      const wsol=getAssociatedTokenAddressSync(NATIVE_MINT,user)
      if(await c.getAccountInfo(wsol)) throw Error('Use a dedicated reserve with no wrapped SOL account')
      const net=new BN((n*100n/101n).toString())
      ix.push(...await PUMP_AMM_SDK.buyQuoteInput(pool,net,1))
    }else{
      const [global,feeConfig]=await Promise.all([pump.fetchGlobal(),pump.fetchFeeConfig()])
      const quote=new BN(n.toString())
      const amount=getBuyTokenAmountFromSolAmount({global,feeConfig,bondingCurve:curve,
        mintSupply:new BN(supply.supply.toString()),quoteMint:NATIVE_MINT,amount:quote}).muln(99).divn(100)
      if(amount.isZero())throw Error('Dust output')
      ix.push(createAssociatedTokenAccountIdempotentInstruction(user,ata,user,mint,program),
        await PUMP_SDK.getBuyInstructionRaw({user,mint,creator:curve.creator,amount,solAmount:quote,
          feeRecipient:global.feeRecipient,buybackFeeRecipient:global.buybackFeeRecipients[0],tokenProgram:program}))
    }
  }
  return {ix,before}
}
export async function prepare(c,user,mint,m,order){
  const {ix,before}=await plan(c,user,mint,m,order)
  const {blockhash,lastValidBlockHeight}=await c.getLatestBlockhash()
  const tx=pack(user,ix,blockhash)
  if(tx.serialize().length>1232)throw Error('Transaction too large')
  const sim=await c.simulateTransaction(tx,{sigVerify:false,commitment:'confirmed',minContextSlot:m.slot,
    accounts:{encoding:'base64',addresses:[String(user),String(m.ata)]}})
  if(sim.value.err || !sim.value.accounts?.[1])throw Error('Simulation refused: '+JSON.stringify(sim.value.err))
  const [payer,token]=sim.value.accounts
  const post=unpackAccount(m.ata,{...token,owner:new PublicKey(token.owner),data:Buffer.from(token.data[0],'base64')},m.program)
  if(!post.owner.equals(user)||!post.mint.equals(mint))throw Error('Recipient mismatch')
  const debit=m.balance-BigInt(payer.lamports)
  const max=order.kind==='Burn'?50000n:BigInt(order.amount)+(before?50000n:3500000n)
  if(debit<=0n || debit>max || BigInt(payer.lamports)<keep/2n)throw Error('SOL guard failed')
  if(order.kind==='Burn' ? before-post.amount!==BigInt(order.amount) : post.amount<=before)throw Error('Invalid simulated token movement')
  return {tx,lastValidBlockHeight}
}
export async function distribution(c,user,mint,m) {
  const key=feeSharingConfigPda(mint)
  const account=await c.getAccountInfo(key)
  if(!account || !account.owner.equals(PUMP_FEE_PROGRAM_ID))return null
  const cfg=PUMP_SDK.decodeSharingConfig(account)
  if(account.data[10]!==1 || !cfg.adminRevoked || !cfg.mint.equals(mint) || cfg.shareholders.length!==2 ||
     !cfg.shareholders.some(x=>x.address.equals(user)&&x.shareBps===8000) ||
     !cfg.shareholders.some(x=>x.address.equals(protocol)&&x.shareBps===2000))return null
  const {instructions}=await m.pump.buildDistributeCreatorFeesInstructions(mint,{payer:user})
  const {blockhash,lastValidBlockHeight}=await c.getLatestBlockhash()
  const tx=pack(user,instructions,blockhash)
  if(tx.serialize().length>1232)throw Error('Fee distribution requires separate sweep transactions')
  const sim=await c.simulateTransaction(tx,{sigVerify:false,minContextSlot:m.slot,commitment:'confirmed',
    accounts:{encoding:'base64',addresses:[String(user)]}})
  if(sim.value.err || !sim.value.accounts?.[0] ||
     BigInt(sim.value.accounts[0].lamports)-m.balance<100000n)return null
  return {tx,lastValidBlockHeight}
}
