import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { analyse, BLOCK, ORIGINAL, elapsed, price } from '../site/analytics.mjs'
const buy=(slot,units,paid)=>({slot,t:slot*10,sig:'tx'+slot,wallet:'a',kind:'Buyback',units,paid,decimals:6})
const burn=(slot,units)=>({...buy(slot,units,0n),kind:'Burn'})

test('one purchase spanning multiple boundaries preserves every lamport',()=>{
  const a=buy(1,BLOCK/2n,5n), b=buy(3,BLOCK*2n,11n)
  const {blocks,frames}=analyse([b,a,a,burn(2,100n)])
  assert.deepEqual(blocks.map(b=>b.cost),[8n,5n,3n])
  assert.deepEqual(blocks.map(b=>b.units),[BLOCK,BLOCK,BLOCK/2n])
  assert.deepEqual(blocks.map(elapsed),[20,0,0])
  assert.deepEqual(frames.map(f=>f.target),[ORIGINAL,ORIGINAL-100n,ORIGINAL-100n])
  assert.equal(frames.at(-1).paid,16n)
  assert.equal(blocks[1].parts[0].frame,2)
  assert.equal(price(1_000_000_000n,BLOCK),'0.000000100000000')
})
test('exact boundary, single transaction with both actions, idle gap and empty feed',()=>{
  assert.deepEqual(analyse([]),{blocks:[],frames:[]})
  const {blocks,frames}=analyse([burn(1,1n),buy(1,BLOCK,100n),buy(4,BLOCK,50n)])
  assert.equal(frames[0].r.kind,'Buyback')
  assert.deepEqual(blocks.map(elapsed),[0,30])
  assert.equal(blocks.length,2)
  assert.equal(elapsed({start:null,end:55}),null)
  assert.throws(()=>analyse([buy(1,1n,2n),buy(1,1n,3n)]))
  assert.throws(()=>analyse([burn(1,ORIGINAL),burn(2,1n)]))
  assert.throws(()=>analyse([buy(1,0n,1n)]))
})
test('published receipts reconcile per swap and at each target change',()=>{
  const feed=JSON.parse(fs.readFileSync(new URL('../site/ledger-seed.json',import.meta.url)))
  const rows=feed.rows.map(r=>({...r,units:BigInt(r.units),paid:BigInt(r.paid)}))
  const {blocks,frames}=analyse(rows)
  const parts=blocks.flatMap(b=>b.parts)
  let target=ORIGINAL
  for(const f of frames){
    if(f.r.kind==='Burn')target-=f.r.units
    else{
      const group=parts.filter(x=>x.r===f.r)
      assert.equal(group.reduce((s,x)=>s+x.cost,0n),f.r.paid)
      assert.equal(group.reduce((s,x)=>s+x.units,0n),f.r.units)
    }
    assert.equal(target,f.target)
  }
  assert.equal(blocks.reduce((s,x)=>s+x.cost,0n),frames.at(-1).paid)
  assert.equal(blocks.reduce((s,x)=>s+x.units,0n),frames.at(-1).bought)
  assert.ok(blocks.slice(0,-1).every(x=>x.units===BLOCK))
})
