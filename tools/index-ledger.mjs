// Read only. Rebuild from finalized token account history, including closed ATAs.
import fs from 'node:fs'
import {trackedReceipts} from '../site/ledger.mjs'
import {coinAccount} from '../site/ata.js'
import {setTimeout as wait} from 'node:timers/promises'
const read=p=>JSON.parse(fs.readFileSync(p))
const wallets=[read('tools/asset.json').reserveWallet,...read('tools/tracking.json').additionalWallets]
const [config,path,cache]=process.argv.slice(2)
const mint=read(config).officialMint
if(!mint)process.exit(0)
const before=fs.existsSync(path)?read(path):{}
const previous=before.mint===mint && JSON.stringify(before.wallets)===JSON.stringify(wallets) ? before : {through:0,rows:[]}
async function rpc(method,params){
  for(let i=0;i<6;i++){
    try{
      const url=['https://solana-rpc.publicnode.com','https://api.mainnet-beta.solana.com'][i%2]
      const reply=await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id:1,jsonrpc:'2.0',method,params}),signal:AbortSignal.timeout(12000)})
      const {result}=await reply.json()
      if(result!=null)return result
    }catch{}
    await wait(400*(i+1))
  }
  throw Error('Cannot verify '+method)
}
const commitment='finalized'
const through=await rpc('getSlot',[{commitment}])
if(through<=previous.through)process.exit(0)
const info=await rpc('getAccountInfo',[mint,{encoding:'jsonParsed',commitment,minContextSlot:through}])
const program=info.value.owner
const supply={slot:info.context.slot,amount:info.value.data.parsed.info.supply}
const accounts=await Promise.all(wallets.map(w=>coinAccount(w,program,mint)))
const todo=new Set()
for(const key of accounts){
  let cursor
  for(;;){
    const page=await rpc('getSignaturesForAddress',[key,{limit:1000,before:cursor,commitment,minContextSlot:through}])
    for(const x of page) if(!x.err&&x.slot>previous.through&&x.slot<=through)todo.add(x.signature)
    if(page.length<1000||page.at(-1).slot<=previous.through)break
    if(page.at(-1).signature===cursor)throw Error('Invalid pagination')
    cursor=page.at(-1).signature
  }
}
const rows=[...previous.rows]
for(const sig of todo){
  const file=cache && cache+'/'+sig+'.json'
  let tx=file&&fs.existsSync(file)?read(file):null
  if(!tx){
    tx=await rpc('getTransaction',[sig,{commitment,encoding:'jsonParsed',maxSupportedTransactionVersion:1}])
    await wait(320)
  }
  if(tx.transaction.signatures[0]!==sig||tx.meta?.err!==null||tx.slot>through)throw Error('Inconsistent RPC result')
  rows.push(...trackedReceipts(tx,sig,wallets,mint))
}
rows.sort((a,b)=>b.slot-a.slot||a.sig.localeCompare(b.sig))
if(todo.size||!previous.supply||!previous.through||through-previous.through>10000)
  fs.writeFileSync(path,JSON.stringify({mint,wallets,accounts,through,rows,supply},(_,v)=>typeof v==='bigint'?String(v):v)+'\n')
console.log('Checked',todo.size,'signatures;',rows.length,'events through',through)
