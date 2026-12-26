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
import { observation, limits, at, coverage, focusAxis, gapChange } from '../site/capital.mjs'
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
for (const sample of [series, [series[0]], series.map((r) => ({ ...r, actual: r.actual * 20 }))]) {
  const { bounds: b, offset } = focusAxis(sample, 300)
  assert.ok(b.cut < b.resume)
  assert.ok(
    Math.abs(
      (offset(b.cut) - offset(b.min)) / (b.cut - b.min) -
        (offset(b.max) - offset(b.resume)) / (b.max - b.resume),
    ) < 1e-10,
  )
  for (const row of sample) {
    for (const v of [row.actual, row.target]) assert.ok(offset(v) >= 0 && offset(v) <= 300)
    assert.equal(Math.sign(offset(row.actual) - offset(row.target)), Math.sign(row.actual - row.target))
  }
}
for (const p of [0.999, 1, 1.001]) {
  const { bounds, offset } = focusAxis([{ actual: p, target: 1 }], 280)
  assert.equal(bounds.cut, undefined)
  assert.equal(Math.sign(offset(p) - offset(1)), Math.sign(p - 1))
}
const cross = focusAxis(
  [
    { actual: 70, target: 100 },
    { actual: 100, target: 100 },
    { actual: 101, target: 99 },
  ],
  280,
)
assert.equal(cross.bounds.cut, undefined)
assert.ok(gapChange(series[0], series[1]) > 0)
assert.ok(gapChange(series[0], series[2]) < 0)
assert.equal(gapChange({ target: 100, actual: 90 }, { target: 100, actual: 110 }), 0)
assert.equal(coverage(622), '10m')
assert.equal(coverage(3900), '1h 5m')
console.log('Market cap scale, axis break, gap and coverage checks passed')
