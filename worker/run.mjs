import fs from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {Keypair,PublicKey} from '@solana/web3.js'
import bs58 from 'bs58'
import {connect,protocol} from '../client/chain.mjs'
import {market,prepare,distribution} from './adapter.mjs'
import {observe,settle,initial,sessionCap,availableBudget} from './policy.mjs'
import {workerReceipts as receipts} from './receipt.mjs'
import {setTimeout as delay} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
import {createInterface} from 'node:readline/promises'

const [mode,asset,wallet,limit]=process.argv.slice(2)
if(!['--check','--watch','--live'].includes(mode)) throw Error('Use --check MINT WALLET or --watch MINT WALLET')
const live=mode==='--live', mint=new PublicKey(asset), user=new PublicKey(wallet)
if(String(mint)===String(user)||!PublicKey.isOnCurve(user.toBytes()))throw Error('Invalid wallet')
const cap=live?sessionCap(limit,user.equals(protocol)):0n
const c=await connect(process.env.BURNONE_RPC?[process.env.BURNONE_RPC]:undefined)
let key,db
const dir=fileURLToPath(new URL('../.state/',import.meta.url))
const log=(...args)=>console.log(new Date().toISOString(),...args)
if(live){
  const input=createInterface({input:process.stdin,terminal:false})
  const [secret]=await Promise.all([input[Symbol.asyncIterator]().next()])
  input.close()
  key=Keypair.fromSecretKey(Buffer.from(secret.value,'base64'))
  if(!key.publicKey.equals(user)) throw Error('Wrong owner')
  fs.mkdirSync(dir,{recursive:true,mode:0o700})
  db=new DatabaseSync(dir+wallet+'.sqlite')
  db.exec('PRAGMA synchronous=FULL; PRAGMA locking_mode=EXCLUSIVE; BEGIN EXCLUSIVE; CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY, data TEXT); COMMIT;')
}
let state=live?JSON.parse(db.prepare('SELECT data FROM history ORDER BY id DESC LIMIT 1').get()?.data||'null'):null
if(state && state.asset!==asset)throw Error('A dedicated reserve can only run one mint.')
state??={...initial(),asset,wallet}
const maxSpent=cap===null || !live ? null : BigInt(state.spent)+cap
function save(){
  if(db) db.prepare('INSERT INTO history(data) VALUES(?)').run(JSON.stringify(state))
}
async function reconcile(){
  const {sig,order,expiry}=state.pending
  const result=(await c.getSignatureStatuses([sig],{searchTransactionHistory:true})).value[0]
  if(result?.confirmationStatus!=='finalized'){
    if(!result && await c.getBlockHeight('finalized')>expiry)throw Error('Unknown expired submission. Reconcile manually: '+sig)
    return log('Waiting for finality',sig)
  }
  if(result.err){state.blocked=sig;save();throw Error('Transaction failed. Review receipt before resuming: '+sig)}
  const tx=await c.getParsedTransaction(sig,{commitment:'finalized',maxSupportedTransactionVersion:0})
  if(order.kind==='Fees') {
    if(tx?.transaction?.signatures[0]!==sig || tx.meta?.err!==null)throw Error('Distribution confirmation pending')
    const net=tx.meta.postBalances[0]-tx.meta.preBalances[0]
    log('Fee settlement · net lamports',net,sig)
    delete state.pending
    state.last=sig
    save()
    return
  }
  const list=receipts(tx,sig,wallet,asset)
  if(list.length!==1)throw Error('Unable to attribute transaction: '+sig)
  settle(state,order,list[0])
  delete state.pending
  state.last=sig
  save()
  log('Finalized',sig,state)
}
let nextDistribution=0
async function submit(order,{tx,lastValidBlockHeight}){
  tx.sign([key])
  const sig=bs58.encode(tx.signatures[0])
  state.pending={order,sig,expiry:lastValidBlockHeight}
  save()
  log('Submitting',sig)
  await c.sendRawTransaction(tx.serialize(),{skipPreflight:false,preflightCommitment:'confirmed',maxRetries:3})
}
async function tick(){
  if(state.blocked)throw Error('Stopped after failed execution: '+state.blocked)
  if(state.pending)return reconcile()
  const m=await market(c,user,mint)
  if(state.slot>=m.slot) return
  let funds=m.balance
  if(cap===null){
    const finalized=BigInt(await c.getBalance(user,'finalized'))
    if(finalized<funds) funds=finalized
  }
  const budget=availableBudget(funds,BigInt(state.spent),maxSpent)
  const prior=state.high+' '+state.low
  const order=observe(state,m.price,budget)
  state.slot=m.slot
  if(prior!==state.high+' '+state.low)save()
  log(live?'Enabled':'Read only','slot',m.slot,'price (SOL)',Number(m.price)/1e15,
    'spendable SOL',Number(budget)/1e9,'drawdown',((1-Number(m.price)/Number(state.high))*100).toFixed(3)+'%',order||'Hold')
  if(!live)return
  if(order)return submit(order,await prepare(c,user,mint,m,order))
  if(!user.equals(protocol) && Date.now()>=nextDistribution && m.balance>100000n){
    nextDistribution=Date.now()+60000
    const payout=await distribution(c,user,mint,m)
    if(payout)return submit({kind:'Fees'},payout)
  }
}
save()
do {
  try{await tick()}catch(e){
    if(mode==='--check'||state.blocked)throw e
    log('Paused',e.message)
  }
  if(mode==='--check')break
  await delay(state.pending?5000:15000)
} while(true)
