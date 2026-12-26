export function observation(row) {
  if (!Array.isArray(row)) return null
  const [t, slot, raw, decimals, trade, p, source = 'jupiter'] = row
  if (
    ![t, slot, trade, decimals].every(Number.isSafeInteger) ||
    slot <= 0 ||
    t <= 0 ||
    !['jupiter', 'dex', 'gecko'].includes(source) ||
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
export function detailLimits(rows) {
  const vals = rows.map((r) => r.actual)
  const low = Math.min(...vals),
    high = Math.max(...vals)
  const pad = Math.max((high - low) * 0.14, high * 0.0005)
  return { min: Math.max(0, low - pad), max: high + pad }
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
