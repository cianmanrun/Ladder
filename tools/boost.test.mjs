import test from 'node:test'
import assert from 'node:assert/strict'
import {addresses,receipt} from './boost.mjs'
import data from '../site/boost-data.js'
import fs from 'node:fs'

const keys=addresses(data.mint)
const row=data.rows[0]
const ref={signature:row.sig,slot:row.slot,err:null,confirmationStatus:'finalized'}
function fixture(){
  const spl='TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA'
  const token='TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb'
  const sol='So11111111111111111111111111111111111111112'
  const ix={programId:'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA',
    data:'AbbSgPEwGNNiyP9pchcA4j4UzJ48hTBnw',
    accounts:[keys.pool,'','',keys.mint,sol,keys.baseAccount,keys.quoteAccount,keys.auth,keys.vault,token,spl]}
  const burn={programId:token,stackHeight:2,parsed:{type:'burn',info:{
    authority:keys.pool,account:keys.baseAccount,mint:keys.mint,amount:row.units}}}
  const pay={programId:spl,stackHeight:2,parsed:{type:'transferChecked',info:{
    authority:keys.auth,source:keys.vault,destination:keys.quoteAccount,mint:sol,tokenAmount:{amount:row.paid}}}}
  const close={programId:spl,stackHeight:2,parsed:{type:'closeAccount',info:{account:keys.vault,owner:keys.auth}}}
  return {slot:row.slot,blockTime:row.t,transaction:{signatures:[row.sig],message:{instructions:[ix]}},
    meta:{err:null,innerInstructions:[{index:0,instructions:[pay,burn,close]},{index:1,instructions:[burn]}]}}
}
test('BOOST only counts the matching pool burn and actual funded SOL leg',()=>{
  assert.deepEqual(receipt(fixture(),ref,keys),row)
  const tx=fixture()
  tx.transaction.message.instructions[0].data='1111111111111111'
  assert.equal(receipt(tx,ref,keys),null)
  assert.throws(()=>receipt(fixture(),{...ref,confirmationStatus:'confirmed'},keys))
  for(const i of [0,1]){
    const tx=fixture()
    tx.meta.innerInstructions[0].instructions[i].parsed.info.authority=keys.mint
    assert.throws(()=>receipt(tx,ref,keys))
  }
})
test('BOOST snapshot contains distinct receipts outside both wallet ledgers',()=>{
  const ledger=JSON.parse(fs.readFileSync('site/ledger-seed.json'))
  assert.equal(keys.pool,data.pool)
  assert.equal(keys.vault,data.vault)
  assert.equal(row.closed,true)
  assert.equal(data.mint,ledger.mint)
  assert.equal(new Set(data.rows.map(r=>r.sig)).size,30)
  assert.ok(data.rows.every(r=>!ledger.rows.some(x=>x.sig===r.sig)))
  assert.equal(data.rows.reduce((n,r)=>n+BigInt(r.paid),0n),17584506225n)
  assert.equal(data.rows.reduce((n,r)=>n+BigInt(r.units),0n),74948727077583n)
})
