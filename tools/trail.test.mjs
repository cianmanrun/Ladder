import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {analyse,ORIGINAL} from '../site/analytics.mjs'
import {matchLots,readBalances,PROGRAM} from '../site/trail.mjs'

function record(slot,wallet,n,t=slot*10){
  return {r:{slot,wallet,t,kind:n>0?'Buyback':'Burn',units:BigInt(Math.abs(n)),paid:n>0?9n:0n}}
}
test('FIFO isolates wallets, handles partial lots, excludes future purchases',()=>{
  const result=matchLots([record(1,'A',3),record(2,'B',-2),record(3,'A',5),
    record(4,'A',-6),record(5,'B',10),record(6,'A',-8)],['A','B'])
  assert.deepEqual(result.pairs.map(p=>[p.buy,p.burn,p.units]),[[0,3,3n],[2,3,3n],[2,5,2n]])
  assert.equal(result.open,10n)
  assert.equal(result.excess,8n)
  assert.equal(result.matched,8n)
  assert.equal(result.median,30)
  assert.equal(result.wallets[0].matched,8n)
  assert.equal(result.wallets[1].matched,0n)
  assert.throws(()=>matchLots([record(1,'A',10)],['B']))
})
test('wait uses matched quantity, handles missing time and same-slot events',()=>{
  const r=matchLots([record(1,'A',20),record(1,'A',-2),record(2,'A',-1,null),record(3,'A',-17)],['A'])
  assert.equal(r.median,20)
  assert.equal(r.weight,19n)
  assert.equal(r.pairs[0].lag,0)
  assert.equal(matchLots([],['A']).median,null)
})
test('all matched and outstanding parts reconcile against each published receipt',()=>{
  const data=JSON.parse(fs.readFileSync(new URL('../site/ledger-seed.json',import.meta.url)))
  const {frames}=analyse(data.rows.map(r=>({...r,units:BigInt(r.units),paid:BigInt(r.paid)})))
  const result=matchLots(frames,data.wallets)
  assert.equal(result.matched+result.open,frames.at(-1).bought)
  assert.equal(result.matched+result.excess,frames.at(-1).burned)
  for(const event of result.events){
    assert.equal(event.parts.reduce((s,p)=>s+p.units,event.left),event.r.units)
    for(const p of event.parts){
      assert.ok(p.burn>p.buy)
      assert.equal(frames[p.burn].r.wallet,frames[p.buy].r.wallet)
    }
  }
})
test('mint and wallet snapshots validate program, owner, slot, decimals and closed accounts',()=>{
  const entry=(type,info)=>({owner:PROGRAM,data:{parsed:{type,info}}})
  const snapshot={context:{slot:101},value:[
    entry('mint',{decimals:6,mintAuthority:null,supply:String(ORIGINAL-505n)}),
    entry('account',{owner:'A',mint:'mint',tokenAmount:{amount:'0',decimals:6}}),null]}
  const check=()=>readBalances(snapshot,'mint',['A','B'],100)
  assert.deepEqual(check(),{slot:101,supply:ORIGINAL-505n,balances:[0n,null]})
  for(const modify of [
    x=>x.context.slot=99,x=>x.value[0].owner='bad',
    x=>x.value[0].data.parsed.info.mintAuthority='a',
    x=>x.value[1].data.parsed.info.owner='B',
    x=>x.value[1].data.parsed.info.mint='other',
    x=>x.value[1].data.parsed.info.tokenAmount.decimals=9,
    x=>x.value[1].data.parsed.info.tokenAmount.amount='1.2'
  ]){
    const copy=structuredClone(snapshot)
    modify(copy)
    assert.throws(()=>readBalances(copy,'mint',['A','B'],100))
  }
})
