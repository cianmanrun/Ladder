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
console.log('Model checks passed')
