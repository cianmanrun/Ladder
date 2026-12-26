export function observation(row) {
  if (!Array.isArray(row)) return null
  const [t, slot, raw, decimals, trade, p, source = 'jupiter'] = row
  if (
    ![t, slot, trade, decimals].every(Number.isSafeInteger) ||
    slot <= 0 ||
    t <= 0 ||
    !['jupiter', 'dex', 'gecko', 'curve'].includes(source) ||
    (source === 'dex' ? Math.abs(t - trade) > 90 : trade >= t || t - trade > 180) ||
    decimals < 0 ||
    decimals > 18 ||
    typeof raw !== 'string' ||
    !/^\d{1,20}$/.test(raw) ||
    !Number.isFinite(p) ||
    p <= 0
  )
    return null
  const supply = Number(raw) / 10 ** decimals
  return supply > 0 && Number.isFinite(supply * p)
    ? { t, slot, trade, p, source, supply, actual: p * supply, target: supply }
    : null
}
export function limits(rows, log) {
  const high = Math.max(...rows.map((r) => Math.max(r.target, r.actual)))
  const decade = 10 ** Math.floor(Math.log10(high))
  // Round up to a stable ceiling rather than stretching each window to its extremes.
  const max = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((n) => n * decade).find((v) => v >= high) ?? high
  if (!log) return { min: 0, max }
  const logMax = 10 ** Math.ceil(Math.log10(high))
  const low = Math.min(...rows.map((r) => Math.min(r.actual, r.target)))
  return { min: Math.min(logMax / 100, 10 ** Math.floor(Math.log10(low))), max: logMax }
}
// A close is never treated as an observed supply. Before the first reading,
// the known burns give a lower bound. After it, only use equal bracketing reads.
export function historyPoints(live, prices, step, source, history) {
  if (!live.length || !prices.length || !history?.anchor || !Number.isInteger(step) || step <= 0) return []
  const [time, slot, raw, decimals] = history.anchor
  if (
    !history.creation ||
    !Array.isArray(history.burns) ||
    !/^\d+$/.test(raw) ||
    !Number.isSafeInteger(time) ||
    !Number.isSafeInteger(slot) ||
    !Number.isInteger(decimals) ||
    decimals < 0 ||
    decimals > 18 ||
    !live.some((r) => r.slot === slot && r.t === time && r.supply === Number(raw) / 10 ** decimals)
  )
    return []
  const burns = history.burns
  const known = new Set()
  let units = BigInt(raw)
  for (const b of burns) {
    if (
      !b.sig ||
      known.has(b.sig) ||
      !Number.isSafeInteger(b.t) ||
      b.t > time ||
      b.t < history.creation.t ||
      !/^\d+$/.test(b.raw) ||
      b.slot > slot
    )
      return []
    known.add(b.sig)
  }
  const results = []
  const times = new Set(live.map((r) => r.t))
  let k = live.length - 1,
    j = burns.length - 1
  for (let i = prices.length - 1; i >= 0; i--) {
    const p = prices[i].v,
      t = prices[i].t + step - 1
    if (
      !Number.isSafeInteger(t) ||
      t < history.creation.t ||
      t >= live.at(-1).t ||
      times.has(t) ||
      !Number.isFinite(p) ||
      p <= 0
    )
      continue
    let supply,
      anchor,
      bound = t < time
    if (bound) {
      while (j >= 0 && burns[j].t > t) units += BigInt(burns[j--].raw)
      if (units > BigInt(history.creation.raw)) return []
      supply = Number(units) / 10 ** decimals
      anchor = slot
    } else {
      while (k >= 0 && live[k].t > t) k--
      if (k < 0 || !live[k + 1] || live[k].supply !== live[k + 1].supply) continue
      supply = live[k].supply
      anchor = live[k].slot
    }
    results.push({ t, anchor, p, supply, actual: p * supply, target: supply, trade: t, source, bound, step })
  }
  return results.reverse()
}
export function gapChange(first, point) {
  return Math.abs(first.target - first.actual) - Math.abs(point.target - point.actual)
}
export function coverage(seconds) {
  if (seconds < 60) return seconds + 's'
  const mins = Math.floor(seconds / 60)
  if (mins < 60) return mins + 'm'
  const hrs = Math.floor(mins / 60)
  return hrs + 'h' + (mins % 60 ? ' ' + (mins % 60) + 'm' : '')
}
export function at(n, bounds, log) {
  const f = log ? Math.log10 : (v) => v
  return (f(n) - f(bounds.min)) / (f(bounds.max) - f(bounds.min))
}
