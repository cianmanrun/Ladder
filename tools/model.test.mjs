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
import { observation, limits, at } from '../site/capital.mjs'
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
