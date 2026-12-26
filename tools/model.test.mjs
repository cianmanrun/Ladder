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
import { observation, limits, at, coverage, detailLimits } from '../site/capital.mjs'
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
for (const sample of [series, [series[0]]]) {
  const bounds = detailLimits(sample)
  for (const row of sample) assert.ok(row.actual > bounds.min && row.actual < bounds.max)
}
assert.equal(coverage(622), '10m')
assert.equal(coverage(3900), '1h 5m')
console.log('Market cap scale, detail and coverage checks passed')
