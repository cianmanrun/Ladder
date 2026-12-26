import assert from 'node:assert/strict'
import { scenario, budget } from '../site/model.mjs'
assert.deepEqual(scenario(1e9, 25, 250e6), { remaining: 750e6, gap: 500e6, price: 1 / 3, cross: 75 })
assert.equal(scenario(1e9, 75, 250e6).price, 1)
assert.equal(scenario(1e9, 0, 1e9).price, 1)
for (const n of [100, -1, Infinity, NaN]) assert.throws(() => scenario(1e9, n, 100))
for (const n of [1, 100, 1000000000, 123456789000]) {
  const fee = budget(n)
  assert.equal(fee.rows.length, 4)
  assert.equal(fee.platform + fee.rows.reduce((s, r) => r.spend + s, fee.left), n)
}
assert.deepEqual(
  budget(1000000000).rows.map((r) => r.spend),
  [80000000, 144000000, 172800000, 161280000],
)
import { matchedCloses, observation, limits, at, coverage, historyPoints, gapChange } from '../site/capital.mjs'
for (const price of [0.000001, 0.75, 1, 2.4]) {
  const p = observation([1200, 9000, '90000000', 6, 1199, price])
  assert.equal(p.target, 90)
  assert.equal(p.actual, price * 90)
  for (const log of [true, false]) {
    const range = limits([p], log)
    assert.equal(Math.sign(at(p.actual, range, log) - at(p.target, range, log)), Math.sign(price - 1))
  }
}
for (const time of [0, 1200, 1300]) assert.equal(observation([1200, 9000, '100', 2, time, 0.5]), null)
console.log('Supply, budget and crossing checks passed')

assert.equal(observation([1200, 9000, '100', 2, 1204, 0.5, 'dex']).actual, 0.5)
assert.equal(observation([1200, 9000, '100', 2, 1291, 0.5, 'dex']), null)
assert.equal(observation([1200, 9000, '100', 2, 1199, 0.5, 'gecko']).source, 'gecko')

const series = [0.066, 0.0664, 0.0659].map((price, i) =>
  observation([1300 + i, 9100 + i, '999913208609538', 6, 1299, price]),
)
assert.deepEqual(limits(series, false), { min: 0, max: 1e9 })
assert.deepEqual(limits(series, true), { min: 1e7, max: 1e9 })
for (const price of [0.066, 0.25, 0.75, 1, 1.15]) {
  const point = observation([1308, 9110, '898765432100000', 6, 1306, price])
  const bounds = limits([...series, point], false)
  assert.ok(Math.abs(at(point.actual, bounds, false) / at(point.target, bounds, false) - price) < 1e-12)
}
const hist = {
  anchor: [100, 500, '90', 0],
  creation: { raw: '110', t: 1 },
  burns: [{ t: 50, raw: '10', slot: 450, sig: 'known' }],
}
const points = [
  { t: 100, slot: 500, supply: 90 },
  { t: 150, slot: 550, supply: 90 },
  { t: 190, slot: 590, supply: 80 },
]
const prices = [5, 45, 95, 105, 155, 195].map((t) => ({ t, v: 0.5 }))
const backfill = historyPoints(points, prices, 10, 'Jupiter', hist)
assert.deepEqual(
  backfill.map((r) => [r.t, r.supply, r.actual, r.bound]),
  [
    [14, 100, 50, true],
    [54, 90, 45, true],
    [104, 90, 45, false],
    [114, 90, 45, false],
  ],
)
assert.deepEqual(
  historyPoints(points, prices, 10, 'Jupiter', { ...hist, burns: [...hist.burns, ...hist.burns] }),
  [],
)
assert.deepEqual(historyPoints(points.slice(1), prices, 10, 'Jupiter', hist), [])
for (const p of [0.999, 1, 1.001]) {
  const b = limits([{ actual: p, target: 1 }], true)
  assert.equal(Math.sign(at(p, b, true) - at(1, b, true)), Math.sign(p - 1))
}
assert.ok(gapChange(series[0], series[1]) > 0)
assert.ok(gapChange(series[0], series[2]) < 0)
assert.equal(gapChange({ target: 100, actual: 90 }, { target: 100, actual: 110 }), 0)
assert.equal(coverage(622), '10m')
assert.equal(coverage(3900), '1h 5m')
console.log('Market cap continuous scale, burn reconstruction, gap and coverage checks passed')

{
  const live=[observation([100,10,'1000',1,99,.05]),observation([3000,300,'800',1,2999,.1])]
  const prices=[55,200,600,3000,4000].map(t=>({t,p:.1,step:60,source:'Jupiter'}))
  const burn={sig:'a',slot:50,t:500,units:150n,kind:'Burn',decimals:1}
  const out=matchedCloses(live,prices,[burn,burn,{...burn,sig:'b',slot:500,t:5000}])
  assert.deepEqual(out.map(r=>[r.t,r.target,r.actual,r.bound]),[[200,95,9.5,true],[600,80,8,true]])
  assert.equal(matchedCloses(live,prices,[{...burn,units:200n}])[0].bound,false)
  assert.equal(matchedCloses(live,[],[burn]).length,0)
  assert.equal(matchedCloses(live.slice(1),prices,[burn]).length,0)
  assert.equal(matchedCloses(live,prices,[{...burn,units:400n}]).length,1)
  assert.ok(out.every(r=>r.actual/r.target===r.p))
}
