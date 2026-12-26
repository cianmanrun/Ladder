import test from 'node:test'
import assert from 'node:assert/strict'
import {observe,settle,initial} from '../worker/policy.mjs'
const funds=1000000000n
test('one buy per crossing, partial recovery and no double burn after restart',()=>{
  let s=initial()
  assert.equal(observe(s,100n,funds),null)
  assert.equal(observe(s,91n,funds),null)
  let remaining=funds
  for (const n of [10,20,30,40]){
    const price=100n-BigInt(n)
    const a=observe(s,price,remaining)
    assert.equal(a.amount,String(remaining*BigInt(n)/100n))
    settle(s,a,{kind:'Buyback',paid:a.amount,units:101n})
    remaining-=BigInt(a.amount)
    s=JSON.parse(JSON.stringify(s))
    assert.equal(observe(s,price,remaining),null)
  }
  assert.equal(observe(s,79n,0n),null)
  const half=observe(s,80n,0n)
  assert.equal(half.amount,'202')
  settle(s,half,{kind:'Burn',paid:0n,units:202n})
  assert.equal(observe(s,50n,0n),null)
  assert.equal(observe(s,80n,0n),null)
  const full=observe(s,100n,0n)
  assert.equal(full.level,100)
  settle(s,full,{kind:'Burn',paid:0n,units:202n})
  assert.equal(s.cycle,2)
  assert.equal(s.burned,'404')
  assert.equal(s.units,'0')
  assert.equal(s.spent,'697600000')
})
test('gaps, zero budget, false receipts and over-budget events',()=>{
  const s=initial()
  observe(s,100n,funds)
  assert.equal(observe(s,20n,0n),null)
  const a=observe(s,20n,funds)
  assert.equal(a.level,10)
  assert.throws(()=>settle(s,a,{kind:'Buyback',paid:funds,units:1n}))
  assert.throws(()=>settle(s,a,{kind:'Burn',paid:0n,units:1n}))
  assert.deepEqual(s.tiers,[])
  settle(s,a,{kind:'Buyback',paid:a.amount,units:3n})
  assert.equal(observe(s,20n,funds).level,20)
  assert.equal(observe(s,65n,funds).amount,'1')
  assert.equal(observe(s,101n,funds).amount,'3')
  assert.throws(()=>observe(s,-1n,0n))
})
